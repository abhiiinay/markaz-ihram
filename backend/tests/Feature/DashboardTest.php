<?php

use App\Enums\CaseStatus;
use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Models\Activity;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\Holiday;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use App\Models\User;
use App\Support\Settings;
use App\Support\WorkingDays;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('a guest cannot open the dashboard', function () {
    $this->getJson('/api/dashboard')->assertUnauthorized();
});

test('admin sees clinic-wide counts, ordered follow-ups, training and recent activity', function () {
    $this->travelTo('2026-12-07 10:30:00'); // Monday
    Settings::clearCache();
    WorkingDays::clearCache();

    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych1 = User::factory()->create(['role' => Role::Psychologist, 'name' => 'Dr. Amina']);
    $psych2 = User::factory()->create(['role' => Role::Psychologist, 'name' => 'Dr. Bilal']);
    $teacher = User::factory()->create(['role' => Role::Teacher, 'name' => 'Salma']);
    User::factory()->create(['role' => Role::Teacher, 'is_active' => false]);

    // Counseling clients: 1 overdue, 1 today, 1 in 3 days, 1 in 10 days (excluded from items), 1 no_day_1, 1 closed (excluded)
    $overdue = CounselingClient::factory()->create([
        'psychologist_id' => $psych1->id,
        'enrolled_on' => '2026-12-01',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-12-05',
    ]);
    $dueToday = CounselingClient::factory()->create([
        'psychologist_id' => $psych2->id,
        'enrolled_on' => '2026-12-02',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-12-07',
    ]);
    $dueWeek = CounselingClient::factory()->create([
        'psychologist_id' => $psych1->id,
        'enrolled_on' => '2026-12-03',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-12-10',
    ]);
    CounselingClient::factory()->create([
        'psychologist_id' => $psych1->id,
        'enrolled_on' => '2026-12-03',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-12-20', // > 7 days away
    ]);
    CounselingClient::factory()->create([
        'psychologist_id' => $psych1->id,
        'enrolled_on' => '2026-12-06',
        'status' => CaseStatus::Active,
        'sessions_count' => 0,
        'next_followup_on' => null,
    ]);
    CounselingClient::factory()->create([
        'psychologist_id' => $psych2->id,
        'enrolled_on' => '2026-11-20',
        'status' => CaseStatus::Closed,
        'sessions_count' => 2,
        'next_followup_on' => '2026-12-06', // closed, must be excluded
    ]);

    // Remedial: 1 student with 1 assessment flagging Arabic (started) and English (waiting)
    $student = RemedialStudent::factory()->create(['teacher_id' => $teacher->id]);
    $assessment = RemedialAssessment::factory()->create([
        'student_id' => $student->id,
        'assessed_on' => '2026-12-01',
        'created_by' => $teacher->id,
        'updated_by' => $teacher->id,
    ]);
    $assessment->results()->whereIn('subject', [RemedialSubject::Arabic->value, RemedialSubject::English->value])->update(['needs_remedial' => true]);

    $staleTraining = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher->id,
        'subject' => RemedialSubject::Arabic,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-02', // 5 days ago, no diary entries => needs attention
    ]);

    $student2 = RemedialStudent::factory()->create(['teacher_id' => $teacher->id]);
    $assessment2 = RemedialAssessment::factory()->create([
        'student_id' => $student2->id,
        'assessed_on' => '2026-12-04',
        'created_by' => $teacher->id,
        'updated_by' => $teacher->id,
    ]);
    $assessment2->results()->where('subject', RemedialSubject::Malayalam->value)->update(['needs_remedial' => true]);
    $freshTraining = TrainingRecord::factory()->create([
        'student_id' => $student2->id,
        'assessment_id' => $assessment2->id,
        'teacher_id' => $teacher->id,
        'subject' => RemedialSubject::Malayalam,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-05',
    ]);
    TrainingDay::factory()->create([
        'training_record_id' => $freshTraining->id,
        'day_no' => 1,
        'entry_date' => '2026-12-06', // 1 day ago
    ]);

    // 12 activities => recent_activity returns latest 10, newest first
    for ($i = 1; $i <= 12; $i++) {
        Activity::create([
            'log_name' => 'auth',
            'event' => 'login',
            'description' => 'login',
            'causer_type' => User::class,
            'causer_id' => $admin->id,
            'properties' => ['ip' => '127.0.0.1'],
        ]);
    }

    $response = $this->actingAs($admin)->getJson('/api/dashboard')->assertOk();
    $data = $response->json('data');

    expect($data['role'])->toBe('admin');
    expect($data['counts']['counseling'])->toBe([
        'active' => 5,
        'closed' => 1,
        'no_day_1' => 1,
    ]);
    expect($data['counts']['remedial'])->toBe([
        'students' => 2,
        'waiting_for_training' => 1,
        'training_in_progress' => 2,
        'training_completed' => 0,
    ]);
    expect($data['counts']['staff'])->toBe([
        'active' => 4,
        'inactive' => 1,
        'psychologists' => 2,
        'teachers' => 2,
    ]);

    expect($data['followups']['overdue_count'])->toBe(1);
    expect($data['followups']['today_count'])->toBe(1);
    expect($data['followups']['week_count'])->toBe(1);
    expect(array_column($data['followups']['items'], 'client_id'))->toBe([
        $overdue->id,
        $dueToday->id,
        $dueWeek->id,
    ]);

    expect($data['training']['in_progress_count'])->toBe(2);
    expect($data['training']['needs_attention_count'])->toBe(1);
    expect($data['training']['items'][0]['id'])->toBe($staleTraining->id);
    expect($data['training']['items'][0]['needs_attention'])->toBeTrue();
    expect($data['training']['items'][1]['id'])->toBe($freshTraining->id);
    expect($data['training']['items'][1]['needs_attention'])->toBeFalse();

    expect($data['recent_activity'])->toHaveCount(10);
    $activityIds = array_column($data['recent_activity'], 'id');
    expect($activityIds[0])->toBeGreaterThan($activityIds[9]);

    expect($data)->toHaveKeys(['staff_workload', 'month_comparison', 'trend_6_months', 'lost_to_followup', 'waiting_for_training', 'system']);
    expect($data['staff_workload']['psychologists'])->toHaveCount(2);
    expect($data['staff_workload']['teachers'])->toHaveCount(1);
    expect($data['trend_6_months'])->toHaveCount(6);
    expect($data['waiting_for_training'][0]['days_waiting'])->toBe(6);
});

test('admin lost_to_followup threshold is 14 days, month comparison crosses month boundary and trend_6_months counts correctly', function () {
    $this->travelTo('2026-12-07 10:00:00');
    Settings::clearCache();

    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych = User::factory()->create(['role' => Role::Psychologist]);

    // 13 days overdue (2026-11-24) -> stays in normal followups, NOT lost_to_followup
    $overdue13 = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'enrolled_on' => '2026-11-15',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-11-24',
    ]);

    // 14 days overdue (2026-11-23) -> in lost_to_followup, excluded from normal followups
    $overdue14 = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'enrolled_on' => '2026-12-02',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-11-23',
    ]);

    $data = $this->actingAs($admin)->getJson('/api/dashboard')->assertOk()->json('data');

    expect($data['lost_to_followup']['count'])->toBe(1);
    expect($data['lost_to_followup']['items'][0]['client_id'])->toBe($overdue14->id);
    expect($data['lost_to_followup']['items'][0]['days_overdue'])->toBe(14);
    expect(array_column($data['followups']['items'], 'client_id'))->toBe([$overdue13->id]);

    expect($data['month_comparison']['new_clients'])->toBe([
        'this_month' => 1,
        'last_month' => 1,
        'diff' => 0,
    ]);
    expect(array_column($data['trend_6_months'], 'month'))->toBe([
        '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12',
    ]);
});

test('psychologist sees only their own clients, follow-up buckets, sessions this week and no admin or remedial data', function () {
    $this->travelTo('2026-12-09 11:00:00'); // Wednesday; Monday was 2026-12-07

    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $otherPsych = User::factory()->create(['role' => Role::Psychologist]);

    $ownOverdue = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'enrolled_on' => '2026-12-01',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-12-08',
    ]);
    $ownToday = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'enrolled_on' => '2026-12-02',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-12-09',
    ]);
    $ownWeek = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'enrolled_on' => '2026-12-03',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-12-14',
    ]);
    $ownNoDay1 = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'enrolled_on' => '2026-12-09',
        'status' => CaseStatus::Active,
        'sessions_count' => 0,
        'next_followup_on' => null,
    ]);

    // Another psychologist's overdue client must not appear
    CounselingClient::factory()->create([
        'psychologist_id' => $otherPsych->id,
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-12-05',
    ]);

    // Sessions: 1 on Monday (counted), 1 on Sunday before Monday (not counted)
    CounselingSession::factory()->create([
        'client_id' => $ownOverdue->id,
        'day_no' => 1,
        'held_on' => '2026-12-07',
    ]);
    CounselingSession::factory()->create([
        'client_id' => $ownToday->id,
        'day_no' => 1,
        'held_on' => '2026-12-06',
    ]);

    $data = $this->actingAs($psych)->getJson('/api/dashboard')->assertOk()->json('data');

    expect($data['role'])->toBe('psychologist');
    expect($data)->not->toHaveKeys(['training', 'staff', 'recent_activity', 'staff_workload', 'month_comparison', 'trend_6_months', 'lost_to_followup', 'system']);
    expect($data['counts'])->toBe([
        'active_clients' => 4,
        'sessions_this_week' => 1,
        'no_day_1' => 1,
    ]);
    expect($data['week'])->toHaveCount(7);
    expect($data['week'][0]['date'])->toBe('2026-12-07');
    expect($data['week'][2]['date'])->toBe('2026-12-09');
    expect($data['week'][2]['followups_count'])->toBe(1);
    expect($data['not_seen_30_days'])->toBe([]);
    expect(array_column($data['followups']['overdue'], 'client_id'))->toBe([$ownOverdue->id]);
    expect(array_column($data['followups']['today'], 'client_id'))->toBe([$ownToday->id]);
    expect(array_column($data['followups']['next_7_days'], 'client_id'))->toBe([$ownWeek->id]);
    expect($data['followups']['overdue'][0])->not->toHaveKey('psychologist');
    expect(array_column($data['no_day_1'], 'client_id'))->toBe([$ownNoDay1->id]);
});

test('teacher sees only their own training, respects the working-day diary gap boundary and sees no counseling keys', function () {
    $this->travelTo('2026-12-07 14:00:00'); // Monday; 2026-12-06 is Sunday (skipped)
    Settings::clearCache();
    WorkingDays::clearCache();

    // Also add Friday 2026-12-04 as a holiday, so:
    // - 2026-12-04 (Fri) -> 2026-12-07 (Mon): only Sat + Mon = 2 working days => NOT flagged
    // - 2026-12-03 (Thu) -> 2026-12-07 (Mon): Sat + Mon = 2 working days (since Fri is holiday and Sun skipped) => NOT flagged
    // - 2026-12-02 (Wed) -> 2026-12-07 (Mon): Thu + Sat + Mon = 3 working days => FLAGGED
    Holiday::create(['date' => '2026-12-04', 'name' => 'Clinic Holiday']);

    $teacher = User::factory()->create(['role' => Role::Teacher]);
    $otherTeacher = User::factory()->create(['role' => Role::Teacher]);

    $student = RemedialStudent::factory()->create(['teacher_id' => $teacher->id]);
    $assessment = RemedialAssessment::factory()->create([
        'student_id' => $student->id,
        'assessed_on' => '2026-12-01',
        'created_by' => $teacher->id,
        'updated_by' => $teacher->id,
    ]);
    $assessment->results()->update(['needs_remedial' => true]);

    // 2 working days ago (Sat + Mon, Sun skipped) => NOT flagged
    $twoDaysAgo = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher->id,
        'subject' => RemedialSubject::Arabic,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-01',
    ]);
    TrainingDay::factory()->create([
        'training_record_id' => $twoDaysAgo->id,
        'day_no' => 1,
        'entry_date' => '2026-12-05',
    ]);

    // 3 working days ago (Thu, Sat, Mon; Fri holiday + Sun skipped) => FLAGGED
    $threeDaysAgo = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher->id,
        'subject' => RemedialSubject::English,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-01',
    ]);
    TrainingDay::factory()->create([
        'training_record_id' => $threeDaysAgo->id,
        'day_no' => 1,
        'entry_date' => '2026-12-02',
    ]);

    // No diary entries, started_on 2026-12-01 (Tue, Wed, Thu, Sat, Mon = 5 working days) => FLAGGED
    $noEntries = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher->id,
        'subject' => RemedialSubject::Malayalam,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-01',
    ]);

    // Completed this month => excluded from lists, counted in completed_this_month
    TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher->id,
        'subject' => RemedialSubject::Arithmetic,
        'status' => TrainingStatus::Completed,
        'started_on' => '2026-11-20',
        'completed_at' => '2026-12-05 16:00:00',
    ]);

    // Waiting for training (another assessment with flagged English)
    $assessment2 = RemedialAssessment::factory()->create([
        'student_id' => $student->id,
        'assessed_on' => '2026-12-06',
        'created_by' => $teacher->id,
        'updated_by' => $teacher->id,
    ]);
    $assessment2->results()->where('subject', RemedialSubject::English->value)->update(['needs_remedial' => true]);

    // Other teacher's training must not appear
    $otherStudent = RemedialStudent::factory()->create(['teacher_id' => $otherTeacher->id]);
    $otherAssessment = RemedialAssessment::factory()->create([
        'student_id' => $otherStudent->id,
        'created_by' => $otherTeacher->id,
        'updated_by' => $otherTeacher->id,
    ]);
    TrainingRecord::factory()->create([
        'student_id' => $otherStudent->id,
        'assessment_id' => $otherAssessment->id,
        'teacher_id' => $otherTeacher->id,
        'subject' => RemedialSubject::Arabic,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-01',
    ]);

    $data = $this->actingAs($teacher)->getJson('/api/dashboard')->assertOk()->json('data');

    expect($data['role'])->toBe('teacher');
    expect($data)->not->toHaveKeys(['followups', 'no_day_1', 'staff', 'recent_activity', 'staff_workload', 'month_comparison', 'trend_6_months', 'lost_to_followup', 'system', 'week']);
    expect($data['counts'])->toBe([
        'students' => 1,
        'training_in_progress' => 3,
        'needs_attention' => 2,
        'completed_this_month' => 1,
        'waiting_for_training' => 1,
    ]);
    expect($data['today_checklist'])->toBe(['written' => 0, 'total' => 3, 'is_working_day' => true]);
    expect($data['completed_this_month'])->toHaveCount(1);
    expect($data['waiting_for_training'][0]['days_waiting'])->toBe(1);

    expect(array_column($data['needs_attention'], 'id'))->toBe([$noEntries->id, $threeDaysAgo->id]);
    expect($data['needs_attention'][0])->not->toHaveKey('teacher');
    expect(array_column($data['in_progress'], 'id'))->toBe([$twoDaysAgo->id]);
    expect($data['waiting_for_training'][0]['assessment_id'])->toBe($assessment2->id);
    expect($data['waiting_for_training'][0]['subject'])->toBe('english');
});

test('dashboard never exposes clinical or narrative text for any role', function () {
    $this->travelTo('2026-12-07 12:00:00');

    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $teacher = User::factory()->create(['role' => Role::Teacher]);

    $client = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-12-08',
        'diagnostic_formulation' => 'SECRET-NOTE diagnosis',
        'client_report' => 'SECRET-NOTE client report',
    ]);
    CounselingSession::factory()->create([
        'client_id' => $client->id,
        'day_no' => 1,
        'held_on' => '2026-12-07',
        'notes' => 'SECRET-NOTE session note',
    ]);

    $student = RemedialStudent::factory()->create(['teacher_id' => $teacher->id]);
    $assessment = RemedialAssessment::factory()->create([
        'student_id' => $student->id,
        'created_by' => $teacher->id,
        'updated_by' => $teacher->id,
    ]);
    $training = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher->id,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-01',
        'diagnosis' => 'SECRET-NOTE training diagnosis',
        'remarks' => 'SECRET-NOTE remarks',
    ]);
    TrainingDay::factory()->create([
        'training_record_id' => $training->id,
        'day_no' => 1,
        'entry_date' => '2026-12-02',
        'note' => 'SECRET-NOTE diary note',
    ]);

    foreach ([$admin, $psych, $teacher] as $user) {
        $json = $this->actingAs($user)->getJson('/api/dashboard')->assertOk()->content();
        expect($json)->not->toContain('SECRET-NOTE');
    }
});

test('admin sees how many trainings have no diary entry today, and none on a Sunday or a holiday', function () {
    $this->travelTo('2026-12-07 10:30:00'); // Monday
    Settings::clearCache();
    WorkingDays::clearCache();

    $admin = User::factory()->create(['role' => Role::Admin]);

    $writtenToday = TrainingRecord::factory()->create(['started_on' => '2026-12-01', 'status' => TrainingStatus::InProgress]);
    TrainingDay::factory()->create(['training_record_id' => $writtenToday->id, 'day_no' => 1, 'entry_date' => '2026-12-07']);

    $writtenYesterday = TrainingRecord::factory()->create(['started_on' => '2026-12-01', 'status' => TrainingStatus::InProgress]);
    TrainingDay::factory()->create(['training_record_id' => $writtenYesterday->id, 'day_no' => 1, 'entry_date' => '2026-12-06']);

    TrainingRecord::factory()->create(['started_on' => '2026-12-07', 'status' => TrainingStatus::InProgress]); // started today, nothing yet
    TrainingRecord::factory()->create(['started_on' => '2026-11-01', 'status' => TrainingStatus::Completed]); // finished, not counted

    $training = fn () => $this->actingAs($admin)->getJson('/api/dashboard')->assertOk()->json('data.training');

    expect($training()['not_written_today_count'])->toBe(2);
    expect($training()['is_working_day'])->toBeTrue();

    // Sunday, with skip_sundays on by default
    $this->travelTo('2026-12-13 10:30:00');
    expect($training()['is_working_day'])->toBeFalse();
    expect($training()['not_written_today_count'])->toBe(0);

    // A holiday on a weekday
    $this->travelTo('2026-12-07 10:30:00');
    Holiday::create(['date' => '2026-12-07', 'name' => 'Test holiday']);
    WorkingDays::clearCache();
    expect($training()['is_working_day'])->toBeFalse();
    expect($training()['not_written_today_count'])->toBe(0);
});

test('teacher today checklist says when today is not a working day', function () {
    $this->travelTo('2026-12-13 10:30:00'); // Sunday, skip_sundays on by default
    Settings::clearCache();
    WorkingDays::clearCache();

    $teacher = User::factory()->create(['role' => Role::Teacher]);

    $checklist = $this->actingAs($teacher)->getJson('/api/dashboard')->assertOk()->json('data.today_checklist');

    expect($checklist['is_working_day'])->toBeFalse();
});

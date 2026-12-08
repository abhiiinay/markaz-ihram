<?php

use App\Enums\CaseStatus;
use App\Enums\RemedialSubject;
use App\Enums\TrainingStatus;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\RemedialStudent;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use App\Models\User;
use App\Support\Settings;
use App\Support\WorkingDays;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;

uses(RefreshDatabase::class);

beforeEach(function () {
    Settings::clearCache();
    WorkingDays::clearCache();
});

test('guests cannot fetch notifications', function () {
    $this->getJson('/api/notifications')->assertUnauthorized();
});

test('admin receives notifications for student registration, client enrolment, training start/complete, and counseling begin/end', function () {
    $admin = User::factory()->admin()->create();
    $psych = User::factory()->psychologist()->create(['name' => 'Dr. Meera']);
    $teacher = User::factory()->teacher()->create(['name' => 'Ustad Ali']);

    $this->actingAs($admin);

    $student = RemedialStudent::factory()->create(['teacher_id' => $teacher->id]);
    $client = CounselingClient::factory()->create(['psychologist_id' => $psych->id]);
    $training = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'teacher_id' => $teacher->id,
        'subject' => RemedialSubject::Arabic,
        'status' => TrainingStatus::InProgress,
    ]);
    $training->forceFill(['status' => TrainingStatus::Completed, 'completed_at' => now()])->save();

    CounselingSession::factory()->create([
        'client_id' => $client->id,
        'day_no' => 1,
        'notes' => 'SECRET-CLINICAL-NOTE',
        'created_by' => $psych->id,
    ]);
    $client->forceFill(['status' => CaseStatus::Closed])->save();

    $response = $this->getJson('/api/notifications')->assertOk();
    $titles = collect($response->json('items'))->pluck('title')->implode(' | ');

    expect($titles)
        ->toContain("Registered student {$student->reg_no}")
        ->toContain("Enrolled client {$client->file_no}")
        ->toContain("Started Arabic training for {$student->reg_no}")
        ->toContain("Completed the Arabic training of {$student->reg_no}")
        ->toContain("Wrote the Day 1 session of client {$client->file_no}")
        ->toContain("Closed case {$client->file_no}")
        ->not->toContain('SECRET-CLINICAL-NOTE');
});

test('psychologist receives only own follow-up notifications', function () {
    Carbon::setTestNow(Carbon::parse('2026-12-08 10:00:00', 'Asia/Kolkata'));

    $psychA = User::factory()->psychologist()->create();
    $psychB = User::factory()->psychologist()->create();

    CounselingClient::factory()->create([
        'psychologist_id' => $psychA->id,
        'name' => 'Overdue Client',
        'status' => CaseStatus::Active,
        'next_followup_on' => '2026-12-06',
    ]);
    CounselingClient::factory()->create([
        'psychologist_id' => $psychA->id,
        'name' => 'Today Client',
        'status' => CaseStatus::Active,
        'next_followup_on' => '2026-12-08',
    ]);
    CounselingClient::factory()->create([
        'psychologist_id' => $psychA->id,
        'name' => 'Soon Client',
        'status' => CaseStatus::Active,
        'next_followup_on' => '2026-12-12',
    ]);
    CounselingClient::factory()->create([
        'psychologist_id' => $psychB->id,
        'name' => 'Other Psych Client',
        'status' => CaseStatus::Active,
        'next_followup_on' => '2026-12-08',
    ]);

    $items = $this->actingAs($psychA)
        ->getJson('/api/notifications')
        ->assertOk()
        ->json('items');

    expect($items)->toHaveCount(3);
    expect($items[0]['title'])->toBe('Overdue follow-up: Overdue Client');
    expect($items[0]['tone'])->toBe('danger');
    expect($items[1]['title'])->toBe('Follow-up due today: Today Client');
    expect($items[1]['tone'])->toBe('warning');
    expect($items[2]['title'])->toBe('Upcoming follow-up: Soon Client');
    expect($items[2]['tone'])->toBe('default');

    Carbon::setTestNow();
});

test('teacher receives diary reminders for own in-progress trainings', function () {
    Carbon::setTestNow(Carbon::parse('2026-12-08 10:00:00', 'Asia/Kolkata'));

    $teacherA = User::factory()->teacher()->create();
    $teacherB = User::factory()->teacher()->create();

    $studentGap = RemedialStudent::factory()->create(['teacher_id' => $teacherA->id, 'name' => 'Zaid']);
    $studentToday = RemedialStudent::factory()->create(['teacher_id' => $teacherA->id, 'name' => 'Hana']);
    $studentDone = RemedialStudent::factory()->create(['teacher_id' => $teacherA->id, 'name' => 'Noor']);
    $studentOther = RemedialStudent::factory()->create(['teacher_id' => $teacherB->id, 'name' => 'Other']);

    TrainingRecord::factory()->create([
        'student_id' => $studentGap->id,
        'teacher_id' => $teacherA->id,
        'subject' => RemedialSubject::Arabic,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-01',
    ]);

    $todayTraining = TrainingRecord::factory()->create([
        'student_id' => $studentToday->id,
        'teacher_id' => $teacherA->id,
        'subject' => RemedialSubject::English,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-07',
    ]);
    TrainingDay::factory()->create([
        'training_record_id' => $todayTraining->id,
        'day_no' => 1,
        'entry_date' => '2026-12-07',
    ]);

    $doneTraining = TrainingRecord::factory()->create([
        'student_id' => $studentDone->id,
        'teacher_id' => $teacherA->id,
        'subject' => RemedialSubject::Malayalam,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-08',
    ]);
    TrainingDay::factory()->create([
        'training_record_id' => $doneTraining->id,
        'day_no' => 1,
        'entry_date' => '2026-12-08',
    ]);

    TrainingRecord::factory()->create([
        'student_id' => $studentOther->id,
        'teacher_id' => $teacherB->id,
        'subject' => RemedialSubject::Arabic,
        'status' => TrainingStatus::InProgress,
        'started_on' => '2026-12-01',
    ]);

    $items = $this->actingAs($teacherA)
        ->getJson('/api/notifications')
        ->assertOk()
        ->json('items');

    expect($items)->toHaveCount(2);
    expect($items[0]['title'])->toBe('Diary overdue: Zaid');
    expect($items[0]['tone'])->toBe('danger');
    expect($items[1]['title'])->toBe('Diary reminder: Hana');
    expect($items[1]['tone'])->toBe('warning');

    Carbon::setTestNow();
});

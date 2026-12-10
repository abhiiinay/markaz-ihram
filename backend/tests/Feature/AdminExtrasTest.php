<?php

use App\Enums\CaseStatus;
use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('admin can reassign a remedial student and in-progress training, keeping completed training unchanged', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $oldTeacher = User::factory()->create(['role' => Role::Teacher, 'name' => 'Aby']);
    $newTeacher = User::factory()->create(['role' => Role::Teacher, 'name' => 'Ms. Fathima Nazeera']);
    $inactiveTeacher = User::factory()->create(['role' => Role::Teacher, 'is_active' => false]);
    $psych = User::factory()->create(['role' => Role::Psychologist]);

    $student = RemedialStudent::factory()->create([
        'teacher_id' => $oldTeacher->id,
        'reg_no' => 'RM-2026-0004',
    ]);
    $assessment = RemedialAssessment::factory()->create([
        'student_id' => $student->id,
        'created_by' => $oldTeacher->id,
        'updated_by' => $oldTeacher->id,
    ]);
    $inProgress = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $oldTeacher->id,
        'subject' => RemedialSubject::Arabic,
        'status' => TrainingStatus::InProgress,
    ]);
    $completed = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $oldTeacher->id,
        'subject' => RemedialSubject::English,
        'status' => TrainingStatus::Completed,
    ]);

    // Non-admin refused
    $this->actingAs($oldTeacher)
        ->patchJson("/api/remedial/students/{$student->id}/assign", ['teacher_id' => $newTeacher->id])
        ->assertForbidden();
    $this->actingAs($psych)
        ->patchJson("/api/remedial/students/{$student->id}/assign", ['teacher_id' => $newTeacher->id])
        ->assertForbidden();

    // Inactive teacher rejected
    $this->actingAs($admin)
        ->patchJson("/api/remedial/students/{$student->id}/assign", ['teacher_id' => $inactiveTeacher->id])
        ->assertUnprocessable();

    // Admin reassigns
    $this->actingAs($admin)
        ->patchJson("/api/remedial/students/{$student->id}/assign", ['teacher_id' => $newTeacher->id])
        ->assertOk()
        ->assertJsonPath('data.teacher.id', $newTeacher->id);

    // Old teacher gets 404 on student and in-progress training; new teacher sees both
    $this->actingAs($oldTeacher)->getJson("/api/remedial/students/{$student->id}")->assertNotFound();
    $this->actingAs($oldTeacher)->getJson("/api/remedial/training/{$inProgress->id}")->assertNotFound();
    $this->actingAs($newTeacher)->getJson("/api/remedial/students/{$student->id}")->assertOk();
    $this->actingAs($newTeacher)->getJson("/api/remedial/training/{$inProgress->id}")->assertOk();

    // Completed training keeps old teacher
    expect($completed->fresh()->teacher_id)->toBe($oldTeacher->id);

    // Logged with summary
    $activity = $this->actingAs($admin)->getJson('/api/activity?kind=remedial')->assertOk()->json('data');
    expect(collect($activity)->pluck('summary')->all())
        ->toContain('Reassigned student RM-2026-0004 from Aby to Ms. Fathima Nazeera');
});

test('admin can soft-delete and restore clients, students and training records with required reason', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $teacher = User::factory()->create(['role' => Role::Teacher]);

    $client = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'file_no' => 'CN-2026-0002',
        'status' => CaseStatus::Active,
        'next_followup_on' => today()->toDateString(),
    ]);
    CounselingSession::factory()->create(['client_id' => $client->id, 'day_no' => 1]);

    // Non-admin cannot delete or restore
    $this->actingAs($psych)->deleteJson("/api/counseling/clients/{$client->id}", ['reason' => 'Duplicate'])->assertForbidden();
    $this->actingAs($teacher)->getJson('/api/deleted')->assertForbidden();

    // Reason is required
    $this->actingAs($admin)->deleteJson("/api/counseling/clients/{$client->id}", [])->assertUnprocessable();

    // Delete client
    $this->actingAs($admin)
        ->deleteJson("/api/counseling/clients/{$client->id}", ['reason' => 'Duplicate entry'])
        ->assertNoContent();

    // Gone from list, followups, dashboard, export and returns 404
    $this->actingAs($admin)->getJson("/api/counseling/clients/{$client->id}")->assertNotFound();
    $this->actingAs($admin)->getJson('/api/counseling/clients?status=all')->assertOk()->assertJsonCount(0, 'data');
    $this->actingAs($admin)->getJson('/api/counseling/followups/upcoming')->assertOk()->assertJsonCount(0, 'data');
    expect($this->actingAs($admin)->getJson('/api/dashboard')->assertOk()->json('data.counts.counseling.active'))->toBe(0);

    // Listed in /api/deleted with reason
    $deleted = $this->actingAs($admin)->getJson('/api/deleted?type=counseling-clients')->assertOk()->json('data');
    expect($deleted)->toHaveCount(1);
    expect($deleted[0]['number'])->toBe('CN-2026-0002');
    expect($deleted[0]['reason'])->toBe('Duplicate entry');

    // Restore brings it back with its sessions
    $this->actingAs($admin)->postJson("/api/deleted/counseling-clients/{$client->id}/restore")->assertOk();
    $this->actingAs($admin)->getJson("/api/counseling/clients/{$client->id}")->assertOk();
    $this->actingAs($admin)->getJson("/api/counseling/clients/{$client->id}/sessions")->assertOk()->assertJsonCount(1, 'data');

    $activity = $this->actingAs($admin)->getJson('/api/activity?kind=counseling')->assertOk()->json('data');
    expect(collect($activity)->pluck('summary')->all())->toContain('Deleted client CN-2026-0002', 'Restored client CN-2026-0002');
});

test('admin can delete and restore a remedial student and hides their assessments and training', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $teacher = User::factory()->create(['role' => Role::Teacher]);

    $student = RemedialStudent::factory()->create(['teacher_id' => $teacher->id, 'reg_no' => 'RM-2026-0010']);
    $assessment = RemedialAssessment::factory()->create([
        'student_id' => $student->id,
        'created_by' => $teacher->id,
        'updated_by' => $teacher->id,
    ]);
    $training = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher->id,
    ]);

    $this->actingAs($admin)->deleteJson("/api/remedial/students/{$student->id}", ['reason' => 'Withdrawn'])->assertNoContent();

    $this->actingAs($admin)->getJson("/api/remedial/students/{$student->id}")->assertNotFound();
    $this->actingAs($admin)->getJson("/api/remedial/assessments/{$assessment->id}")->assertNotFound();
    $this->actingAs($admin)->getJson("/api/remedial/training/{$training->id}")->assertNotFound();

    $this->actingAs($admin)->postJson("/api/deleted/remedial-students/{$student->id}/restore")->assertOk();
    $this->actingAs($admin)->getJson("/api/remedial/students/{$student->id}")->assertOk();
    $this->actingAs($admin)->getJson("/api/remedial/assessments/{$assessment->id}")->assertOk();
    $this->actingAs($admin)->getJson("/api/remedial/training/{$training->id}")->assertOk();
});

/** A student with one assessment and one training per subject, all with teacher $teacher. */
function studentWithTwoTrainings(User $teacher): array
{
    $student = RemedialStudent::factory()->create(['teacher_id' => $teacher->id]);
    $assessment = RemedialAssessment::factory()->needing('arabic', 'malayalam')->create([
        'student_id' => $student->id,
        'created_by' => $teacher->id,
        'updated_by' => $teacher->id,
    ]);
    $arabic = TrainingRecord::factory()->create(['assessment_id' => $assessment->id, 'subject' => RemedialSubject::Arabic]);
    $malayalam = TrainingRecord::factory()->create(['assessment_id' => $assessment->id, 'subject' => RemedialSubject::Malayalam]);

    return [$student, $assessment, $arabic, $malayalam];
}

test('restoring a student brings back only the training deleted with them, not training deleted on its own before', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    [$student, $assessment, $arabic, $malayalam] = studentWithTwoTrainings(User::factory()->create(['role' => Role::Teacher]));

    // Monday: the Arabic training is deleted on its own.
    $this->travelTo('2026-12-07 10:00:00');
    $this->actingAs($admin)->deleteJson("/api/remedial/training/{$arabic->id}", ['reason' => 'Entered twice'])->assertNoContent();

    // Wednesday: the whole student is deleted.
    $this->travelTo('2026-12-09 11:00:00');
    $this->actingAs($admin)->deleteJson("/api/remedial/students/{$student->id}", ['reason' => 'Left the school'])->assertNoContent();

    // Neither training is listed on its own while the student is deleted: they belong to the student.
    expect($this->actingAs($admin)->getJson('/api/deleted?type=training-records')->assertOk()->json('data'))->toBe([]);

    $this->actingAs($admin)->postJson("/api/deleted/remedial-students/{$student->id}/restore")->assertOk();

    // The assessment and the Malayalam training come back with the student…
    $this->actingAs($admin)->getJson("/api/remedial/assessments/{$assessment->id}")->assertOk();
    $this->actingAs($admin)->getJson("/api/remedial/training/{$malayalam->id}")->assertOk();
    // …the Arabic training stays deleted, and now shows in the Training tab to restore on its own.
    $this->actingAs($admin)->getJson("/api/remedial/training/{$arabic->id}")->assertNotFound();
    expect($this->actingAs($admin)->getJson('/api/deleted?type=training-records')->json('data.*.id'))->toBe([$arabic->id]);

    $this->actingAs($admin)->postJson("/api/deleted/training-records/{$arabic->id}/restore")->assertOk();
    $this->actingAs($admin)->getJson("/api/remedial/training/{$arabic->id}")->assertOk();
});

test('a training cannot be restored on its own while its student is deleted', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    [$student, , $arabic] = studentWithTwoTrainings(User::factory()->create(['role' => Role::Teacher]));

    $this->actingAs($admin)->deleteJson("/api/remedial/students/{$student->id}", ['reason' => 'Left the school'])->assertNoContent();

    $this->actingAs($admin)->postJson("/api/deleted/training-records/{$arabic->id}/restore")
        ->assertUnprocessable()
        ->assertJsonPath('message', "Restore the student {$student->reg_no} first. This training comes back with them.");
    $this->actingAs($admin)->getJson("/api/remedial/training/{$arabic->id}")->assertNotFound();
});

test('students deleted before this change still get their assessments and training back', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    [$student, $assessment, $arabic, $malayalam] = studentWithTwoTrainings(User::factory()->create(['role' => Role::Teacher]));

    // The old code deleted the children first, so their time could be a second or two earlier.
    RemedialAssessment::whereKey($assessment->id)->update(['deleted_at' => '2026-12-09 11:00:00']);
    TrainingRecord::whereIn('id', [$arabic->id, $malayalam->id])->update(['deleted_at' => '2026-12-09 11:00:01']);
    RemedialStudent::whereKey($student->id)->update(['deleted_at' => '2026-12-09 11:00:02']);

    $this->actingAs($admin)->postJson("/api/deleted/remedial-students/{$student->id}/restore")->assertOk();

    $this->actingAs($admin)->getJson("/api/remedial/assessments/{$assessment->id}")->assertOk();
    $this->actingAs($admin)->getJson("/api/remedial/training/{$arabic->id}")->assertOk();
    $this->actingAs($admin)->getJson("/api/remedial/training/{$malayalam->id}")->assertOk();
});

test('owner psychologist and admin can close and reopen a counseling case', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $otherPsych = User::factory()->create(['role' => Role::Psychologist]);

    $client = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'file_no' => 'CN-2026-0007',
        'status' => CaseStatus::Active,
        'next_followup_on' => today()->toDateString(),
    ]);
    CounselingSession::factory()->create([
        'client_id' => $client->id,
        'day_no' => 1,
        'next_followup_on' => today()->toDateString(),
    ]);

    $this->actingAs($otherPsych)
        ->patchJson("/api/counseling/clients/{$client->id}/status", ['status' => 'closed'])
        ->assertNotFound();

    $this->actingAs($psych)
        ->patchJson("/api/counseling/clients/{$client->id}/status", ['status' => 'closed', 'note' => 'Completed goals'])
        ->assertOk()
        ->assertJsonPath('data.status', 'closed')
        ->assertJsonPath('data.next_followup_on', null);

    $this->actingAs($psych)->getJson('/api/counseling/followups/upcoming')->assertOk()->assertJsonCount(0, 'data');

    $this->actingAs($admin)
        ->patchJson("/api/counseling/clients/{$client->id}/status", ['status' => 'active'])
        ->assertOk()
        ->assertJsonPath('data.status', 'active')
        ->assertJsonPath('data.next_followup_on', today()->toDateString());

    $this->actingAs($admin)->getJson('/api/counseling/clients?status=active')->assertOk()->assertJsonCount(1, 'data');
});

test('owner teacher and admin can discontinue a training with required reason and admin can reopen it', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $teacher = User::factory()->create(['role' => Role::Teacher]);
    $otherTeacher = User::factory()->create(['role' => Role::Teacher]);

    $student = RemedialStudent::factory()->create(['teacher_id' => $teacher->id, 'reg_no' => 'RM-2026-0020']);
    $assessment = RemedialAssessment::factory()->create([
        'student_id' => $student->id,
        'created_by' => $teacher->id,
        'updated_by' => $teacher->id,
    ]);
    $training = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher->id,
        'subject' => RemedialSubject::Malayalam,
        'status' => TrainingStatus::InProgress,
        'started_on' => today()->subDays(5)->toDateString(),
    ]);

    $this->actingAs($otherTeacher)
        ->patchJson("/api/remedial/training/{$training->id}/status", ['status' => 'discontinued', 'reason' => 'Left school'])
        ->assertNotFound();

    // Reason required
    $this->actingAs($teacher)
        ->patchJson("/api/remedial/training/{$training->id}/status", ['status' => 'discontinued'])
        ->assertUnprocessable();

    $this->actingAs($teacher)
        ->patchJson("/api/remedial/training/{$training->id}/status", ['status' => 'discontinued', 'reason' => 'Student moved away'])
        ->assertOk()
        ->assertJsonPath('data.status', 'discontinued')
        ->assertJsonPath('data.discontinued_reason', 'Student moved away');

    // Locked against edits and diary entries
    $this->actingAs($teacher)
        ->postJson("/api/remedial/training/{$training->id}/days", ['entry_date' => today()->toDateString(), 'note' => 'Test'])
        ->assertUnprocessable();

    // Left out of in_progress lists and dashboard, shown in discontinued filter
    $this->actingAs($teacher)->getJson('/api/remedial/training?status=in_progress')->assertOk()->assertJsonCount(0, 'data');
    $this->actingAs($teacher)->getJson('/api/remedial/training?status=discontinued')->assertOk()->assertJsonCount(1, 'data');
    $dash = $this->actingAs($teacher)->getJson('/api/dashboard')->assertOk()->json('data');
    expect($dash['counts']['training_in_progress'])->toBe(0);
    expect($dash['counts']['needs_attention'])->toBe(0);

    // Admin can reopen
    $this->actingAs($admin)->postJson("/api/remedial/training/{$training->id}/reopen")->assertOk()->assertJsonPath('data.status', 'in_progress');
});


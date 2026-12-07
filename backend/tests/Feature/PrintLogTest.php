<?php

use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Models\Activity;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('a guest cannot log a print', function () {
    $client = CounselingClient::factory()->create();
    $training = TrainingRecord::factory()->create();

    $this->postJson("/api/counseling/clients/{$client->id}/printed")->assertUnauthorized();
    $this->postJson("/api/remedial/training/{$training->id}/printed")->assertUnauthorized();
});

test('owner psychologist and admin can log a client print, and activity links to the client', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $otherPsych = User::factory()->create(['role' => Role::Psychologist]);
    $teacher = User::factory()->create(['role' => Role::Teacher]);

    $client = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'file_no' => 'CN-2026-0042',
    ]);

    $this->actingAs($psych)->postJson("/api/counseling/clients/{$client->id}/printed")->assertNoContent();
    $this->actingAs($admin)->postJson("/api/counseling/clients/{$client->id}/printed")->assertNoContent();
    $this->actingAs($otherPsych)->postJson("/api/counseling/clients/{$client->id}/printed")->assertNotFound();
    $this->actingAs($teacher)->postJson("/api/counseling/clients/{$client->id}/printed")->assertNotFound();

    $activity = $this->actingAs($admin)
        ->getJson('/api/activity?kind=counseling')
        ->assertOk()
        ->json('data');

    $printed = collect($activity)->where('event', 'printed')->values();
    expect($printed)->toHaveCount(2);
    expect($printed[0]['summary'])->toBe('Printed the file of client CN-2026-0042');
    expect($printed[0]['record'])->toBe([
        'type' => 'counseling',
        'id' => $client->id,
        'label' => 'CN-2026-0042',
    ]);
});

test('owner teacher and admin can log a training print, and others are refused', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $teacher = User::factory()->create(['role' => Role::Teacher]);
    $otherTeacher = User::factory()->create(['role' => Role::Teacher]);
    $psych = User::factory()->create(['role' => Role::Psychologist]);

    $student = RemedialStudent::factory()->create([
        'teacher_id' => $teacher->id,
        'reg_no' => 'RM-2026-0015',
    ]);
    $assessment = RemedialAssessment::factory()->create([
        'student_id' => $student->id,
        'created_by' => $teacher->id,
        'updated_by' => $teacher->id,
    ]);
    $training = TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher->id,
        'subject' => RemedialSubject::Arabic,
    ]);

    $this->actingAs($teacher)->postJson("/api/remedial/training/{$training->id}/printed")->assertNoContent();
    $this->actingAs($admin)->postJson("/api/remedial/training/{$training->id}/printed")->assertNoContent();
    $this->actingAs($otherTeacher)->postJson("/api/remedial/training/{$training->id}/printed")->assertNotFound();
    $this->actingAs($psych)->postJson("/api/remedial/training/{$training->id}/printed")->assertNotFound();

    $activity = $this->actingAs($admin)
        ->getJson('/api/activity?kind=remedial')
        ->assertOk()
        ->json('data');

    $printed = collect($activity)->where('event', 'printed')->values();
    expect($printed)->toHaveCount(2);
    expect($printed[0]['summary'])->toBe('Printed the Arabic training record of RM-2026-0015');
    expect($printed[0]['record'])->toBe([
        'type' => 'training',
        'id' => $training->id,
        'label' => 'RM-2026-0015',
    ]);
});

test('no clinical text is written to the activity log on print', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $teacher = User::factory()->create(['role' => Role::Teacher]);

    $client = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'diagnostic_formulation' => 'SECRET-PRINT-NOTE diagnosis',
    ]);
    CounselingSession::factory()->create([
        'client_id' => $client->id,
        'day_no' => 1,
        'notes' => 'SECRET-PRINT-NOTE session',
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
        'diagnosis' => 'SECRET-PRINT-NOTE training',
    ]);
    TrainingDay::factory()->create([
        'training_record_id' => $training->id,
        'day_no' => 1,
        'note' => 'SECRET-PRINT-NOTE diary',
    ]);

    Activity::query()->count(); // ensure model booted

    $this->actingAs($psych)->postJson("/api/counseling/clients/{$client->id}/printed")->assertNoContent();
    $this->actingAs($teacher)->postJson("/api/remedial/training/{$training->id}/printed")->assertNoContent();

    $logJson = $this->actingAs($admin)->getJson('/api/activity')->assertOk()->content();
    expect($logJson)->not->toContain('SECRET-PRINT-NOTE');
});


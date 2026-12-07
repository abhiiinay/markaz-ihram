<?php

use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Models\CounselingClient;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('a guest cannot use global search', function () {
    $this->getJson('/api/search?q=test')->assertUnauthorized();
});

test('global search respects role scoping and excludes deleted or clinical text', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych1 = User::factory()->create(['role' => Role::Psychologist, 'name' => 'Dr. Amina']);
    $psych2 = User::factory()->create(['role' => Role::Psychologist, 'name' => 'Dr. Bilal']);
    $teacher1 = User::factory()->create(['role' => Role::Teacher, 'name' => 'Salma']);

    $ownClient = CounselingClient::factory()->create([
        'psychologist_id' => $psych1->id,
        'name' => 'Alpha Client',
        'file_no' => 'CN-2026-0001',
        'diagnostic_formulation' => 'SECRET-SEARCH-NOTE',
    ]);
    CounselingClient::factory()->create([
        'psychologist_id' => $psych2->id,
        'name' => 'Alpha Other Psych',
        'file_no' => 'CN-2026-0002',
    ]);
    $deletedClient = CounselingClient::factory()->create([
        'psychologist_id' => $psych1->id,
        'name' => 'Alpha Deleted',
        'file_no' => 'CN-2026-0003',
    ]);
    $deletedClient->delete();

    $student = RemedialStudent::factory()->create([
        'teacher_id' => $teacher1->id,
        'name' => 'Alpha Student',
        'reg_no' => 'RM-2026-0001',
    ]);
    $assessment = RemedialAssessment::factory()->create([
        'student_id' => $student->id,
        'created_by' => $teacher1->id,
        'updated_by' => $teacher1->id,
    ]);
    TrainingRecord::factory()->create([
        'student_id' => $student->id,
        'assessment_id' => $assessment->id,
        'teacher_id' => $teacher1->id,
        'subject' => RemedialSubject::Arabic,
    ]);

    // Admin finds counseling, assessment and training (not deleted)
    $adminResults = $this->actingAs($admin)->getJson('/api/search?q=Alpha')->assertOk()->json('data');
    expect(collect($adminResults)->pluck('title')->all())
        ->toContain('Alpha Client', 'Alpha Other Psych', 'Alpha Student', 'Alpha Student · Arabic')
        ->not->toContain('Alpha Deleted');

    // Psychologist sees only own counseling client
    $psychResults = $this->actingAs($psych1)->getJson('/api/search?q=Alpha')->assertOk()->json('data');
    expect($psychResults)->toHaveCount(1);
    expect($psychResults[0]['id'])->toBe($ownClient->id);

    // Teacher sees only own student's assessment and training
    $teacherResults = $this->actingAs($teacher1)->getJson('/api/search?q=Alpha')->assertOk()->json('data');
    expect(collect($teacherResults)->pluck('type')->all())->toBe(['assessment', 'training']);

    // Clinical notes are never searchable
    $this->actingAs($admin)->getJson('/api/search?q=SECRET-SEARCH-NOTE')->assertOk()->assertJsonCount(0, 'data');
});


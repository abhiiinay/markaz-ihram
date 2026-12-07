<?php

use App\Enums\CaseStatus;
use App\Enums\Role;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('owner psychologist and admin can reschedule follow-up, updating client and latest session without altering session edit metadata', function () {
    $this->travelTo('2026-12-07 10:00:00');

    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $otherPsych = User::factory()->create(['role' => Role::Psychologist]);

    $client = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'file_no' => 'CN-2026-0002',
        'status' => CaseStatus::Active,
        'sessions_count' => 1,
        'next_followup_on' => '2026-11-30',
    ]);
    $session = CounselingSession::factory()->create([
        'client_id' => $client->id,
        'day_no' => 1,
        'held_on' => '2026-11-23',
        'notes' => 'Keep these notes intact',
        'next_followup_on' => '2026-11-30',
        'created_by' => $psych->id,
        'updated_by' => $psych->id,
    ]);
    $originalUpdatedAt = $session->updated_at->toIso8601String();

    // Another psychologist gets 404
    $this->actingAs($otherPsych)
        ->patchJson("/api/counseling/clients/{$client->id}/followup", ['next_followup_on' => '2026-12-10'])
        ->assertNotFound();

    // Past date rejected
    $this->actingAs($psych)
        ->patchJson("/api/counseling/clients/{$client->id}/followup", ['next_followup_on' => '2026-12-06'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['next_followup_on']);

    // Owner reschedules
    $this->travelTo('2026-12-07 12:00:00');
    $this->actingAs($psych)
        ->patchJson("/api/counseling/clients/{$client->id}/followup", [
            'next_followup_on' => '2026-12-10',
            'reason' => 'Client requested Thursday',
        ])
        ->assertOk()
        ->assertJsonPath('data.next_followup_on', '2026-12-10');

    // Admin can also reschedule
    $this->actingAs($admin)
        ->patchJson("/api/counseling/clients/{$client->id}/followup", [
            'next_followup_on' => '2026-12-12',
        ])
        ->assertOk()
        ->assertJsonPath('data.next_followup_on', '2026-12-12');

    // Latest session's next_followup_on updated without touching notes, updated_by or updated_at
    $freshSession = $session->fresh();
    expect($freshSession->next_followup_on->toDateString())->toBe('2026-12-12');
    expect($freshSession->notes)->toBe('Keep these notes intact');
    expect($freshSession->updated_by)->toBe($psych->id);
    expect($freshSession->updated_at->toIso8601String())->toBe($originalUpdatedAt);

    // Follow-ups due list and dashboard reflect the new date
    $upcoming = $this->actingAs($psych)->getJson('/api/counseling/followups/upcoming')->assertOk()->json('data');
    expect($upcoming[0]['next_followup_on'])->toBe('2026-12-12');

    $dash = $this->actingAs($psych)->getJson('/api/dashboard')->assertOk()->json('data');
    expect($dash['followups']['overdue'])->toHaveCount(0);
    expect($dash['followups']['next_7_days'][0]['next_followup_on'])->toBe('2026-12-12');

    // Activity log records summary + reason
    $activity = $this->actingAs($admin)->getJson('/api/activity?kind=counseling')->assertOk()->json('data');
    $summaries = collect($activity)->pluck('summary')->all();
    expect($summaries)->toContain('Moved the next follow-up of client CN-2026-0002 from 30 Nov 2026 to 10 Dec 2026 (Client requested Thursday)');
});

test('closed client cannot be rescheduled', function () {
    $this->travelTo('2026-12-07 10:00:00');
    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $client = CounselingClient::factory()->create([
        'psychologist_id' => $psych->id,
        'status' => CaseStatus::Closed,
    ]);

    $this->actingAs($psych)
        ->patchJson("/api/counseling/clients/{$client->id}/followup", ['next_followup_on' => '2026-12-10'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['status']);
});


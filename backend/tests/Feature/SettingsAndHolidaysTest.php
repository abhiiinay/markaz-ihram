<?php

use App\Enums\Role;
use App\Models\Holiday;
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

test('WorkingDays::between skips Sundays, skips holidays, returns 0 on same day and respects skip_sundays off', function () {
    // 2026-12-05 (Sat) -> 2026-12-07 (Mon): Sun 2026-12-06 is skipped => 1 working day
    expect(WorkingDays::between(Carbon::parse('2026-12-05'), Carbon::parse('2026-12-07')))->toBe(1);

    // Same day => 0
    expect(WorkingDays::between(Carbon::parse('2026-12-07'), Carbon::parse('2026-12-07')))->toBe(0);

    // Add holiday on Monday 2026-12-07 => Sat to Tue (2026-12-08) has Sun + Mon skipped => 1 working day (Tue)
    Holiday::create(['date' => '2026-12-07', 'name' => 'Test Holiday']);
    WorkingDays::clearCache();
    expect(WorkingDays::between(Carbon::parse('2026-12-05'), Carbon::parse('2026-12-08')))->toBe(1);

    // Turn skip_sundays off => Sat to Tue skips only holiday Mon => 2 working days (Sun, Tue)
    Settings::setMany(['skip_sundays' => false]);
    expect(WorkingDays::between(Carbon::parse('2026-12-05'), Carbon::parse('2026-12-08')))->toBe(2);
});

test('only admin can read or change settings and holidays', function () {
    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $teacher = User::factory()->create(['role' => Role::Teacher]);

    foreach ([$psych, $teacher] as $user) {
        $this->actingAs($user)->getJson('/api/settings')->assertForbidden();
        $this->actingAs($user)->putJson('/api/settings', [
            'session_timeout_minutes' => 20,
            'diary_gap_days' => 2,
            'skip_sundays' => true,
        ])->assertForbidden();
        $this->actingAs($user)->getJson('/api/holidays')->assertForbidden();
        $this->actingAs($user)->postJson('/api/holidays', [
            'date' => '2026-12-25',
            'name' => 'Christmas',
        ])->assertForbidden();
    }
});

test('admin can update settings with range validation, updates session timeout and logs changes', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);

    // Out of range rejected
    $this->actingAs($admin)->putJson('/api/settings', [
        'session_timeout_minutes' => 2,
        'diary_gap_days' => 20,
        'skip_sundays' => true,
    ])->assertUnprocessable()->assertJsonValidationErrors(['session_timeout_minutes', 'diary_gap_days']);

    // Valid update
    $this->actingAs($admin)->putJson('/api/settings', [
        'session_timeout_minutes' => 20,
        'diary_gap_days' => 4,
        'skip_sundays' => false,
    ])->assertOk()->assertJsonPath('data.session_timeout_minutes', 20);

    // /api/me/session reflects the new timeout
    $this->actingAs($admin)->getJson('/api/me/session')->assertOk()->assertJson(['timeout_minutes' => 20]);

    $activity = $this->actingAs($admin)->getJson('/api/activity')->assertOk()->json('data');
    $summaries = collect($activity)->pluck('summary')->all();
    expect($summaries)->toContain(
        'Changed session timeout from 30 to 20 minutes',
        'Changed diary gap from 3 to 4 working days',
        'Turned skip Sundays off',
    );
});

test('admin can add, reject duplicate, list by year and delete holidays with logging', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);

    $created = $this->actingAs($admin)->postJson('/api/holidays', [
        'date' => '2026-12-25',
        'name' => 'Christmas',
    ])->assertCreated()->json('data');

    // Duplicate date rejected
    $this->actingAs($admin)->postJson('/api/holidays', [
        'date' => '2026-12-25',
        'name' => 'Duplicate',
    ])->assertUnprocessable()->assertJsonValidationErrors(['date']);

    $list = $this->actingAs($admin)->getJson('/api/holidays?year=2026')->assertOk()->json('data');
    expect($list)->toHaveCount(1);
    expect($list[0]['name'])->toBe('Christmas');

    $this->actingAs($admin)->deleteJson("/api/holidays/{$created['id']}")->assertNoContent();
    $this->actingAs($admin)->getJson('/api/holidays?year=2026')->assertOk()->assertJsonCount(0, 'data');

    $activity = $this->actingAs($admin)->getJson('/api/activity')->assertOk()->json('data');
    $summaries = collect($activity)->pluck('summary')->all();
    expect($summaries)->toContain('Added holiday 25 Dec 2026, Christmas', 'Removed holiday 25 Dec 2026, Christmas');
});


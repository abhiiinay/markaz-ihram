<?php

use App\Models\Activity;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(now()->setDate(2026, 12, 7)->setTime(11, 0));
    $this->psychologist = User::factory()->psychologist()->create(['name' => 'Fathima']);
    $this->client = CounselingClient::factory()->create([
        'psychologist_id' => $this->psychologist->id,
        'enrolled_on' => '2026-12-01',
        'file_no' => 'CN-2026-0007',
    ]);
});

function sessionPayload(array $overrides = []): array
{
    return array_merge([
        'held_on' => '2026-12-01',
        'notes' => 'Built rapport. Client describes poor sleep and exam worry.',
        'next_followup_on' => '2026-12-08',
        'closes_case' => false,
    ], $overrides);
}

function addSession(array $overrides = [])
{
    return test()->postJson('/api/counseling/clients/'.test()->client->id.'/sessions', sessionPayload($overrides));
}

// --- Day 1 and the follow-ups after it -----------------------------------------

it('saves the first session as Day 1, and the client gets its next follow-up', function () {
    $this->actingAs($this->psychologist);

    addSession()->assertCreated()
        ->assertJsonPath('data.day_no', 1)
        ->assertJsonPath('data.held_on', '2026-12-01')
        ->assertJsonPath('data.next_followup_on', '2026-12-08')
        ->assertJsonPath('data.written_by.name', 'Fathima')
        ->assertJsonPath('data.can_edit', true);

    $client = $this->client->fresh();
    expect($client->sessions_count)->toBe(1)
        ->and($client->next_followup_on->toDateString())->toBe('2026-12-08')
        ->and($client->last_activity_on->toDateString())->toBe('2026-12-01');
});

it('numbers each follow-up as the next day', function () {
    $this->actingAs($this->psychologist);

    addSession()->assertCreated();
    addSession(['held_on' => '2026-12-04', 'next_followup_on' => '2026-12-11'])->assertJsonPath('data.day_no', 2);
    addSession(['held_on' => '2026-12-07', 'next_followup_on' => '2026-12-14'])->assertJsonPath('data.day_no', 3);

    $this->getJson("/api/counseling/clients/{$this->client->id}/sessions")
        ->assertOk()
        ->assertJsonPath('data.*.day_no', [3, 2, 1]); // newest first

    expect($this->client->fresh()->next_followup_on->toDateString())->toBe('2026-12-14')
        ->and($this->client->fresh()->last_activity_on->toDateString())->toBe('2026-12-07');
});

it('puts a client with a new session at the top of the client table', function () {
    $other = CounselingClient::factory()->create(['psychologist_id' => $this->psychologist->id, 'enrolled_on' => '2026-12-05']);
    $this->actingAs($this->psychologist);

    expect($this->getJson('/api/counseling/clients')->json('data.0.id'))->toBe($other->id);

    addSession(['held_on' => '2026-12-06']);

    expect($this->getJson('/api/counseling/clients')->json('data.0.id'))->toBe($this->client->id);
});

it('keeps the session notes encrypted at rest', function () {
    $this->actingAs($this->psychologist);
    addSession()->assertCreated();

    $raw = DB::table('counseling_sessions')->value('notes');
    expect($raw)->not->toContain('poor sleep')
        ->and(CounselingSession::first()->notes)->toContain('poor sleep');
});

// --- Closing and reopening -------------------------------------------------------

it('closes the case when a session says so, with no next follow-up', function () {
    $this->actingAs($this->psychologist);

    addSession(['closes_case' => true, 'next_followup_on' => '2026-12-20'])->assertCreated()
        ->assertJsonPath('data.closes_case', true)
        ->assertJsonPath('data.next_followup_on', null);

    $client = $this->client->fresh();
    expect($client->status->value)->toBe('closed')
        ->and($client->next_followup_on)->toBeNull();
});

it('reopens a closed case when another session is added', function () {
    $this->actingAs($this->psychologist);
    addSession(['closes_case' => true]);

    addSession(['held_on' => '2026-12-06', 'next_followup_on' => '2026-12-13'])->assertCreated();

    expect($this->client->fresh()->status->value)->toBe('active')
        ->and($this->client->fresh()->next_followup_on->toDateString())->toBe('2026-12-13');
});

// --- The form's rules ---------------------------------------------------------------

it('validates a session', function (array $input, string $field, string $message) {
    $this->actingAs($this->psychologist);

    addSession($input)->assertUnprocessable()->assertJsonValidationErrors([$field => $message]);
})->with([
    'no notes' => [['notes' => ''], 'notes', 'Write the session notes.'],
    'no next follow-up' => [['next_followup_on' => null], 'next_followup_on', 'Choose the next follow-up date, or close the case.'],
    'follow-up not after the session' => [['next_followup_on' => '2026-12-01'], 'next_followup_on', 'The next follow-up must be after the session date.'],
    'in the future' => [['held_on' => '2026-12-08', 'next_followup_on' => '2026-12-15'], 'held_on', 'The session date cannot be in the future.'],
    'before the enrolment' => [['held_on' => '2026-11-30'], 'held_on', 'The session date cannot be before the enrolment (1 Dec 2026).'],
]);

it('keeps the days in date order', function () {
    $this->actingAs($this->psychologist);
    addSession(['held_on' => '2026-12-04', 'next_followup_on' => '2026-12-11']);

    addSession(['held_on' => '2026-12-03'])
        ->assertJsonValidationErrors(['held_on' => 'The session date cannot be before Day 1 (4 Dec 2026).']);
});

// --- Who may read, add and change sessions -----------------------------------------

it('answers 404 to another psychologist, and keeps teachers out', function (string $role) {
    $outsider = User::factory()->create(['role' => $role]);
    CounselingSession::factory()->create(['client_id' => $this->client->id]);
    $this->actingAs($outsider);

    $this->getJson("/api/counseling/clients/{$this->client->id}/sessions")->assertNotFound();
    addSession()->assertNotFound();
    $this->putJson('/api/counseling/sessions/'.CounselingSession::first()->id, sessionPayload())->assertNotFound();
})->with(['psychologist', 'teacher']);

it('lets the admin add a session for any client', function () {
    $this->actingAs(User::factory()->admin()->create());

    addSession()->assertCreated()->assertJsonPath('data.day_no', 1);
});

it('lets the author change a session for 7 days, then only the admin', function () {
    $this->actingAs($this->psychologist);
    $id = addSession()->json('data.id');

    $this->putJson("/api/counseling/sessions/{$id}", sessionPayload(['notes' => 'Corrected notes.']))
        ->assertOk()
        ->assertJsonPath('data.notes', 'Corrected notes.');

    $this->travel(8)->days();

    $this->putJson("/api/counseling/sessions/{$id}", sessionPayload(['notes' => 'Too late.']))
        ->assertForbidden()
        ->assertJsonPath('message', 'A session can be changed for 7 days after it is written. Ask the admin if it needs changing.');
    $this->getJson("/api/counseling/clients/{$this->client->id}/sessions")->assertJsonPath('data.0.can_edit', false);

    $this->actingAs(User::factory()->admin()->create())
        ->putJson("/api/counseling/sessions/{$id}", sessionPayload(['notes' => 'Changed by the admin.']))
        ->assertOk();
});

it('lets only the latest session close the case', function () {
    $this->actingAs($this->psychologist);
    $first = addSession()->json('data.id');
    addSession(['held_on' => '2026-12-05', 'next_followup_on' => '2026-12-12']);

    $this->putJson("/api/counseling/sessions/{$first}", sessionPayload(['closes_case' => true]))
        ->assertJsonValidationErrors(['closes_case' => 'Only the latest session can close the case.']);
});

it('keeps an edited day between the days around it', function () {
    $this->actingAs($this->psychologist);
    $first = addSession()->json('data.id');
    addSession(['held_on' => '2026-12-05', 'next_followup_on' => '2026-12-12']);

    $this->putJson("/api/counseling/sessions/{$first}", sessionPayload(['held_on' => '2026-12-06', 'next_followup_on' => '2026-12-09']))
        ->assertJsonValidationErrors(['held_on' => 'The session date cannot be after Day 2 (5 Dec 2026).']);
});

it('moves the client\'s next follow-up when the latest session is changed', function () {
    $this->actingAs($this->psychologist);
    $id = addSession()->json('data.id');

    $this->putJson("/api/counseling/sessions/{$id}", sessionPayload(['next_followup_on' => '2026-12-10']))->assertOk();

    expect($this->client->fresh()->next_followup_on->toDateString())->toBe('2026-12-10');
});

// --- Follow-ups due ---------------------------------------------------------------

it('lists overdue follow-ups and those in the next 7 days, soonest first, only for the user\'s clients', function () {
    $mine = fn (string $next, array $extra = []) => CounselingClient::factory()->create([
        'psychologist_id' => $this->psychologist->id, 'next_followup_on' => $next, ...$extra,
    ]);
    $overdue = $mine('2026-12-03');
    $today = $mine('2026-12-07');
    $soon = $mine('2026-12-12');
    $mine('2026-12-20'); // too far
    $mine('2026-12-05', ['status' => 'closed']);
    CounselingClient::factory()->create(['next_followup_on' => '2026-12-08']); // another psychologist's

    $this->actingAs($this->psychologist)
        ->getJson('/api/counseling/followups/upcoming')
        ->assertOk()
        ->assertJsonPath('data.*.id', [$overdue->id, $today->id, $soon->id]);

    // The admin sees every psychologist's.
    $this->actingAs(User::factory()->admin()->create())
        ->getJson('/api/counseling/followups/upcoming')
        ->assertJsonCount(4, 'data');
});

it('keeps follow-ups from teachers', function () {
    $this->actingAs(User::factory()->teacher()->create())
        ->getJson('/api/counseling/followups/upcoming')
        ->assertForbidden();
});

// --- The activity log ----------------------------------------------------------------

it('logs each session without its notes', function () {
    $this->actingAs($this->psychologist);
    $id = addSession()->json('data.id');
    $this->putJson("/api/counseling/sessions/{$id}", sessionPayload(['notes' => 'Second version of the notes.']));

    $lines = Activity::where('subject_type', (new CounselingSession)->getMorphClass())->orderBy('id')->get();
    expect($lines->map->getProperty('summary')->all())->toBe([
        'Wrote the Day 1 session of client CN-2026-0007',
        'Edited the Day 1 session of client CN-2026-0007',
    ])
        ->and($lines[1]->getProperty('changed'))->toBe(['notes'])
        ->and(json_encode($lines->map->getAttributes()))->not->toContain('Second version');

    $this->actingAs(User::factory()->admin()->create())
        ->getJson('/api/activity?kind=counseling')
        ->assertJsonFragment(['summary' => 'Edited the Day 1 session of client CN-2026-0007', 'details' => ['Changed: Session notes']])
        ->assertJsonFragment(['record' => ['type' => 'counseling', 'id' => $this->client->id, 'label' => 'CN-2026-0007']]);
});

it('lets an older session that closed the case keep saying so after the case was reopened', function () {
    $this->actingAs($this->psychologist);
    $closing = addSession(['closes_case' => true])->json('data.id');
    addSession(['held_on' => '2026-12-06', 'next_followup_on' => '2026-12-13']);

    $this->putJson("/api/counseling/sessions/{$closing}", sessionPayload(['closes_case' => true, 'notes' => 'Clarified notes.']))
        ->assertOk();

    expect($this->client->fresh()->status->value)->toBe('active');
});

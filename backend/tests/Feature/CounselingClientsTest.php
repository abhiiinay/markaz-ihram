<?php

use App\Models\CounselingClient;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/** A complete enrolment, as the form sends it. */
function clientPayload(array $overrides = []): array
{
    return array_merge([
        'enrolled_on' => now()->toDateString(),
        'name' => 'Muhammed Shafi',
        'gender' => 'male',
        'age' => 21,
        'informant_name' => 'Abdul Kareem',
        'address' => "Kunnamangalam\nKozhikode",
        'phone' => '9876543210',
        'marital_status' => 'unmarried',
        'religion' => 'Islam',
        'education' => 'BA English',
        'occupation' => 'Student',
        'family_income' => 25000,
        'family_size' => 5,
        'adults' => 3,
        'children' => 2,
        'family_tree' => [
            'father' => ['name' => 'Abdul Kareem', 'age' => 52],
            'mother' => ['name' => 'Sainaba', 'age' => 45],
            'children' => [
                ['name' => null, 'age' => null, 'is_client' => true],
                ['name' => 'Fida', 'age' => 17, 'is_client' => false],
                ['name' => 'Hiba', 'age' => 12, 'is_client' => false],
            ],
            'notes' => 'Grandmother lives with the family.',
        ],
        'family_mental_illness_history' => 'None reported.',
        'client_report' => 'Cannot concentrate on studies; poor sleep for two months.',
        'past_illness' => 'Typhoid at age 12.',
        'substance_abuse_history' => 'None.',
        'premorbid_personality' => 'Sociable, organised.',
        'mental_status_examination' => 'Anxious affect, coherent speech.',
        'insight' => 'Partial',
        'informant_report' => 'Father reports withdrawal at home.',
        'diagnostic_formulation' => 'Adjustment difficulties.',
        'therapeutic_plan' => 'Weekly CBT sessions.',
        'referred_to' => '',
        'consent' => true,
        'consent_by' => 'self',
        'consent_name' => 'Muhammed Shafi',
    ], $overrides);
}

// --- Who can reach counseling clients -----------------------------------

it('asks guests to log in', function () {
    $this->getJson('/api/counseling/clients')->assertUnauthorized();
    $this->postJson('/api/counseling/clients', clientPayload())->assertUnauthorized();
});

it('keeps teachers out of counseling entirely', function () {
    $teacher = User::factory()->teacher()->create();
    $client = CounselingClient::factory()->create();

    $this->actingAs($teacher)->getJson('/api/counseling/clients')->assertForbidden();
    $this->actingAs($teacher)->postJson('/api/counseling/clients', clientPayload())->assertForbidden();
    $this->actingAs($teacher)->getJson("/api/counseling/clients/{$client->id}")->assertNotFound();
    $this->actingAs($teacher)->putJson("/api/counseling/clients/{$client->id}", clientPayload())->assertNotFound();
});

it('answers 404 when a psychologist opens another psychologist\'s client', function () {
    $psychologist = User::factory()->psychologist()->create();
    $theirs = CounselingClient::factory()->create();

    $this->actingAs($psychologist)->getJson("/api/counseling/clients/{$theirs->id}")->assertNotFound();
    $this->actingAs($psychologist)->putJson("/api/counseling/clients/{$theirs->id}", clientPayload())->assertNotFound();
    expect($theirs->fresh()->name)->not->toBe('Muhammed Shafi');
});

// --- Enrolling -----------------------------------------------------------

it('lets a psychologist enrol a client, always for themselves', function () {
    $psychologist = User::factory()->psychologist()->create(['name' => 'Dr. Fathima']);
    $other = User::factory()->psychologist()->create();

    $response = $this->actingAs($psychologist)
        ->postJson('/api/counseling/clients', clientPayload(['psychologist_id' => $other->id]))
        ->assertCreated()
        ->assertJsonPath('data.psychologist.name', 'Dr. Fathima')
        ->assertJsonPath('data.status', 'active')
        ->assertJsonPath('data.file_no', 'CN-'.now()->year.'-0001')
        ->assertJsonPath('data.client_report', 'Cannot concentrate on studies; poor sleep for two months.');

    $client = CounselingClient::findOrFail($response->json('data.id'));
    expect($client->psychologist_id)->toBe($psychologist->id)
        ->and($client->created_by)->toBe($psychologist->id)
        ->and($client->consent_at)->not->toBeNull()
        ->and($client->last_activity_on->toDateString())->toBe(now()->toDateString());
});

it('makes the admin choose an active psychologist', function () {
    $admin = User::factory()->admin()->create();
    $active = User::factory()->psychologist()->create(['name' => 'Dr. Anwar']);
    $inactive = User::factory()->psychologist()->inactive()->create();
    $teacher = User::factory()->teacher()->create();

    $this->actingAs($admin)->postJson('/api/counseling/clients', clientPayload())
        ->assertJsonValidationErrors('psychologist_id');
    $this->actingAs($admin)->postJson('/api/counseling/clients', clientPayload(['psychologist_id' => $inactive->id]))
        ->assertJsonValidationErrors('psychologist_id');
    $this->actingAs($admin)->postJson('/api/counseling/clients', clientPayload(['psychologist_id' => $teacher->id]))
        ->assertJsonValidationErrors('psychologist_id');

    $this->actingAs($admin)->postJson('/api/counseling/clients', clientPayload(['psychologist_id' => $active->id]))
        ->assertCreated()
        ->assertJsonPath('data.psychologist.id', $active->id)
        ->assertJsonPath('data.psychologist.name', 'Dr. Anwar');
});

it('numbers files per year, counting up', function () {
    $psychologist = User::factory()->psychologist()->create();
    $year = now()->year;

    $first = $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload())->json('data.file_no');
    $second = $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload())->json('data.file_no');
    $lastYear = $this->actingAs($psychologist)
        ->postJson('/api/counseling/clients', clientPayload(['enrolled_on' => now()->subYear()->startOfYear()->toDateString()]))
        ->json('data.file_no');

    expect($first)->toBe("CN-{$year}-0001")
        ->and($second)->toBe("CN-{$year}-0002")
        ->and($lastYear)->toBe('CN-'.($year - 1).'-0001');
});

it('validates the enrolment form', function (array $overrides, string $field) {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload($overrides))
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);
})->with([
    'missing name' => [['name' => ''], 'name'],
    'unknown gender' => [['gender' => 'x'], 'gender'],
    'age zero' => [['age' => 0], 'age'],
    'short phone' => [['phone' => '98765'], 'phone'],
    'date in the future' => [['enrolled_on' => now()->addDay()->toDateString()], 'enrolled_on'],
    'unknown marital status' => [['marital_status' => 'engaged'], 'marital_status'],
    'no client report' => [['client_report' => ''], 'client_report'],
    'family size does not add up' => [['family_size' => 6], 'family_size'],
    'consent not recorded' => [['consent' => false], 'consent'],
    'consent without a name' => [['consent_name' => ''], 'consent_name'],
    'under 18 with own consent' => [['age' => 15, 'consent_by' => 'self'], 'consent_by'],
]);

it('accepts a client under 18 with a guardian\'s consent', function () {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)
        ->postJson('/api/counseling/clients', clientPayload(['age' => 15, 'consent_by' => 'guardian', 'consent_name' => 'Abdul Kareem']))
        ->assertCreated()
        ->assertJsonPath('data.consent_by', 'guardian');
});

it('stores the case history encrypted', function () {
    $psychologist = User::factory()->psychologist()->create();
    $id = $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload())->json('data.id');

    $raw = DB::table('counseling_clients')->where('id', $id)->first();

    expect($raw->client_report)->not->toContain('poor sleep')
        ->and(Crypt::decryptString($raw->client_report))->toBe('Cannot concentrate on studies; poor sleep for two months.')
        ->and($raw->name)->toBe('Muhammed Shafi'); // plain, so it can be searched
});

// --- Lists ---------------------------------------------------------------

it('shows a psychologist only their own clients', function () {
    $psychologist = User::factory()->psychologist()->create();
    CounselingClient::factory()->count(2)->create(['psychologist_id' => $psychologist->id]);
    CounselingClient::factory()->count(3)->create();

    $this->actingAs($psychologist)->getJson('/api/counseling/clients')
        ->assertOk()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('meta.total', 2);
});

it('shows the admin every client with the psychologist\'s name, and filters by psychologist', function () {
    $admin = User::factory()->admin()->create();
    $fathima = User::factory()->psychologist()->create(['name' => 'Dr. Fathima']);
    CounselingClient::factory()->create(['psychologist_id' => $fathima->id]);
    CounselingClient::factory()->count(2)->create();

    $this->actingAs($admin)->getJson('/api/counseling/clients')->assertJsonCount(3, 'data');
    $this->actingAs($admin)->getJson("/api/counseling/clients?psychologist_id={$fathima->id}")
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.psychologist.name', 'Dr. Fathima');
});

it('ignores the psychologist filter for a psychologist', function () {
    $psychologist = User::factory()->psychologist()->create();
    $other = CounselingClient::factory()->create();

    $this->actingAs($psychologist)
        ->getJson("/api/counseling/clients?psychologist_id={$other->psychologist_id}")
        ->assertJsonCount(0, 'data');
});

it('lists active clients by default, newest activity first, and searches', function () {
    $admin = User::factory()->admin()->create();
    CounselingClient::factory()->create(['name' => 'Older', 'enrolled_on' => now()->subDays(10)]);
    CounselingClient::factory()->create(['name' => 'Newer', 'enrolled_on' => now()->subDay(), 'phone' => '9000000001']);
    CounselingClient::factory()->closed()->create(['name' => 'Closed one']);

    $this->actingAs($admin)->getJson('/api/counseling/clients')
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.name', 'Newer')
        ->assertJsonPath('data.1.name', 'Older');

    $this->actingAs($admin)->getJson('/api/counseling/clients?status=all')->assertJsonCount(3, 'data');
    $this->actingAs($admin)->getJson('/api/counseling/clients?status=closed')->assertJsonPath('data.0.name', 'Closed one');
    $this->actingAs($admin)->getJson('/api/counseling/clients?q=9000000001')->assertJsonPath('data.0.name', 'Newer');
    $this->actingAs($admin)->getJson('/api/counseling/clients?q=old')->assertJsonCount(1, 'data');
});

it('leaves the case history out of the list', function () {
    $admin = User::factory()->admin()->create();
    CounselingClient::factory()->create();

    $row = $this->actingAs($admin)->getJson('/api/counseling/clients')->json('data.0');

    expect($row)->toHaveKeys(['file_no', 'name', 'phone', 'psychologist', 'status'])
        ->not->toHaveKey('client_report');
});

// --- Viewing and editing -------------------------------------------------

it('lets a psychologist open and edit their own client, but not reassign it', function () {
    $psychologist = User::factory()->psychologist()->create();
    $other = User::factory()->psychologist()->create();
    $client = CounselingClient::factory()->create(['psychologist_id' => $psychologist->id]);

    $this->actingAs($psychologist)->getJson("/api/counseling/clients/{$client->id}")
        ->assertOk()
        ->assertJsonPath('data.file_no', $client->file_no);

    $this->actingAs($psychologist)
        ->putJson("/api/counseling/clients/{$client->id}", clientPayload(['name' => 'Renamed', 'psychologist_id' => $other->id]))
        ->assertOk()
        ->assertJsonPath('data.name', 'Renamed')
        ->assertJsonPath('data.file_no', $client->file_no);

    expect($client->fresh()->psychologist_id)->toBe($psychologist->id)
        ->and($client->fresh()->updated_by)->toBe($psychologist->id);
});

it('lets the admin reassign a client to another psychologist', function () {
    $admin = User::factory()->admin()->create();
    $newPsychologist = User::factory()->psychologist()->create();
    $client = CounselingClient::factory()->create();

    $this->actingAs($admin)
        ->putJson("/api/counseling/clients/{$client->id}", clientPayload(['psychologist_id' => $newPsychologist->id]))
        ->assertOk()
        ->assertJsonPath('data.psychologist.id', $newPsychologist->id);
});

it('does not ask for consent again when editing', function () {
    $psychologist = User::factory()->psychologist()->create();
    $client = CounselingClient::factory()->create(['psychologist_id' => $psychologist->id, 'consent_name' => 'Original']);

    $payload = clientPayload(['consent_name' => 'Changed']);
    unset($payload['consent'], $payload['consent_by']);

    $this->actingAs($psychologist)->putJson("/api/counseling/clients/{$client->id}", $payload)->assertOk();

    expect($client->fresh()->consent_name)->toBe('Original');
});

// --- Family tree ---------------------------------------------------------

it('saves the family tree with parents, the client and siblings in order', function () {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload())
        ->assertCreated()
        ->assertJsonPath('data.family_tree.father', ['name' => 'Abdul Kareem', 'age' => 52, 'deceased' => false])
        ->assertJsonPath('data.family_tree.mother.name', 'Sainaba')
        ->assertJsonPath('data.family_tree.children.0.is_client', true)
        ->assertJsonPath('data.family_tree.children.1.name', 'Fida')
        ->assertJsonPath('data.family_tree.children.2.name', 'Hiba')
        ->assertJsonPath('data.family_tree.notes', 'Grandmother lives with the family.');
});

it('keeps the family tree encrypted at rest', function () {
    $psychologist = User::factory()->psychologist()->create();
    $id = $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload())->json('data.id');

    $raw = DB::table('counseling_clients')->where('id', $id)->value('family_tree');

    expect($raw)->not->toContain('Sainaba')
        ->and(json_decode(Crypt::decryptString($raw), true)['mother']['name'])->toBe('Sainaba');
});

it('drops empty sibling boxes and keeps no name on the client\'s box', function () {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload(['family_tree' => [
        'father' => ['name' => '', 'age' => null],
        'mother' => ['name' => 'Sainaba', 'age' => null],
        'children' => [
            ['name' => '', 'age' => null, 'is_client' => false],
            ['name' => 'Typed by mistake', 'age' => null, 'is_client' => true],
        ],
        'notes' => '',
    ]]))
        ->assertCreated()
        ->assertJsonPath('data.family_tree.father', null)
        ->assertJsonPath('data.family_tree.children', [['name' => null, 'age' => null, 'gender' => null, 'deceased' => false, 'is_client' => true]])
        ->assertJsonPath('data.family_tree.notes', null);
});

it('saves no tree when nothing was filled in', function () {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload(['family_tree' => [
        'father' => null,
        'mother' => null,
        'children' => [['name' => null, 'age' => null, 'is_client' => true]],
        'notes' => null,
    ]]))
        ->assertCreated()
        ->assertJsonPath('data.family_tree', null);
});

it('validates the family tree', function (array $tree, string $field) {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload(['family_tree' => $tree]))
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);
})->with([
    'no client box' => [['children' => [['name' => 'Fida', 'age' => 17, 'is_client' => false]]], 'family_tree.children'],
    'two client boxes' => [['children' => [
        ['name' => null, 'age' => null, 'is_client' => true],
        ['name' => null, 'age' => null, 'is_client' => true],
    ]], 'family_tree.children'],
    'impossible age' => [['father' => ['name' => 'Abdul Kareem', 'age' => 150]], 'family_tree.father.age'],
    'unknown part' => [['grandfather' => ['name' => 'Moideen']], 'family_tree'],
]);

it('keeps a spouse and the client\'s own children for a married client', function () {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload([
        'marital_status' => 'married',
        'family_tree' => [
            'father' => ['name' => 'Abdul Kareem', 'age' => 70, 'deceased' => true],
            'children' => [['is_client' => true]],
            'spouse' => ['name' => 'Shahana', 'age' => 31, 'gender' => 'female'],
            'own_children' => [
                ['name' => 'Ameen', 'age' => 6, 'gender' => 'male'],
                ['name' => 'Aysha', 'age' => 3, 'gender' => 'female'],
            ],
        ],
    ]))
        ->assertCreated()
        ->assertJsonPath('data.family_tree.father.deceased', true)
        ->assertJsonPath('data.family_tree.spouse', ['name' => 'Shahana', 'age' => 31, 'gender' => 'female', 'deceased' => false])
        ->assertJsonPath('data.family_tree.own_children.1.name', 'Aysha')
        ->assertJsonPath('data.family_tree.own_children.1.gender', 'female');
});

it('leaves out a spouse and own children for an unmarried client', function () {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload([
        'marital_status' => 'unmarried',
        'family_tree' => [
            'mother' => ['name' => 'Sainaba'],
            'children' => [['is_client' => true]],
            'spouse' => ['name' => 'Left over', 'gender' => 'female'],
            'own_children' => [['name' => 'Left over too']],
        ],
    ]))
        ->assertCreated()
        ->assertJsonPath('data.family_tree.spouse', null)
        ->assertJsonPath('data.family_tree.own_children', []);
});

it('marks a widowed client\'s spouse as having died', function () {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload([
        'marital_status' => 'widowed',
        'family_tree' => [
            'children' => [['is_client' => true]],
            'spouse' => ['name' => 'Rasheed', 'gender' => 'male', 'deceased' => false],
        ],
    ]))
        ->assertCreated()
        ->assertJsonPath('data.family_tree.spouse.deceased', true);
});

it('keeps a sibling known only by gender, like an unnamed brother', function () {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload([
        'family_tree' => ['children' => [['is_client' => true], ['gender' => 'male', 'is_client' => false]]],
    ]))
        ->assertCreated()
        ->assertJsonPath('data.family_tree.children.1', ['name' => null, 'age' => null, 'gender' => 'male', 'deceased' => false, 'is_client' => false]);
});

it('rejects a gender the tree does not draw', function () {
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($psychologist)->postJson('/api/counseling/clients', clientPayload([
        'marital_status' => 'married',
        'family_tree' => ['children' => [['is_client' => true]], 'spouse' => ['name' => 'X', 'gender' => 'unknown']],
    ]))->assertJsonValidationErrors('family_tree.spouse.gender');
});

it('answers with every part of the tree, even for a tree saved before spouses and gender', function () {
    $admin = User::factory()->admin()->create();
    $client = CounselingClient::factory()->create(['family_tree' => [
        'father' => ['name' => 'Abdul Kareem', 'age' => 52],
        'mother' => null,
        'children' => [['name' => null, 'age' => null, 'is_client' => true]],
        'notes' => null,
    ]]);

    $this->actingAs($admin)->getJson("/api/counseling/clients/{$client->id}")
        ->assertJsonPath('data.family_tree.father', ['name' => 'Abdul Kareem', 'age' => 52, 'deceased' => false])
        ->assertJsonPath('data.family_tree.children.0.gender', null)
        ->assertJsonPath('data.family_tree.spouse', null)
        ->assertJsonPath('data.family_tree.own_children', []);
});

<?php

use App\Models\User;
use App\Notifications\QueuedResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

beforeEach(function () {
    Notification::fake();
    // Login needs a cookie session, which Sanctum gives first-party requests only.
    config(['sanctum.stateful' => ['localhost:5173']]);
});

function staffPayload(array $overrides = []): array
{
    return array_merge([
        'name' => 'Fathima Rahman',
        'email' => 'fathima@markaz.test',
        'phone' => '9876543210',
        'gender' => 'female',
        'role' => 'psychologist',
        'designation' => 'Counseling Psychologist',
        'qualifications' => [
            ['degree' => 'MSc Clinical Psychology', 'institution' => 'University of Calicut', 'year' => 2016],
        ],
        'work_history' => [],
        'languages' => ['Malayalam', 'English'],
    ], $overrides);
}

function loginAs(string $email, string $password)
{
    return test()->withHeader('Origin', 'http://localhost:5173')
        ->postJson('/api/login', ['email' => $email, 'password' => $password]);
}

// --- Who can reach the staff endpoints -----------------------------------

it('asks guests to log in', function () {
    $this->getJson('/api/users')->assertUnauthorized();
    $this->postJson('/api/users', staffPayload())->assertUnauthorized();
});

it('refuses the staff list and new accounts to non-admins', function (string $role) {
    $user = User::factory()->create(['role' => $role]);

    $this->actingAs($user)->getJson('/api/users')->assertForbidden();
    $this->actingAs($user)->postJson('/api/users', staffPayload())->assertForbidden();
    expect(User::where('email', 'fathima@markaz.test')->exists())->toBeFalse();
})->with(['psychologist', 'teacher']);

it('answers 404 to non-admins on any single staff record', function (string $role) {
    $user = User::factory()->create(['role' => $role]);
    $other = User::factory()->teacher()->create();

    $this->actingAs($user)->getJson("/api/users/{$other->id}")->assertNotFound();
    $this->actingAs($user)->putJson("/api/users/{$other->id}", staffPayload())->assertNotFound();
    $this->actingAs($user)->patchJson("/api/users/{$other->id}/status", ['is_active' => false])->assertNotFound();
    $this->actingAs($user)->postJson("/api/users/{$other->id}/password-reset")->assertNotFound();
    expect($other->fresh()->is_active)->toBeTrue();
})->with(['psychologist', 'teacher']);

// --- Listing -------------------------------------------------------------

it('lists staff for the admin, paginated with meta', function () {
    $admin = User::factory()->admin()->create(['name' => 'Admin']);
    User::factory()->teacher()->count(3)->create();

    $this->actingAs($admin)->getJson('/api/users?per_page=5')
        ->assertOk()
        ->assertJsonCount(4, 'data')
        ->assertJsonPath('meta.total', 4)
        ->assertJsonStructure(['data' => [['id', 'name', 'email', 'phone', 'role', 'is_active', 'last_login_at']], 'meta', 'links']);
});

it('filters the staff list by search, status and role', function () {
    $admin = User::factory()->admin()->create(['name' => 'Admin']);
    User::factory()->teacher()->create(['name' => 'Anwar Teacher']);
    User::factory()->teacher()->inactive()->create(['name' => 'Bushra Teacher']);
    User::factory()->psychologist()->create(['name' => 'Anwar Psychologist']);

    $this->actingAs($admin)->getJson('/api/users?q=anwar')->assertJsonCount(2, 'data');
    $this->actingAs($admin)->getJson('/api/users?status=inactive')
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.name', 'Bushra Teacher');
    $this->actingAs($admin)->getJson('/api/users?role=psychologist')
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.name', 'Anwar Psychologist');
});

// --- Creating ------------------------------------------------------------

it('creates a staff account and emails a set-password link', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->postJson('/api/users', staffPayload(['email' => ' Fathima@Markaz.test ']))
        ->assertCreated()
        ->assertJsonPath('data.email', 'fathima@markaz.test')
        ->assertJsonPath('data.role', 'psychologist')
        ->assertJsonPath('data.is_active', true);

    $staff = User::where('email', 'fathima@markaz.test')->firstOrFail();

    Notification::assertSentTo($staff, QueuedResetPassword::class, function (QueuedResetPassword $notification) use ($staff) {
        return str_contains($notification->toMail($staff)->actionUrl, '/reset-password?token=');
    });
});

it('never lets the admin set a staff password', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)
        ->postJson('/api/users', staffPayload(['password' => 'chosen-by-admin-1']))
        ->assertCreated();

    $staff = User::where('email', 'fathima@markaz.test')->firstOrFail();
    expect(Hash::check('chosen-by-admin-1', $staff->password))->toBeFalse();
});

it('validates new staff accounts', function (array $payload, string $field) {
    $admin = User::factory()->admin()->create();
    User::factory()->create(['email' => 'taken@markaz.test']);

    $this->actingAs($admin)->postJson('/api/users', staffPayload($payload))
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);
})->with([
    'missing name' => [['name' => ''], 'name'],
    'bad email' => [['email' => 'not-an-email'], 'email'],
    'email in use' => [['email' => 'TAKEN@markaz.test'], 'email'],
    'short phone' => [['phone' => '12345'], 'phone'],
    'unknown role' => [['role' => 'superuser'], 'role'],
]);

// --- Viewing and editing -------------------------------------------------

it('lets the admin view and edit a staff account', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create(['email' => 'old@markaz.test']);

    $this->actingAs($admin)->getJson("/api/users/{$staff->id}")
        ->assertOk()
        ->assertJsonPath('data.email', 'old@markaz.test');

    $this->actingAs($admin)->putJson("/api/users/{$staff->id}", staffPayload(['email' => 'new@markaz.test']))
        ->assertOk()
        ->assertJsonPath('data.email', 'new@markaz.test')
        ->assertJsonPath('data.role', 'psychologist');
});

it('keeps an email address unique when editing', function () {
    $admin = User::factory()->admin()->create();
    User::factory()->create(['email' => 'taken@markaz.test']);
    $staff = User::factory()->teacher()->create(['email' => 'mine@markaz.test']);

    $this->actingAs($admin)->putJson("/api/users/{$staff->id}", staffPayload(['email' => 'taken@markaz.test']))
        ->assertJsonValidationErrors('email');

    // Saving with its own email is fine.
    $this->actingAs($admin)->putJson("/api/users/{$staff->id}", staffPayload(['email' => 'mine@markaz.test']))
        ->assertOk();
});

it('stops the admin changing their own role', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)
        ->putJson("/api/users/{$admin->id}", staffPayload(['email' => $admin->email, 'role' => 'teacher']))
        ->assertJsonValidationErrors('role');

    expect($admin->fresh()->role->value)->toBe('admin');
});

// --- Deactivating --------------------------------------------------------

it('deactivates a staff member and signs them out everywhere', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create();
    DB::table('sessions')->insert([
        'id' => 'session-of-staff',
        'user_id' => $staff->id,
        'ip_address' => '127.0.0.1',
        'user_agent' => 'test',
        'payload' => '',
        'last_activity' => now()->timestamp,
    ]);

    $this->actingAs($admin)->patchJson("/api/users/{$staff->id}/status", ['is_active' => false])
        ->assertOk()
        ->assertJsonPath('data.is_active', false);

    expect($staff->fresh()->is_active)->toBeFalse()
        ->and(DB::table('sessions')->where('user_id', $staff->id)->exists())->toBeFalse();
});

it('blocks login for a deactivated staff member, and allows it again once reactivated', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create([
        'email' => 'teacher@markaz.test',
        'password' => 'teacher-password-1',
    ]);

    $this->actingAs($admin)->patchJson("/api/users/{$staff->id}/status", ['is_active' => false])->assertOk();
    auth()->forgetGuards();
    loginAs('teacher@markaz.test', 'teacher-password-1')->assertJsonValidationErrors('email');

    $this->actingAs($admin)->patchJson("/api/users/{$staff->id}/status", ['is_active' => true])->assertOk();
    auth()->forgetGuards();
    loginAs('teacher@markaz.test', 'teacher-password-1')
        ->assertOk()
        ->assertJsonPath('data.email', 'teacher@markaz.test');
});

it('stops the admin deactivating their own account', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->patchJson("/api/users/{$admin->id}/status", ['is_active' => false])
        ->assertForbidden();

    expect($admin->fresh()->is_active)->toBeTrue();
});

// --- Password reset ------------------------------------------------------

it('lets the admin send a password reset link', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create();

    $this->actingAs($admin)->postJson("/api/users/{$staff->id}/password-reset")->assertOk();

    Notification::assertSentTo($staff, QueuedResetPassword::class);
});

it('gives the same forgot-password answer for unknown emails', function () {
    User::factory()->teacher()->create(['email' => 'teacher@markaz.test']);

    $known = $this->postJson('/api/forgot-password', ['email' => 'teacher@markaz.test'])->assertOk()->json('message');
    $unknown = $this->postJson('/api/forgot-password', ['email' => 'nobody@markaz.test'])->assertOk()->json('message');

    expect($known)->toBe($unknown);
});

it('lets staff choose a new password from the emailed link', function () {
    $staff = User::factory()->teacher()->create(['email' => 'teacher@markaz.test']);

    $this->postJson('/api/forgot-password', ['email' => 'teacher@markaz.test'])->assertOk();

    $token = null;
    Notification::assertSentTo($staff, QueuedResetPassword::class, function (QueuedResetPassword $notification) use (&$token) {
        $token = $notification->token;

        return true;
    });

    $reset = fn (string $password, string $confirmation) => $this->postJson('/api/reset-password', [
        'token' => $token,
        'email' => 'teacher@markaz.test',
        'password' => $password,
        'password_confirmation' => $confirmation,
    ]);

    $reset('short', 'short')->assertJsonValidationErrors('password');
    $reset('a-long-new-password', 'does-not-match')->assertJsonValidationErrors('password');
    $reset('a-long-new-password', 'a-long-new-password')->assertOk();

    loginAs('teacher@markaz.test', 'a-long-new-password')->assertOk();
});

it('rejects a reset with a wrong token', function () {
    User::factory()->teacher()->create(['email' => 'teacher@markaz.test']);

    $this->postJson('/api/reset-password', [
        'token' => 'not-a-real-token',
        'email' => 'teacher@markaz.test',
        'password' => 'a-long-new-password',
        'password_confirmation' => 'a-long-new-password',
    ])->assertJsonValidationErrors('email');
});


// --- Profile: qualifications, work history, languages ---------------------

it('saves and returns qualifications, work history and languages', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->postJson('/api/users', staffPayload([
        'work_history' => [
            ['organisation' => 'Care Clinic', 'role' => 'Counsellor', 'from_year' => 2017, 'to_year' => 2020],
            ['organisation' => 'Markaz', 'role' => 'Psychologist', 'from_year' => 2021, 'to_year' => null],
        ],
    ]))
        ->assertCreated()
        ->assertJsonPath('data.qualifications.0.degree', 'MSc Clinical Psychology')
        ->assertJsonPath('data.work_history.1.to_year', null)
        ->assertJsonPath('data.languages', ['Malayalam', 'English'])
        ->assertJsonPath('data.photo_url', null);

    $staff = User::where('email', 'fathima@markaz.test')->firstOrFail();
    expect($staff->languages)->toBe(['Malayalam', 'English'])
        ->and($staff->work_history)->toHaveCount(2);
});

it('requires qualifications and languages for psychologists and teachers only', function (string $role) {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)
        ->postJson('/api/users', staffPayload(['role' => $role, 'qualifications' => [], 'languages' => []]))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['qualifications', 'languages']);
})->with(['psychologist', 'teacher']);

it('does not require a profile for another admin', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)
        ->postJson('/api/users', staffPayload(['role' => 'admin', 'qualifications' => [], 'languages' => []]))
        ->assertCreated();
});

it('validates profile entries', function (array $payload, string $field) {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->postJson('/api/users', staffPayload($payload))
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);
})->with([
    'degree missing' => [['qualifications' => [['degree' => '', 'institution' => 'X', 'year' => 2016]]], 'qualifications.0.degree'],
    'qualification year in the future' => [['qualifications' => [['degree' => 'BEd', 'institution' => 'X', 'year' => 2999]]], 'qualifications.0.year'],
    'job ends before it starts' => [['work_history' => [['organisation' => 'X', 'role' => 'Y', 'from_year' => 2020, 'to_year' => 2018]]], 'work_history.0.to_year'],
    'job without organisation' => [['work_history' => [['organisation' => '', 'role' => 'Y', 'from_year' => 2020]]], 'work_history.0.organisation'],
    'same language twice' => [['languages' => ['Malayalam', 'malayalam']], 'languages.1'],
]);

it('updates the profile of an existing staff account', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create();

    $this->actingAs($admin)
        ->putJson("/api/users/{$staff->id}", staffPayload(['email' => $staff->email, 'role' => 'teacher', 'languages' => ['Hindi']]))
        ->assertOk()
        ->assertJsonPath('data.languages', ['Hindi']);
});

// --- Profile photo --------------------------------------------------------

it('lets the admin upload, replace and remove a photo', function () {
    Storage::fake('local');
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create();

    $first = $this->actingAs($admin)
        ->post("/api/users/{$staff->id}/photo", ['photo' => UploadedFile::fake()->image('a.jpg')], ['Accept' => 'application/json'])
        ->assertOk();
    expect($first->json('data.photo_url'))->toContain("/api/users/{$staff->id}/photo");

    $oldPath = $staff->fresh()->photo_path;
    Storage::assertExists($oldPath);

    $this->actingAs($admin)
        ->post("/api/users/{$staff->id}/photo", ['photo' => UploadedFile::fake()->image('b.png')], ['Accept' => 'application/json'])
        ->assertOk();
    Storage::assertMissing($oldPath);
    Storage::assertExists($staff->fresh()->photo_path);

    $this->actingAs($admin)->deleteJson("/api/users/{$staff->id}/photo")
        ->assertOk()
        ->assertJsonPath('data.photo_url', null);
    expect($staff->fresh()->photo_path)->toBeNull();
});

it('rejects photos that are not images or are too large', function (UploadedFile $file) {
    Storage::fake('local');
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create();

    $this->actingAs($admin)
        ->post("/api/users/{$staff->id}/photo", ['photo' => $file], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('photo');
})->with([
    'a pdf' => fn () => UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf'),
    'over 2 MB' => fn () => UploadedFile::fake()->image('big.jpg')->size(3000),
]);

it('shows a photo only to the admin and to its owner', function () {
    Storage::fake('local');
    $admin = User::factory()->admin()->create();
    $owner = User::factory()->teacher()->create();
    $other = User::factory()->psychologist()->create();

    $this->actingAs($admin)
        ->post("/api/users/{$owner->id}/photo", ['photo' => UploadedFile::fake()->image('a.jpg')], ['Accept' => 'application/json'])
        ->assertOk();

    $this->actingAs($admin)->get("/api/users/{$owner->id}/photo")->assertOk();
    $this->actingAs($owner)->get("/api/users/{$owner->id}/photo")->assertOk();
    $this->actingAs($other)->get("/api/users/{$owner->id}/photo")->assertNotFound();
});

it('does not let non-admins change a photo', function () {
    Storage::fake('local');
    $teacher = User::factory()->teacher()->create();

    $this->actingAs($teacher)
        ->post("/api/users/{$teacher->id}/photo", ['photo' => UploadedFile::fake()->image('a.jpg')], ['Accept' => 'application/json'])
        ->assertNotFound();
    $this->actingAs($teacher)->deleteJson("/api/users/{$teacher->id}/photo")->assertNotFound();
});

// --- Designation and RCI CRR number ---------------------------------------

it('saves the designation and the RCI CRR number of a psychologist', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->postJson('/api/users', staffPayload(['rci_crr_no' => 'A12345']))
        ->assertCreated()
        ->assertJsonPath('data.designation', 'Counseling Psychologist')
        ->assertJsonPath('data.rci_crr_no', 'A12345');
});

it('keeps the RCI CRR number optional for a psychologist', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->postJson('/api/users', staffPayload())
        ->assertCreated()
        ->assertJsonPath('data.rci_crr_no', null);
});

it('does not accept an RCI CRR number for a teacher', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->postJson('/api/users', staffPayload(['role' => 'teacher', 'rci_crr_no' => 'A12345']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('rci_crr_no');
});

it('requires a designation for psychologists and teachers only', function (string $role) {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->postJson('/api/users', staffPayload(['role' => $role, 'designation' => '']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('designation');
})->with(['psychologist', 'teacher']);

it('does not require a designation for an admin', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)
        ->postJson('/api/users', staffPayload(['role' => 'admin', 'designation' => null, 'qualifications' => [], 'languages' => []]))
        ->assertCreated();
});

// --- Saving only what changed ---------------------------------------------

it('saves only the fields that were sent when editing', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create([
        'name' => 'Aby',
        'phone' => '9876543210',
        'designation' => 'Remedial Teacher',
        'qualifications' => [['degree' => 'B.Ed', 'institution' => 'Calicut University', 'year' => 2015]],
        'languages' => ['Malayalam'],
    ]);

    $this->actingAs($admin)
        ->patchJson("/api/users/{$staff->id}", ['phone' => '9123456780'])
        ->assertOk()
        ->assertJsonPath('data.phone', '9123456780')
        ->assertJsonPath('data.name', 'Aby')
        ->assertJsonPath('data.designation', 'Remedial Teacher');

    $fresh = $staff->fresh();
    expect($fresh->phone)->toBe('9123456780')
        ->and($fresh->languages)->toBe(['Malayalam'])
        ->and($fresh->qualifications)->toHaveCount(1)
        ->and($fresh->role->value)->toBe('teacher');
});

it('can clear a single field without touching the rest', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create([
        'phone' => '9876543210',
        'designation' => 'Remedial Teacher',
        'qualifications' => [['degree' => 'B.Ed', 'institution' => 'Calicut University', 'year' => 2015]],
        'languages' => ['Malayalam'],
    ]);

    $this->actingAs($admin)->patchJson("/api/users/{$staff->id}", ['phone' => null])->assertOk();

    expect($staff->fresh()->phone)->toBeNull()
        ->and($staff->fresh()->designation)->toBe('Remedial Teacher');
});

it('still validates a field that is sent on its own', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create([
        'designation' => 'Remedial Teacher',
        'qualifications' => [['degree' => 'B.Ed', 'institution' => 'Calicut University', 'year' => 2015]],
        'languages' => ['Malayalam'],
    ]);

    $this->actingAs($admin)->patchJson("/api/users/{$staff->id}", ['phone' => '123'])
        ->assertJsonValidationErrors('phone');
    $this->actingAs($admin)->patchJson("/api/users/{$staff->id}", ['languages' => []])
        ->assertJsonValidationErrors('languages');
});

// --- Headcounts -------------------------------------------------------------

it('counts staff by status and role for the admin', function () {
    $admin = User::factory()->admin()->create();
    User::factory()->psychologist()->count(2)->create();
    User::factory()->teacher()->count(3)->create();
    User::factory()->teacher()->inactive()->create();

    $this->actingAs($admin)->getJson('/api/users/counts')
        ->assertOk()
        ->assertExactJson(['data' => [
            'total' => 7,
            'active' => 6,
            'inactive' => 1,
            'roles' => ['admin' => 1, 'psychologist' => 2, 'teacher' => 4],
        ]]);
});

it('keeps the headcounts from non-admins', function (string $role) {
    $user = User::factory()->create(['role' => $role]);

    $this->actingAs($user)->getJson('/api/users/counts')->assertForbidden();
})->with(['psychologist', 'teacher']);

// --- Gender ----------------------------------------------------------------

it('saves and returns the gender of a new psychologist or teacher', function (string $role) {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->postJson('/api/users', staffPayload(['role' => $role, 'gender' => 'male']))
        ->assertCreated()
        ->assertJsonPath('data.gender', 'male');

    expect(User::where('email', 'fathima@markaz.test')->first()->gender)->toBe(\App\Enums\Gender::Male);
})->with(['psychologist', 'teacher']);

it('requires a gender for psychologists and teachers only', function (string $role, bool $required) {
    $admin = User::factory()->admin()->create();
    $payload = staffPayload(['role' => $role]);
    unset($payload['gender']);

    $response = $this->actingAs($admin)->postJson('/api/users', $payload);

    $required ? $response->assertJsonValidationErrors('gender') : $response->assertCreated();
})->with([
    'psychologist' => ['psychologist', true],
    'teacher' => ['teacher', true],
    'admin' => ['admin', false],
]);

it('rejects a gender it does not know', function () {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->postJson('/api/users', staffPayload(['gender' => 'robot']))
        ->assertJsonValidationErrors('gender');
});

it('still edits an older account that has no gender yet, and sets it when sent', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->psychologist()->create([
        'designation' => 'Counseling Psychologist',
        'qualifications' => [['degree' => 'MSc', 'institution' => 'Calicut', 'year' => 2016]],
        'languages' => ['Malayalam'],
    ]);
    expect($staff->gender)->toBeNull();

    $this->actingAs($admin)->patchJson("/api/users/{$staff->id}", ['phone' => '9123456780'])->assertOk();
    $this->patchJson("/api/users/{$staff->id}", ['gender' => null])->assertJsonValidationErrors('gender');
    $this->patchJson("/api/users/{$staff->id}", ['gender' => 'female'])
        ->assertOk()
        ->assertJsonPath('data.gender', 'female');
});

it('logs a gender change with the old and new value', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create(['gender' => 'male', 'designation' => 'Remedial Teacher',
        'qualifications' => [['degree' => 'B.Ed', 'institution' => 'Calicut', 'year' => 2015]], 'languages' => ['English']]);

    $this->actingAs($admin)->patchJson("/api/users/{$staff->id}", ['gender' => 'female'])->assertOk();

    $this->getJson('/api/activity?kind=staff')->assertJsonPath('data.0.details', ['Gender: Male → Female']);
});

// --- Delete & Restore ------------------------------------------------------

it('lets the admin soft-delete a staff account, see it in deleted records, and restore it', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create(['name' => 'Ustad Tariq', 'email' => 'tariq@markaz.test']);

    $this->actingAs($admin)->deleteJson("/api/users/{$staff->id}")
        ->assertOk()
        ->assertJsonPath('message', 'Staff account deleted.');

    expect(User::find($staff->id))->toBeNull();
    expect(User::withTrashed()->find($staff->id)?->is_active)->toBeFalse();

    $this->actingAs($admin)->getJson('/api/deleted?type=staff-accounts')
        ->assertOk()
        ->assertJsonPath('data.0.id', $staff->id)
        ->assertJsonPath('data.0.name', 'Ustad Tariq')
        ->assertJsonPath('data.0.number', 'tariq@markaz.test');

    $this->actingAs($admin)->postJson("/api/deleted/staff-accounts/{$staff->id}/restore")
        ->assertOk()
        ->assertJsonPath('message', 'Restored.');

    expect(User::find($staff->id))->not->toBeNull();
});

it('resolves staff accounts by clean name slug without numeric id prefix', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create(['name' => 'Mohammed Ashraf']);

    expect($staff->slug)->toBe('mohammed-ashraf');

    $this->actingAs($admin)->getJson('/api/users/mohammed-ashraf')
        ->assertOk()
        ->assertJsonPath('data.id', $staff->id)
        ->assertJsonPath('data.slug', 'mohammed-ashraf');
});

it('stops the admin deleting their own account and hides delete from non-admins', function () {
    $admin = User::factory()->admin()->create();
    $teacher = User::factory()->teacher()->create();

    $this->actingAs($admin)->deleteJson("/api/users/{$admin->id}")->assertForbidden();
    $this->actingAs($teacher)->deleteJson("/api/users/{$admin->id}")->assertNotFound();
});

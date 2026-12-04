<?php

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;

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
        'role' => 'psychologist',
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

    Notification::assertSentTo($staff, ResetPassword::class, function (ResetPassword $notification) use ($staff) {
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

    Notification::assertSentTo($staff, ResetPassword::class);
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
    Notification::assertSentTo($staff, ResetPassword::class, function (ResetPassword $notification) use (&$token) {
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

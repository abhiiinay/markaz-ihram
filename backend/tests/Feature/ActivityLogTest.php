<?php

use App\Models\Activity;
use App\Models\CounselingClient;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

beforeEach(function () {
    Notification::fake();
    // Login needs a cookie session, which Sanctum gives first-party requests only.
    config(['sanctum.stateful' => ['localhost:5173']]);
});

function spaLogin(string $email, string $password)
{
    return test()->withHeader('Origin', 'http://localhost:5173')
        ->postJson('/api/login', ['email' => $email, 'password' => $password]);
}

function lastActivity(): Activity
{
    return Activity::query()->latest('id')->firstOrFail();
}

it('logs a login with the user and their IP', function () {
    $user = User::factory()->psychologist()->create(['email' => 'fathima@markaz.test', 'password' => 'fathima-password-1']);

    spaLogin('fathima@markaz.test', 'fathima-password-1')->assertOk();

    $line = Activity::query()->where('event', 'login')->sole();
    expect($line->log_name)->toBe('auth')
        ->and($line->causer->is($user))->toBeTrue()
        ->and($line->subject->is($user))->toBeTrue()
        ->and($line->getProperty('ip'))->toBe('127.0.0.1');
});

it('does not log the login time as a change to the staff account', function () {
    User::factory()->create(['email' => 'anwar@markaz.test', 'password' => 'anwar-password-1']);
    $before = Activity::count();

    spaLogin('anwar@markaz.test', 'anwar-password-1')->assertOk();

    expect(Activity::count())->toBe($before + 1)
        ->and(lastActivity()->event)->toBe('login');
});

it('logs failed logins with the reason, but never the password', function (string $email, string $reason) {
    User::factory()->create(['email' => 'anwar@markaz.test', 'password' => 'anwar-password-1']);
    User::factory()->inactive()->create(['email' => 'left@markaz.test', 'password' => 'left-password-1']);
    $password = $email === 'left@markaz.test' ? 'left-password-1' : 'not-the-password';

    spaLogin($email, $password)->assertUnprocessable();

    $line = Activity::query()->where('event', 'login_failed')->sole();
    expect($line->causer)->toBeNull()
        ->and($line->getProperty('email'))->toBe($email)
        ->and($line->getProperty('reason'))->toBe($reason)
        ->and(json_encode($line->getAttributes()))->not->toContain($password);
})->with([
    'wrong password' => ['anwar@markaz.test', 'wrong_password'],
    'deactivated account' => ['left@markaz.test', 'deactivated'],
    'unknown email' => ['nobody@markaz.test', 'unknown_email'],
]);

it('logs logouts, and says when the app logged someone out for being idle', function () {
    User::factory()->create(['email' => 'anwar@markaz.test', 'password' => 'anwar-password-1']);

    spaLogin('anwar@markaz.test', 'anwar-password-1')->assertOk();
    $this->withHeader('Origin', 'http://localhost:5173')->postJson('/api/logout', ['reason' => 'idle'])->assertNoContent();

    $line = Activity::query()->where('event', 'logout')->sole();
    expect($line->getProperty('reason'))->toBe('idle');
});

it('logs staff changes with who made them, showing values only for plain fields', function () {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin);

    $staff = User::factory()->psychologist()->create(['name' => 'Fathima Rahman', 'phone' => '9876543210']);
    $created = lastActivity();
    expect($created->log_name)->toBe('staff')
        ->and($created->event)->toBe('created')
        ->and($created->causer->is($admin))->toBeTrue();

    $staff->update(['phone' => '9123456780', 'languages' => ['Malayalam']]);

    $updated = lastActivity();
    expect($updated->event)->toBe('updated')
        ->and($updated->attribute_changes['old'])->toBe(['phone' => '9876543210'])
        ->and($updated->attribute_changes['attributes'])->toBe(['phone' => '9123456780'])
        ->and($updated->getProperty('changed'))->toBe(['phone', 'languages']);
});

it('logs a deactivation by the admin', function () {
    $admin = User::factory()->admin()->create();
    $staff = User::factory()->teacher()->create(['name' => 'Anwar']);

    $this->actingAs($admin)->patchJson("/api/users/{$staff->id}/status", ['is_active' => false])->assertOk();

    $response = $this->getJson('/api/activity?kind=staff')->assertOk();
    expect($response->json('data.0.summary'))->toBe('Deactivated Anwar')
        ->and($response->json('data.0.who.name'))->toBe($admin->name);
});

it('logs a changed password without the password', function () {
    $user = User::factory()->create(['password' => 'old-password-1']);

    $this->actingAs($user)->putJson('/api/me/password', [
        'current_password' => 'old-password-1',
        'password' => 'brand-new-password',
        'password_confirmation' => 'brand-new-password',
    ])->assertOk();

    $line = lastActivity();
    expect($line->log_name)->toBe('auth')
        ->and($line->event)->toBe('password_changed')
        ->and(Activity::where('log_name', 'staff')->where('event', 'updated')->exists())->toBeFalse()
        ->and(json_encode(Activity::all()->map->getAttributes()))->not->toContain('brand-new-password')
        ->and(json_encode(Activity::all()->map->getAttributes()))->not->toContain($user->fresh()->password);
});

it('logs counseling clients being enrolled, edited and opened, without the clinical answers', function () {
    $psychologist = User::factory()->psychologist()->create(['name' => 'Fathima']);
    $this->actingAs($psychologist);

    $client = CounselingClient::factory()->create(['psychologist_id' => $psychologist->id]);
    expect(lastActivity()->event)->toBe('created')
        ->and(lastActivity()->getProperty('psychologist'))->toBe('Fathima');

    $client->update(['client_report' => 'Cannot sleep since the exams.', 'phone' => '9000000001']);
    $updated = lastActivity();
    expect($updated->getProperty('changed'))->toBe(['phone', 'client_report'])
        ->and($updated->attribute_changes['attributes'] ?? [])->toBe([])
        ->and(json_encode($updated->getAttributes()))->not->toContain('Cannot sleep')
        ->and(json_encode($updated->getAttributes()))->not->toContain('9000000001');

    // Opening the file twice in a row is one line.
    $this->getJson("/api/counseling/clients/{$client->id}")->assertOk();
    $this->getJson("/api/counseling/clients/{$client->id}")->assertOk();
    expect(Activity::where('event', 'viewed')->count())->toBe(1);
});

it('says who a client was reassigned from and to', function () {
    $admin = User::factory()->admin()->create();
    $from = User::factory()->psychologist()->create(['name' => 'Fathima']);
    $to = User::factory()->psychologist()->create(['name' => 'Shabna']);
    $client = CounselingClient::factory()->create(['psychologist_id' => $from->id]);

    $this->actingAs($admin);
    $client->update(['psychologist_id' => $to->id]);

    $this->getJson('/api/activity?kind=counseling')->assertOk()
        ->assertJsonPath('data.0.summary', "Reassigned client {$client->file_no} from Fathima to Shabna")
        ->assertJsonPath('data.0.record', ['type' => 'counseling', 'id' => $client->id, 'label' => $client->file_no]);
});

it('shows the log to the admin only', function (string $role) {
    $user = User::factory()->create(['role' => $role]);

    $this->actingAs($user)->getJson('/api/activity')->assertForbidden();
})->with(['psychologist', 'teacher']);

it('asks guests to log in for the log', function () {
    $this->getJson('/api/activity')->assertUnauthorized();
});

it('filters the log by kind, person and date', function () {
    $admin = User::factory()->admin()->create();
    $anwar = User::factory()->create(['email' => 'anwar@markaz.test', 'password' => 'anwar-password-1']);
    spaLogin('anwar@markaz.test', 'wrong-password-1')->assertUnprocessable();
    auth()->guard('web')->logout();

    $this->actingAs($admin);

    $failed = $this->getJson('/api/activity?kind=failed_logins')->assertOk();
    expect($failed->json('data'))->toHaveCount(1)
        ->and($failed->json('data.0.summary'))->toBe('Failed login as anwar@markaz.test (wrong password)')
        ->and($failed->json('data.0.who'))->toBeNull();

    // Filtering by Anwar finds the failed login on his account too.
    $this->getJson("/api/activity?user={$anwar->id}")->assertOk()->assertJsonPath('data.0.event', 'login_failed');

    $this->getJson('/api/activity?from=2020-01-01&to=2020-01-31')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson('/api/activity?from=2026-02-01&to=2026-01-01')->assertUnprocessable();

    expect($this->getJson('/api/activity')->json('people'))->toContain(['id' => $anwar->id, 'name' => $anwar->name]);
});

it('keeps the log from being edited or deleted', function () {
    User::factory()->create();
    $line = lastActivity();

    expect(fn () => $line->update(['description' => 'changed']))->toThrow(LogicException::class)
        ->and(fn () => $line->delete())->toThrow(LogicException::class);
});

it('links a line to its record, except a person\'s own login lines', function () {
    $admin = User::factory()->admin()->create(['email' => 'admin@markaz.test', 'password' => 'admin-password-1']);
    spaLogin('admin@markaz.test', 'admin-password-1')->assertOk();
    $staff = User::factory()->teacher()->create(['name' => 'Anwar']);

    $lines = $this->actingAs($admin)->getJson('/api/activity')->assertOk()->json('data');

    expect($lines[0]['summary'])->toBe('Added the staff account Anwar (Remedial teacher)')
        ->and($lines[0]['record'])->toBe(['type' => 'staff', 'id' => $staff->id, 'label' => 'Anwar'])
        ->and($lines[1]['summary'])->toBe('Logged in')
        ->and($lines[1]['record'])->toBeNull();
});

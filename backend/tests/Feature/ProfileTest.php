<?php

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);

function passwordChange(array $overrides = []): array
{
    return array_merge([
        'current_password' => 'old-password-1',
        'password' => 'brand-new-password',
        'password_confirmation' => 'brand-new-password',
    ], $overrides);
}

it('lets any logged-in user change their own password', function (string $role) {
    $user = User::factory()->create(['role' => $role, 'password' => 'old-password-1']);

    $this->actingAs($user)->putJson('/api/me/password', passwordChange())
        ->assertOk()
        ->assertJsonPath('message', 'Your password has been changed. Other devices have been signed out.');

    expect(Hash::check('brand-new-password', $user->fresh()->password))->toBeTrue();
})->with(['admin', 'psychologist', 'teacher']);

it('signs the user out on their other devices', function () {
    $user = User::factory()->create(['password' => 'old-password-1']);
    foreach (['phone', 'laptop'] as $device) {
        DB::table('sessions')->insert(['id' => $device, 'user_id' => $user->id, 'payload' => '', 'last_activity' => time()]);
    }

    $this->actingAs($user)->putJson('/api/me/password', passwordChange())->assertOk();

    expect(DB::table('sessions')->where('user_id', $user->id)->count())->toBe(0);
});

it('refuses a password change that does not check out', function (array $input, string $field) {
    $user = User::factory()->create(['password' => 'old-password-1']);

    $this->actingAs($user)->putJson('/api/me/password', passwordChange($input))
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);

    expect(Hash::check('old-password-1', $user->fresh()->password))->toBeTrue();
})->with([
    'wrong current password' => [['current_password' => 'not-my-password'], 'current_password'],
    'too short' => [['password' => 'short-1', 'password_confirmation' => 'short-1'], 'password'],
    'not confirmed' => [['password_confirmation' => 'something-else'], 'password'],
    'same as now' => [['password' => 'old-password-1', 'password_confirmation' => 'old-password-1'], 'password'],
]);

it('asks guests to log in', function () {
    $this->putJson('/api/me/password', passwordChange())->assertUnauthorized();
    $this->getJson('/api/me/session')->assertUnauthorized();
});

it('tells the app how long it may sit idle', function () {
    config(['session.lifetime' => 30]);

    $this->actingAs(User::factory()->create())->getJson('/api/me/session')
        ->assertOk()
        ->assertExactJson(['timeout_minutes' => 30]);
});

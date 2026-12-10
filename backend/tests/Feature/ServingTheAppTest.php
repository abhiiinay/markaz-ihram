<?php

use App\Enums\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->index = tempnam(sys_get_temp_dir(), 'spa').'.html';
    file_put_contents($this->index, '<!doctype html><title>Markaz IHRAM</title><div id="root"></div>');
    config(['portal.spa_index' => $this->index]);
});

afterEach(fn () => @unlink($this->index));

test('every screen address opens the app', function (string $path) {
    $this->get($path)
        ->assertOk()
        ->assertSee('<div id="root"></div>', false)
        ->assertHeader('Cache-Control', 'no-cache, private');
})->with(['/', '/login', '/dashboard', '/counseling/cn-2026-0001', '/training/rm-2026-0001-english/print', '/reset-password?token=abc&email=a%40b.c']);

test('an unknown API address is a JSON 404, not the app', function () {
    $this->getJson('/api/nothing-here')->assertNotFound()->assertJsonStructure(['message']);
    $this->get('/api/nothing-here')->assertNotFound()->assertDontSee('<div id="root">', false);
});

test('a missing app file is a 404, not the app page', function () {
    $this->get('/spa/assets/missing.js')->assertNotFound()->assertDontSee('<div id="root">', false);
});

test('the server says plainly when the screens have not been built', function () {
    config(['portal.spa_index' => '/nowhere/index.html']);

    $this->get('/dashboard')->assertStatus(503)->assertSee('npm run build');
});

test('the API keeps working beside the app', function () {
    $this->getJson('/api/me')->assertUnauthorized();
});

test('a signed-out browser tab on an API address gets a plain 401, not a server error', function () {
    $this->get('/api/me')->assertUnauthorized()->assertJsonStructure(['message']);
});

test('portal:create-admin makes an active admin who can sign in', function () {
    config(['portal.frontend_url' => 'https://portal.example.org']);

    $this->artisan('portal:create-admin')
        ->expectsQuestion('Full name', 'Shameer Ahmed')
        ->expectsQuestion('Work email', 'Shameer@Example.org')
        ->expectsQuestion('Password (at least 10 characters)', 'a-long-password-1')
        ->expectsQuestion('Type the password again', 'a-long-password-1')
        ->expectsOutput('Admin account created for Shameer Ahmed. Sign in at https://portal.example.org/login')
        ->assertSuccessful();

    $admin = User::where('email', 'shameer@example.org')->firstOrFail();
    expect($admin->role)->toBe(Role::Admin)
        ->and($admin->is_active)->toBeTrue()
        ->and(Hash::check('a-long-password-1', $admin->password))->toBeTrue();

    // Signing in goes through the browser session, as the screens do.
    $this->withHeader('Origin', 'http://localhost:5173')
        ->postJson('/api/login', ['email' => 'shameer@example.org', 'password' => 'a-long-password-1'])
        ->assertSuccessful();
});

test('portal:create-admin refuses a taken email, a short password or a mistyped one', function () {
    User::factory()->create(['email' => 'taken@example.org']);

    $this->artisan('portal:create-admin', ['--name' => 'A', '--email' => 'taken@example.org'])
        ->expectsOutput('The email has already been taken.')
        ->assertFailed();

    $this->artisan('portal:create-admin', ['--name' => 'A', '--email' => 'new@example.org'])
        ->expectsQuestion('Password (at least 10 characters)', 'short')
        ->expectsQuestion('Type the password again', 'short')
        ->assertFailed();

    $this->artisan('portal:create-admin', ['--name' => 'A', '--email' => 'new@example.org'])
        ->expectsQuestion('Password (at least 10 characters)', 'a-long-password-1')
        ->expectsQuestion('Type the password again', 'a-long-password-2')
        ->assertFailed();

    expect(User::where('email', 'new@example.org')->exists())->toBeFalse();
});

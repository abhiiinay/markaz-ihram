<?php

use App\Enums\Role;
use App\Models\User;
use App\Notifications\QueuedResetPassword;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

test('password emails are sent from the queue, not while the request waits', function () {
    Queue::fake();
    $user = User::factory()->create(['email' => 'teacher@markaz.test']);

    $this->postJson('/api/forgot-password', ['email' => 'teacher@markaz.test'])->assertOk();

    Queue::assertPushed(SendQueuedNotifications::class, function (SendQueuedNotifications $job) use ($user) {
        return $job->notification instanceof QueuedResetPassword
            && $job->notifiables->first()->is($user);
    });
});

test('a new staff account gets its first-password email through the queue', function () {
    Queue::fake();
    $admin = User::factory()->create(['role' => Role::Admin]);

    $this->actingAs($admin)->postJson('/api/users/'.$admin->id.'/password-reset')->assertSuccessful();

    Queue::assertPushed(SendQueuedNotifications::class, fn (SendQueuedNotifications $job) => $job->notification instanceof QueuedResetPassword);
});

test('the password email retries when the mail server is down', function () {
    $notification = new QueuedResetPassword('token');

    expect($notification)->toBeInstanceOf(ShouldQueue::class)
        ->and($notification->tries)->toBe(3)
        ->and($notification->backoff())->toBe([60, 300]);
});

test('the password email still links to the React reset screen', function () {
    config(['portal.frontend_url' => 'https://portal.example']);
    $user = User::factory()->create(['email' => 'staff@markaz.test']);

    $mail = (new QueuedResetPassword('abc123'))->toMail($user);

    expect($mail->actionUrl)->toBe('https://portal.example/reset-password?token=abc123&email=staff%40markaz.test');
});

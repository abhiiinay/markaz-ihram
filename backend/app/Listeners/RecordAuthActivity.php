<?php

namespace App\Listeners;

use App\Models\User;
use App\Support\ActivityLog;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Auth\Events\PasswordResetLinkSent;
use Illuminate\Support\Str;

/**
 * Logins, failed logins, logouts and reset links, for the activity log.
 * Laravel finds these handlers by their type hints (event discovery).
 */
class RecordAuthActivity
{
    public function handleLogin(Login $event): void
    {
        if ($event->user instanceof User) {
            ActivityLog::record('auth', 'login', $event->user, $event->user);
        }
    }

    public function handleFailed(Failed $event): void
    {
        // Never the password: only the email that was tried, and why it failed.
        $email = Str::lower((string) ($event->credentials['email'] ?? ''));
        $account = $event->user instanceof User ? $event->user : User::where('email', $email)->first();

        $reason = match (true) {
            $account === null => 'unknown_email',
            ! $account->is_active => 'deactivated',
            default => 'wrong_password',
        };

        ActivityLog::record('auth', 'login_failed', $account,
            properties: ['email' => $email, 'reason' => $reason],
            useLoggedInUser: false,
        );
    }

    public function handleLogout(Logout $event): void
    {
        if ($event->user instanceof User) {
            ActivityLog::record('auth', 'logout', $event->user, $event->user, properties: [
                // The app logs a user out by itself after a long idle spell, and says so.
                'reason' => request()->input('reason') === 'idle' ? 'idle' : null,
            ]);
        }
    }

    public function handleResetLinkSent(PasswordResetLinkSent $event): void
    {
        if ($event->user instanceof User) {
            // Sent by the admin from the staff page, or asked for on the login page.
            ActivityLog::record('auth', 'reset_link_sent', $event->user, useLoggedInUser: true);
        }
    }
}

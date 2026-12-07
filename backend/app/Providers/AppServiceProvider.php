<?php

namespace App\Providers;

use App\Models\User;
use App\Support\Settings;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        // Login, forgot-password and reset-password: 5 attempts a minute per email and IP.
        RateLimiter::for('login', function (Request $request) {
            return Limit::perMinute(5)->by(Str::lower((string) $request->input('email')).'|'.$request->ip());
        });

        // Password reset emails link to the React app's reset screen.
        ResetPassword::createUrlUsing(function (User $user, string $token) {
            return rtrim(config('portal.frontend_url'), '/')
                .'/reset-password?token='.$token.'&email='.urlencode($user->email);
        });

        try {
            config(['session.lifetime' => Settings::get('session_timeout_minutes')]);
        } catch (\Throwable) {
            // Fresh install or running migrations before the settings table exists.
        }
    }
}

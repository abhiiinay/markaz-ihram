<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Support\ActivityLog;
use App\Support\Settings;
use Illuminate\Http\Request;

/**
 * Admin-only portal settings (session timeout, diary gap, skip Sundays).
 */
class SettingsController extends Controller
{
    public function show(Request $request)
    {
        abort_unless($request->user()->role === Role::Admin, 403);

        return response()->json(['data' => Settings::all()]);
    }

    public function update(Request $request)
    {
        $user = $request->user();
        abort_unless($user->role === Role::Admin, 403);

        $data = $request->validate([
            'session_timeout_minutes' => ['required', 'integer', 'min:5', 'max:240'],
            'diary_gap_days' => ['required', 'integer', 'min:1', 'max:14'],
            'skip_sundays' => ['required', 'boolean'],
        ]);

        $before = Settings::all();
        $after = [
            'session_timeout_minutes' => (int) $data['session_timeout_minutes'],
            'diary_gap_days' => (int) $data['diary_gap_days'],
            'skip_sundays' => (bool) $data['skip_sundays'],
        ];

        Settings::setMany($after);
        config(['session.lifetime' => $after['session_timeout_minutes']]);

        if ($before['session_timeout_minutes'] !== $after['session_timeout_minutes']) {
            ActivityLog::record('settings', 'updated', causer: $user, properties: [
                'summary' => "Changed session timeout from {$before['session_timeout_minutes']} to {$after['session_timeout_minutes']} minutes",
            ]);
        }

        if ($before['diary_gap_days'] !== $after['diary_gap_days']) {
            ActivityLog::record('settings', 'updated', causer: $user, properties: [
                'summary' => "Changed diary gap from {$before['diary_gap_days']} to {$after['diary_gap_days']} working days",
            ]);
        }

        if ($before['skip_sundays'] !== $after['skip_sundays']) {
            ActivityLog::record('settings', 'updated', causer: $user, properties: [
                'summary' => $after['skip_sundays'] ? 'Turned skip Sundays on' : 'Turned skip Sundays off',
            ]);
        }

        return response()->json(['data' => Settings::all()]);
    }
}


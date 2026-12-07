<?php

namespace App\Http\Controllers;

use App\Support\Settings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** The logged-in user's own account: password and session settings. */
class ProfileController extends Controller
{
    public function updatePassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:10', 'confirmed', 'different:current_password'],
        ], [
            'password.different' => 'The new password must be different from your current one.',
        ]);

        $user = $request->user();
        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => 'That is not your current password.',
            ]);
        }

        // The activity log records "changed password" (never the password itself).
        $user->forceFill([
            'password' => $data['password'],
            'remember_token' => Str::random(60),
        ])->save();

        // Signed out everywhere else; this device stays signed in.
        DB::table('sessions')
            ->where('user_id', $user->id)
            ->when($request->hasSession(), fn ($q) => $q->where('id', '!=', $request->session()->getId()))
            ->delete();

        return response()->json(['message' => 'Your password has been changed. Other devices have been signed out.']);
    }

    /** How long the app may sit idle before it logs the user out. */
    public function session(): JsonResponse
    {
        try {
            $minutes = (int) Settings::get('session_timeout_minutes');
        } catch (\Throwable) {
            $minutes = (int) config('session.lifetime');
        }

        return response()->json(['timeout_minutes' => $minutes]);
    }
}

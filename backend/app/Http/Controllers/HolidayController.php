<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\Holiday;
use App\Support\ActivityLog;
use App\Support\WorkingDays;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Admin-only holiday calendar used when counting working days.
 */
class HolidayController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->role === Role::Admin, 403);

        $data = $request->validate([
            'year' => ['nullable', 'integer', 'min:2020', 'max:2100'],
        ]);

        $year = (int) ($data['year'] ?? today()->year);

        $holidays = Holiday::query()
            ->whereYear('date', $year)
            ->orderBy('date')
            ->get()
            ->map(fn (Holiday $h) => [
                'id' => $h->id,
                'date' => $h->date->toDateString(),
                'name' => $h->name,
            ])
            ->values();

        return response()->json(['data' => $holidays]);
    }

    public function store(Request $request)
    {
        $user = $request->user();
        abort_unless($user->role === Role::Admin, 403);

        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', Rule::unique('holidays', 'date')],
            'name' => ['required', 'string', 'max:120'],
        ]);

        $holiday = Holiday::create([
            'date' => $data['date'],
            'name' => trim($data['name']),
        ]);
        WorkingDays::clearCache();

        ActivityLog::record('settings', 'holiday_added', causer: $user, properties: [
            'summary' => 'Added holiday '.$holiday->date->format('j M Y').', '.$holiday->name,
        ]);

        return response()->json([
            'data' => [
                'id' => $holiday->id,
                'date' => $holiday->date->toDateString(),
                'name' => $holiday->name,
            ],
        ], 201);
    }

    public function destroy(Request $request, Holiday $holiday)
    {
        $user = $request->user();
        abort_unless($user->role === Role::Admin, 403);

        $label = $holiday->date->format('j M Y').', '.$holiday->name;
        $holiday->delete();
        WorkingDays::clearCache();

        ActivityLog::record('settings', 'holiday_removed', causer: $user, properties: [
            'summary' => 'Removed holiday '.$label,
        ]);

        return response()->noContent();
    }
}


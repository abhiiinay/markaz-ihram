<?php

namespace App\Http\Resources;

use App\Enums\Role;
use App\Support\Settings;
use App\Support\WorkingDays;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/**
 * One in-progress training record row on the admin or teacher dashboard.
 * Never includes narrative or clinical text.
 *
 * @mixin \App\Models\TrainingRecord
 */
class DashboardTrainingItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $lastEntryOn = $this->last_entry_on ? Carbon::parse($this->last_entry_on)->toDateString() : null;
        $referenceDate = $lastEntryOn ? Carbon::parse($lastEntryOn) : $this->started_on->copy()->startOfDay();
        $daysSinceEntry = WorkingDays::between($referenceDate, today());
        $gapDays = (int) Settings::get('diary_gap_days');

        return [
            'id' => $this->id,
            'subject' => $this->subject,
            'started_on' => $this->started_on->toDateString(),
            'days_count' => (int) ($this->days_count ?? 0),
            'last_entry_on' => $lastEntryOn,
            'days_since_entry' => $daysSinceEntry,
            'needs_attention' => $daysSinceEntry >= $gapDays,
            'student' => [
                'id' => $this->student->id,
                'reg_no' => $this->student->reg_no,
                'name' => $this->student->name,
            ],
            'teacher' => $this->when(
                $request->user()?->role === Role::Admin,
                fn () => $this->teacher ? ['id' => $this->teacher->id, 'name' => $this->teacher->name] : null,
            ),
        ];
    }
}


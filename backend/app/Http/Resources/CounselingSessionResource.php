<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** One session: its day, date, notes, what comes next, who wrote it, and whether the user may change it. @mixin \App\Models\CounselingSession */
class CounselingSessionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'day_no' => $this->day_no,
            'held_on' => $this->held_on?->toDateString(),
            'notes' => $this->notes,
            'next_followup_on' => $this->next_followup_on?->toDateString(),
            'closes_case' => $this->closes_case,
            'written_by' => $this->author ? ['id' => $this->author->id, 'name' => $this->author->name] : null,
            'can_edit' => (bool) $request->user()?->can('update', $this->resource),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

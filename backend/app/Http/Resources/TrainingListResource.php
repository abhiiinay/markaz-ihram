<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** One row of the training list. Leaves out the private notes. @mixin \App\Models\TrainingRecord */
class TrainingListResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'subject' => $this->subject,
            'status' => $this->status,
            'started_on' => $this->started_on?->toDateString(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'days_count' => (int) $this->days_count,
            'last_entry_on' => $this->last_entry_on ? substr((string) $this->last_entry_on, 0, 10) : null,
            'student' => [
                'id' => $this->student->id,
                'reg_no' => $this->student->reg_no,
                'name' => $this->student->name,
                'gender' => $this->student->gender,
                'age' => $this->student->age,
            ],
            'teacher' => $this->teacher ? ['id' => $this->teacher->id, 'name' => $this->teacher->name] : null,
        ];
    }
}

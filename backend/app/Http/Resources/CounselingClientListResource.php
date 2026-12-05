<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One row of the client table. Leaves out the encrypted case history.
 *
 * @mixin \App\Models\CounselingClient
 */
class CounselingClientListResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'file_no' => $this->file_no,
            'name' => $this->name,
            'gender' => $this->gender,
            'age' => $this->age,
            'phone' => $this->phone,
            'status' => $this->status,
            'enrolled_on' => $this->enrolled_on?->toDateString(),
            'last_activity_on' => $this->last_activity_on?->toDateString(),
            'next_followup_on' => $this->next_followup_on?->toDateString(),
            'sessions_count' => $this->sessions_count,
            'psychologist' => $this->whenLoaded('psychologist', fn () => [
                'id' => $this->psychologist->id,
                'name' => $this->psychologist->name,
            ]),
        ];
    }
}

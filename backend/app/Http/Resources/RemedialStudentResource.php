<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A student's details, as the forms need them. @mixin \App\Models\RemedialStudent */
class RemedialStudentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'reg_no' => $this->reg_no,
            'name' => $this->name,
            'gender' => $this->gender,
            'age' => $this->age,
            'dob' => $this->dob?->toDateString(),
            'education' => $this->education,
            'place' => $this->place,
            'guardian_name' => $this->guardian_name,
            'informant_name' => $this->informant_name,
            'address' => $this->address,
            'phone' => $this->phone,
            'whatsapp_no' => $this->whatsapp_no,
            'email' => $this->email,
            'consent_name' => $this->consent_name,
            'consent_at' => $this->consent_at?->toIso8601String(),
            'teacher' => $this->whenLoaded('teacher', fn () => ['id' => $this->teacher->id, 'name' => $this->teacher->name]),
        ];
    }
}

<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\User
 */
class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'address' => $this->address,
            'gender' => $this->gender,
            'dob' => $this->dob?->format('Y-m-d'),
            'role' => $this->role,
            'designation' => $this->designation,
            'rci_crr_no' => $this->rci_crr_no,
            'photo_url' => $this->photo_path
                ? "/api/users/{$this->id}/photo".'?v='.$this->updated_at?->timestamp
                : null,
            'qualifications' => $this->qualifications ?? [],
            'work_history' => $this->work_history ?? [],
            'languages' => $this->languages ?? [],
            'is_active' => $this->is_active,
            'last_login_at' => $this->last_login_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}

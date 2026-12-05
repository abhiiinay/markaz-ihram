<?php

namespace App\Http\Resources;

use App\Models\CounselingClient;
use App\Support\FamilyTree;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A client's full file: the paper form's answers in its order.
 *
 * @mixin \App\Models\CounselingClient
 */
class CounselingClientResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $caseHistory = [];
        foreach (CounselingClient::NARRATIVE_FIELDS as $field) {
            $caseHistory[$field] = $this->{$field};
        }

        return [
            'id' => $this->id,
            'file_no' => $this->file_no,
            'status' => $this->status,
            'enrolled_on' => $this->enrolled_on?->toDateString(),
            'psychologist' => $this->whenLoaded('psychologist', fn () => [
                'id' => $this->psychologist->id,
                'name' => $this->psychologist->name,
            ]),

            'name' => $this->name,
            'gender' => $this->gender,
            'age' => $this->age,
            'informant_name' => $this->informant_name,
            'address' => $this->address,
            'phone' => $this->phone,
            'marital_status' => $this->marital_status,
            'religion' => $this->religion,
            'education' => $this->education,
            'occupation' => $this->occupation,
            'family_income' => $this->family_income,
            'family_size' => $this->family_size,
            'adults' => $this->adults,
            'children' => $this->children,

            'family_tree' => FamilyTree::forResponse($this->family_tree),
            ...$caseHistory,
            'referred_to' => $this->referred_to,

            'consent_by' => $this->consent_by,
            'consent_name' => $this->consent_name,
            'consent_at' => $this->consent_at?->toIso8601String(),

            'last_activity_on' => $this->last_activity_on?->toDateString(),
            'next_followup_on' => $this->next_followup_on?->toDateString(),
            'sessions_count' => $this->sessions_count,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

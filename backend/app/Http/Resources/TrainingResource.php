<?php

namespace App\Http\Resources;

use App\Enums\SignatureSlot;
use App\Models\TrainingRecord;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A training record as the paper form: details, summary, reports, diary and signatures. @mixin \App\Models\TrainingRecord */
class TrainingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $narrative = [];
        foreach (TrainingRecord::NARRATIVE_FIELDS as $field) {
            $narrative[$field] = $this->{$field};
        }

        $signatures = [];
        foreach (SignatureSlot::cases() as $slot) {
            $signature = $this->signatures->firstWhere('slot', $slot);
            $signatures[$slot->value] = $signature ? [
                'signer_name' => $signature->signer_name,
                'signed_at' => $signature->signed_at?->toIso8601String(),
                'signed_by' => $signature->signer?->name,
                // The image needs a logged-in session, like every other request.
                'image_url' => "/api/remedial/training/{$this->id}/signatures/{$slot->value}?v=".$signature->updated_at?->timestamp,
            ] : null;
        }

        return [
            'id' => $this->id,
            'subject' => $this->subject,
            'status' => $this->status,
            'started_on' => $this->started_on?->toDateString(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'discontinued_reason' => $this->discontinued_reason,
            'discontinued_at' => $this->discontinued_at?->toIso8601String(),
            'assessment_id' => $this->assessment_id,
            'student' => new RemedialStudentResource($this->student),
            'teacher' => $this->teacher ? ['id' => $this->teacher->id, 'name' => $this->teacher->name] : null,
            ...$narrative,
            'days' => $this->days->map(fn ($day) => [
                'day_no' => $day->day_no,
                'entry_date' => $day->entry_date?->toDateString(),
                'note' => $day->note,
            ])->values(),
            'signatures' => $signatures,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

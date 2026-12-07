<?php

namespace App\Http\Resources;

use App\Enums\RemedialSubject;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A whole assessment, in the paper form's order. @mixin \App\Models\RemedialAssessment */
class AssessmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $results = [];
        foreach (RemedialSubject::cases() as $subject) {
            $result = $this->results->firstWhere('subject', $subject);
            $training = $this->trainingRecords->firstWhere('subject', $subject);

            $results[$subject->value] = [
                'needs_remedial' => (bool) $result?->needs_remedial,
                'reading' => $result?->reading,
                'copy_writing' => $result?->copy_writing,
                'writing' => $result?->writing,
                'current_status' => $result?->current_status,
                'training_id' => $training?->id,
                'training_status' => $training?->status,
            ];
        }

        return [
            'id' => $this->id,
            'assessed_on' => $this->assessed_on?->toDateString(),
            'student' => new RemedialStudentResource($this->student->loadMissing('teacher:id,name')),
            'developmental_history' => $this->developmental_history,
            'impression' => $this->impression,
            'language_for_remedial' => $this->language_for_remedial,
            'results' => $results,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

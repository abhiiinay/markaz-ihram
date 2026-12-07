<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One row of the assessments list. Leaves out the private findings; says which
 * subjects need remedial and whether training has started for each.
 *
 * @mixin \App\Models\RemedialAssessment
 */
class AssessmentListResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'assessed_on' => $this->assessed_on?->toDateString(),
            'student' => [
                'id' => $this->student->id,
                'reg_no' => $this->student->reg_no,
                'name' => $this->student->name,
                'gender' => $this->student->gender,
                'age' => $this->student->age,
            ],
            'teacher' => $this->student->teacher ? ['id' => $this->student->teacher->id, 'name' => $this->student->teacher->name] : null,
            'remedial' => $this->results
                ->where('needs_remedial', true)
                ->map(fn ($result) => [
                    'subject' => $result->subject,
                    'training_id' => $this->trainingRecords->firstWhere('subject', $result->subject)?->id,
                ])
                ->values(),
        ];
    }
}

<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesAssessment;
use Illuminate\Foundation\Http\FormRequest;

class StoreAssessmentRequest extends FormRequest
{
    use ValidatesAssessment;

    // Who may call this is checked on the route (RemedialAssessmentPolicy).
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $rules = [
            ...$this->assessmentRules(),
            // An existing student being assessed again; whether they may be seen is checked in the controller.
            'student_id' => ['nullable', 'integer', 'exists:remedial_students,id'],
        ];

        // A new student's parent or guardian consents once, now.
        if (! $this->filled('student_id')) {
            $rules['consent'] = ['accepted'];
            $rules['consent_name'] = ['required', 'string', 'max:150'];
        }

        return $rules;
    }

    public function messages(): array
    {
        return [
            'consent.accepted' => 'Record the parent or guardian\'s consent before registering the student.',
        ];
    }
}

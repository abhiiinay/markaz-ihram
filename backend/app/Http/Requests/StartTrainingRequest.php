<?php

namespace App\Http\Requests;

use App\Enums\RemedialSubject;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StartTrainingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'assessment_id' => ['required', 'integer', 'exists:remedial_assessments,id'],
            'subject' => ['required', Rule::enum(RemedialSubject::class)],
            'started_on' => ['nullable', 'date', 'before_or_equal:today'], // "Date of Admission"; today when empty
        ];
    }
}

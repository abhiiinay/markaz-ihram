<?php

namespace App\Http\Requests;

use App\Models\TrainingRecord;
use Illuminate\Foundation\Http\FormRequest;

class UpdateTrainingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $rules = ['started_on' => ['required', 'date', 'before_or_equal:today']];

        foreach (TrainingRecord::NARRATIVE_FIELDS as $field) {
            $rules[$field] = ['nullable', 'string', 'max:20000'];
        }

        return $rules;
    }
}

<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesAssessment;
use Illuminate\Foundation\Http\FormRequest;

class UpdateAssessmentRequest extends FormRequest
{
    use ValidatesAssessment;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return $this->assessmentRules();
    }
}

<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesCounselingClient;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateCounselingClientRequest extends FormRequest
{
    use ValidatesCounselingClient;

    // Who may call this is checked on the route (CounselingClientPolicy).
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return $this->clientRules();
    }

    public function after(): array
    {
        return [
            fn (Validator $validator) => $this->checkFamilySize($validator),
            fn (Validator $validator) => $this->checkFamilyTree($validator),
        ];
    }
}

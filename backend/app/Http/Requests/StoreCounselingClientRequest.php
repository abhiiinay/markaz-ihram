<?php

namespace App\Http\Requests;

use App\Enums\ConsentBy;
use App\Http\Requests\Concerns\ValidatesCounselingClient;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreCounselingClientRequest extends FormRequest
{
    use ValidatesCounselingClient;

    // Who may call this is checked on the route (CounselingClientPolicy).
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            ...$this->clientRules(),
            // Consent is recorded once, at enrolment.
            'consent' => ['accepted'],
            'consent_by' => ['required', Rule::enum(ConsentBy::class)],
            'consent_name' => ['required', 'string', 'max:150'],
        ];
    }

    public function messages(): array
    {
        return [
            'consent.accepted' => 'Record the consent before enrolling the client.',
        ];
    }

    public function after(): array
    {
        return [
            fn (Validator $validator) => $this->checkFamilySize($validator),
            fn (Validator $validator) => $this->checkFamilyTree($validator),
            function (Validator $validator) {
                // A client under 18 needs a guardian's consent.
                if (is_numeric($this->input('age')) && (int) $this->input('age') < 18
                    && $this->input('consent_by') !== ConsentBy::Guardian->value) {
                    $validator->errors()->add('consent_by', 'A client under 18 needs a guardian\'s consent.');
                }
            },
        ];
    }
}

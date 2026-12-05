<?php

namespace App\Http\Requests;

use App\Enums\Role;
use App\Http\Requests\Concerns\ValidatesStaffProfile;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateStaffRequest extends FormRequest
{
    use ValidatesStaffProfile;

    // Who may call this is checked on the route (UserPolicy).
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'email' => Str::lower(trim((string) $this->input('email'))),
            'phone' => $this->filled('phone') ? trim((string) $this->input('phone')) : null,
        ]);
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($this->route('user'))],
            'phone' => ['nullable', 'digits:10'],
            'role' => ['required', Rule::enum(Role::class)],
            ...$this->profileRules(),
        ];
    }

    public function after(): array
    {
        return [
            fn (Validator $validator) => $this->checkWorkHistoryYears($validator),
            function (Validator $validator) {
                // An admin cannot demote themselves, so there is always an admin left.
                if ($this->user()->is($this->route('user')) && $this->input('role') !== Role::Admin->value) {
                    $validator->errors()->add('role', 'You cannot change your own role.');
                }
            },
        ];
    }
}

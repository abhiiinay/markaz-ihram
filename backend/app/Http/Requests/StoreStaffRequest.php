<?php

namespace App\Http\Requests;

use App\Enums\Role;
use App\Http\Requests\Concerns\ValidatesStaffProfile;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreStaffRequest extends FormRequest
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
            'address' => $this->filled('address') ? trim((string) $this->input('address')) : null,
            'dob' => $this->filled('dob') ? trim((string) $this->input('dob')) : null,
        ]);
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')],
            'phone' => ['nullable', 'digits:10'],
            'address' => ['nullable', 'string', 'max:500'],
            'dob' => ['nullable', 'date', 'before_or_equal:today'],
            'role' => ['required', Rule::enum(Role::class)],
            ...$this->profileRules(),
        ];
    }

    public function after(): array
    {
        return [fn (Validator $validator) => $this->checkWorkHistoryYears($validator)];
    }
}

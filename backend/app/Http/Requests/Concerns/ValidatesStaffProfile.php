<?php

namespace App\Http\Requests\Concerns;

use App\Enums\Gender;
use App\Enums\Role;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Profile rules shared by the create and edit staff requests.
 *
 * Counseling psychologists and remedial teachers must have a gender, a
 * designation, at least one qualification and one language; for the admin
 * these are optional.
 * Work history is always optional. The photo has its own upload route.
 */
trait ValidatesStaffProfile
{
    protected function profileRules(): array
    {
        $year = ['integer', 'between:1950,'.now()->year];

        return [
            'gender' => array_values(array_filter([
                $this->requiresGender() ? 'required_unless:role,'.Role::Admin->value : null,
                'nullable',
                Rule::enum(Gender::class),
            ])),
            'designation' => ['required_unless:role,'.Role::Admin->value, 'nullable', 'string', 'max:100'],
            // Only counseling psychologists have an RCI registration.
            'rci_crr_no' => ['nullable', 'string', 'max:50', 'prohibited_unless:role,'.Role::Psychologist->value],

            'qualifications' => ['required_unless:role,'.Role::Admin->value, 'nullable', 'array', 'max:10'],
            'qualifications.*.degree' => ['required', 'string', 'max:150'],
            'qualifications.*.institution' => ['required', 'string', 'max:150'],
            'qualifications.*.year' => ['required', ...$year],

            'work_history' => ['nullable', 'array', 'max:15'],
            'work_history.*.organisation' => ['required', 'string', 'max:150'],
            'work_history.*.role' => ['required', 'string', 'max:150'],
            'work_history.*.from_year' => ['required', ...$year],
            'work_history.*.to_year' => ['nullable', ...$year], // empty means "till now"

            'languages' => ['required_unless:role,'.Role::Admin->value, 'nullable', 'array', 'max:15'],
            'languages.*' => ['required', 'string', 'max:50', 'distinct:ignore_case'],
        ];
    }

    /** Whether this request must carry a gender (for a psychologist or teacher). */
    protected function requiresGender(): bool
    {
        return true;
    }

    /** A job cannot end before it started. */
    protected function checkWorkHistoryYears(Validator $validator): void
    {
        foreach ((array) $this->input('work_history', []) as $i => $job) {
            $from = $job['from_year'] ?? null;
            $to = $job['to_year'] ?? null;

            if (is_numeric($from) && is_numeric($to) && (int) $to < (int) $from) {
                $validator->errors()->add("work_history.$i.to_year", 'The end year cannot be before the start year.');
            }
        }
    }
}

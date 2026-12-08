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

    /** The profile fields an edit may change. */
    private const FIELDS = [
        'name', 'email', 'phone', 'address', 'gender', 'dob', 'role', 'designation', 'rci_crr_no',
        'qualifications', 'work_history', 'languages',
    ];

    /** @var list<string> The fields the caller actually sent. */
    private array $sent = [];

    /**
     * An edit may send only what changed. Fields that were not sent keep their
     * current value for validation (so the rules that depend on the role still
     * work), but only the fields that were sent are saved: see changes().
     */
    protected function prepareForValidation(): void
    {
        $this->sent = array_values(array_intersect(self::FIELDS, array_keys($this->all())));

        $user = $this->route('user');
        $current = collect(self::FIELDS)
            ->reject(fn (string $field) => in_array($field, $this->sent, true))
            ->mapWithKeys(fn (string $field) => [
                $field => match (true) {
                    $user->{$field} instanceof \BackedEnum => $user->{$field}->value,
                    $user->{$field} instanceof \DateTimeInterface => $user->{$field}->format('Y-m-d'),
                    default => $user->{$field},
                },
            ])
            ->all();

        $this->merge($current);

        if (in_array('email', $this->sent, true)) {
            $this->merge(['email' => Str::lower(trim((string) $this->input('email')))]);
        }
        if (in_array('phone', $this->sent, true)) {
            $this->merge(['phone' => $this->filled('phone') ? trim((string) $this->input('phone')) : null]);
        }
        if (in_array('address', $this->sent, true)) {
            $this->merge(['address' => $this->filled('address') ? trim((string) $this->input('address')) : null]);
        }
        if (in_array('dob', $this->sent, true)) {
            $this->merge(['dob' => $this->filled('dob') ? trim((string) $this->input('dob')) : null]);
        }
    }

    /**
     * Accounts made before gender was asked for have none. Editing such an
     * account without touching gender still works; sending one checks it.
     */
    protected function requiresGender(): bool
    {
        return in_array('gender', $this->sent, true);
    }

    /** Only the validated fields that were sent with the request. */
    public function changes(): array
    {
        return array_intersect_key($this->validated(), array_flip($this->sent));
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($this->route('user'))],
            'phone' => ['nullable', 'digits:10'],
            'address' => ['nullable', 'string', 'max:500'],
            'dob' => ['nullable', 'date', 'before_or_equal:today'],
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

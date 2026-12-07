<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * The session form: its date, the notes, and what comes after it (a next
 * follow-up date, or closing the case). Sessions stay in date order: a day
 * cannot be dated before the day before it, or after the day after it.
 */
trait ValidatesCounselingSession
{
    public function authorize(): bool
    {
        return true; // checked on the route
    }

    public function rules(): array
    {
        return [
            'held_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'notes' => ['required', 'string', 'max:20000'],
            'closes_case' => ['sometimes', 'boolean'],
            'next_followup_on' => [
                Rule::requiredIf(fn () => ! $this->boolean('closes_case')),
                'nullable',
                'date_format:Y-m-d',
                'after:held_on',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'held_on.required' => 'Choose the date of the session.',
            'held_on.before_or_equal' => 'The session date cannot be in the future.',
            'notes.required' => 'Write the session notes.',
            'next_followup_on.required' => 'Choose the next follow-up date, or close the case.',
            'next_followup_on.after' => 'The next follow-up must be after the session date.',
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->has('held_on')) {
                return;
            }

            [$earliest, $earliestName, $latest, $latestName] = $this->dateBounds();
            $date = (string) $this->input('held_on');

            if ($earliest && $date < $earliest->toDateString()) {
                $validator->errors()->add('held_on', "The session date cannot be before {$earliestName} (".$earliest->format('j M Y').').');
            } elseif ($latest && $date > $latest->toDateString()) {
                $validator->errors()->add('held_on', "The session date cannot be after {$latestName} (".$latest->format('j M Y').').');
            }
        }];
    }

    /**
     * The first and last date this session may have, with what they are.
     *
     * @return array{0: ?Carbon, 1: string, 2: ?Carbon, 3: string}
     */
    abstract protected function dateBounds(): array;

    /** What a saved session holds: no follow-up date when it closes the case. */
    public function sessionData(): array
    {
        $data = $this->validated();
        $data['closes_case'] = $this->boolean('closes_case');
        if ($data['closes_case']) {
            $data['next_followup_on'] = null;
        }

        return $data;
    }
}

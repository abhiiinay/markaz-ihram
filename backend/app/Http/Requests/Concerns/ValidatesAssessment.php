<?php

namespace App\Http\Requests\Concerns;

use App\Enums\Gender;
use App\Enums\RemedialSubject;
use App\Enums\Role;
use Illuminate\Validation\Rule;

/**
 * Rules for the paper Assessment Form, shared by recording and editing.
 * The student's details come first, then the findings for each subject.
 */
trait ValidatesAssessment
{
    protected function assessmentRules(): array
    {
        $isAdmin = $this->user()->role === Role::Admin;
        $longText = ['nullable', 'string', 'max:20000'];

        $rules = [
            // The admin chooses an active teacher; a teacher's own id is used instead.
            'teacher_id' => $isAdmin
                ? ['required', 'integer', Rule::exists('users', 'id')->where('role', Role::Teacher->value)->where('is_active', true)]
                : ['exclude'],

            'assessed_on' => ['required', 'date', 'before_or_equal:today'], // "Dates of Interview"

            'student' => ['required', 'array'],
            'student.name' => ['required', 'string', 'max:150'],
            'student.gender' => ['required', Rule::enum(Gender::class)],
            'student.age' => ['required', 'integer', 'between:1,120'],
            'student.dob' => ['nullable', 'date', 'before_or_equal:today'],
            'student.education' => ['nullable', 'string', 'max:150'],
            'student.place' => ['nullable', 'string', 'max:150'],
            'student.guardian_name' => ['required', 'string', 'max:150'],
            'student.informant_name' => ['nullable', 'string', 'max:150'],
            'student.address' => ['nullable', 'string', 'max:500'],
            'student.phone' => ['required', 'digits:10'],
            'student.whatsapp_no' => ['nullable', 'digits:10'],
            'student.email' => ['nullable', 'email', 'max:150'],

            'developmental_history' => $longText,
            'impression' => $longText,
            'language_for_remedial' => $longText,

            'results' => ['required', 'array'],
        ];

        foreach (RemedialSubject::cases() as $subject) {
            $key = "results.{$subject->value}";
            $rules[$key] = ['required', 'array'];
            $rules["$key.needs_remedial"] = ['required', 'boolean'];
            $rules["$key.current_status"] = $longText;

            if ($subject->isLanguage()) {
                $rules["$key.reading"] = $longText;
                $rules["$key.copy_writing"] = $longText;
                $rules["$key.writing"] = $longText;
            }
        }

        return $rules;
    }
}

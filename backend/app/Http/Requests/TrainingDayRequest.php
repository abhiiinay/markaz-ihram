<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** One diary day, new or edited: the date is free (not in the future) and the note is required. */
class TrainingDayRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'entry_date' => ['required', 'date', 'before_or_equal:today'],
            'note' => ['required', 'string', 'max:20000'],
        ];
    }
}

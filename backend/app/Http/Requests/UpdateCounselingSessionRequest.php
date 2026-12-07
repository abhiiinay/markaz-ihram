<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesCounselingSession;
use App\Models\CounselingSession;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** Changing a saved session. Only the latest session can close the case. */
class UpdateCounselingSessionRequest extends FormRequest
{
    use ValidatesCounselingSession {
        after as sessionAfter;
    }

    private function counselingSession(): CounselingSession
    {
        return $this->route('session');
    }

    protected function dateBounds(): array
    {
        $session = $this->counselingSession();
        $before = $session->client->sessions()->where('day_no', $session->day_no - 1)->first();
        $after = $session->client->sessions()->where('day_no', $session->day_no + 1)->first();

        return [
            $before?->held_on ?? $session->client->enrolled_on,
            $before ? "Day {$before->day_no}" : 'the enrolment',
            $after?->held_on,
            $after ? "Day {$after->day_no}" : '',
        ];
    }

    public function after(): array
    {
        return [
            ...$this->sessionAfter(),
            function (Validator $validator) {
                $session = $this->counselingSession();
                $isLatest = ! $session->client->sessions()->where('day_no', '>', $session->day_no)->exists();
                // An older session that closed the case (before it was reopened) keeps saying so.
                if ($this->boolean('closes_case') && ! $isLatest && ! $session->closes_case) {
                    $validator->errors()->add('closes_case', 'Only the latest session can close the case.');
                }
            },
        ];
    }
}

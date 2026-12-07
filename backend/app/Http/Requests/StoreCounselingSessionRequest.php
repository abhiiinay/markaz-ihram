<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesCounselingSession;
use App\Models\CounselingClient;
use Illuminate\Foundation\Http\FormRequest;

/** The next session of a client: Day 1 after enrolment, then each follow-up. */
class StoreCounselingSessionRequest extends FormRequest
{
    use ValidatesCounselingSession;

    protected function dateBounds(): array
    {
        /** @var CounselingClient $client */
        $client = $this->route('client');
        $last = $client->sessions()->orderByDesc('day_no')->first();

        return $last
            ? [$last->held_on, "Day {$last->day_no}", null, '']
            : [$client->enrolled_on, 'the enrolment', null, ''];
    }
}

<?php

namespace App\Http\Controllers;

use App\Http\Requests\TrainingDayRequest;
use App\Http\Resources\TrainingResource;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The Therapeutic Diary. A record starts with no days; each "add day" is the next
 * number, and the teacher picks the date. Access is checked on the route.
 */
class TrainingDayController extends Controller
{
    public function store(TrainingDayRequest $request, TrainingRecord $training)
    {
        $this->refuseWhenCompleted($training);
        $user = $request->user();

        // Up to 3 tries: two saves at the same moment may want the same day number.
        DB::transaction(function () use ($request, $training, $user) {
            $next = ((int) $training->days()->lockForUpdate()->max('day_no')) + 1;

            $day = new TrainingDay($request->validated());
            $day->forceFill([
                'training_record_id' => $training->id,
                'day_no' => $next,
                'created_by' => $user->id,
                'updated_by' => $user->id,
            ])->save();
        }, 3);

        return (new TrainingResource($this->loaded($training)))->response()->setStatusCode(201);
    }

    public function update(TrainingDayRequest $request, TrainingRecord $training, int $day)
    {
        $this->refuseWhenCompleted($training);

        $entry = $training->days()->where('day_no', $day)->firstOrFail();
        $entry->fill($request->validated());
        $entry->updated_by = $request->user()->id;
        $entry->save();

        return new TrainingResource($this->loaded($training));
    }

    private function refuseWhenCompleted(TrainingRecord $training): void
    {
        if ($training->isCompleted()) {
            throw ValidationException::withMessages(['status' => 'This training is completed. The admin can reopen it to make changes.']);
        }
    }

    private function loaded(TrainingRecord $training): TrainingRecord
    {
        return $training->load(['student.teacher:id,name', 'teacher:id,name', 'days', 'signatures.signer:id,name']);
    }
}

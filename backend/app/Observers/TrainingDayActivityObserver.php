<?php

namespace App\Observers;

use App\Models\TrainingDay;
use Illuminate\Database\Eloquent\Model;

/** Logs adding and editing a diary day. The note is private. */
class TrainingDayActivityObserver extends RecordsActivity
{
    protected string $log = 'remedial';

    protected array $visible = ['day_no', 'entry_date'];

    protected array $ignored = ['created_by', 'updated_by'];

    /** @param  TrainingDay  $model */
    protected function extra(Model $model, string $event, array $changed): array
    {
        $record = $model->trainingRecord;
        $reg = $record->student->reg_no;
        $subject = $record->subject->label();

        return ['reg_no' => $reg, 'summary' => $event === 'created'
            ? "Added Day {$model->day_no} to the {$subject} training of {$reg}"
            : "Edited Day {$model->day_no} of the {$subject} training of {$reg}"];
    }
}

<?php

namespace App\Observers;

use App\Enums\TrainingStatus;
use App\Models\TrainingRecord;
use Illuminate\Database\Eloquent\Model;

/** Logs starting, editing, completing and reopening a training record. The notes are private. */
class TrainingRecordActivityObserver extends RecordsActivity
{
    protected string $log = 'remedial';

    protected array $visible = ['subject', 'status', 'started_on'];

    protected array $ignored = ['completed_at', 'teacher_id', 'created_by', 'updated_by'];

    /** @param  TrainingRecord  $model */
    protected function extra(Model $model, string $event, array $changed): array
    {
        $reg = $model->student->reg_no;
        $subject = $model->subject->label();

        $extra = ['reg_no' => $reg, 'summary' => match (true) {
            $event === 'created' => "Started {$subject} training for {$reg}",
            $event === 'deleted' => "Deleted the {$subject} training of {$reg}",
            $event === 'restored' => "Restored the {$subject} training of {$reg}",
            in_array('status', $changed, true) => match ($model->status) {
                TrainingStatus::Review => "Submitted the {$subject} training of {$reg} for review",
                TrainingStatus::Completed => "Completed the {$subject} training of {$reg}",
                TrainingStatus::Discontinued => "Discontinued the {$subject} training of {$reg}",
                default => "Reopened the {$subject} training of {$reg}",
            },
            default => "Edited the {$subject} training of {$reg}",
        }];

        if ($event === 'updated' && $model->status === TrainingStatus::Discontinued && in_array('status', $changed, true)) {
            $extra['reason'] = $model->discontinued_reason;
        }

        return $extra;
    }
}

<?php

namespace App\Observers;

use App\Models\CounselingSession;
use Illuminate\Database\Eloquent\Model;

/** Logs writing and changing a session. The notes are private: the log only says they changed. */
class CounselingSessionActivityObserver extends RecordsActivity
{
    protected string $log = 'counseling';

    protected array $visible = ['day_no', 'held_on', 'next_followup_on', 'closes_case'];

    protected array $ignored = ['created_by', 'updated_by'];

    /** @param  CounselingSession  $model */
    protected function extra(Model $model, string $event, array $changed): array
    {
        $file = $model->client->file_no;
        $day = "the Day {$model->day_no} session of client {$file}";

        return ['file_no' => $file, 'summary' => match ($event) {
            'created' => "Wrote {$day}".($model->closes_case ? ' and closed the case' : ''),
            'updated' => "Edited {$day}",
            'deleted' => "Deleted {$day}",
            default => ucfirst($event)." {$day}",
        }];
    }
}

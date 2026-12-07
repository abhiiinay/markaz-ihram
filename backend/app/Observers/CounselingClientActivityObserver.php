<?php

namespace App\Observers;

use App\Enums\CaseStatus;
use App\Models\CounselingClient;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

/**
 * Logs create, edit, reassign, delete and restore on a counseling client.
 * The clinical answers are private: the log says which ones changed, never what they say.
 */
class CounselingClientActivityObserver extends RecordsActivity
{
    protected string $log = 'counseling';

    protected array $visible = ['file_no', 'psychologist_id', 'status', 'enrolled_on'];

    protected array $ignored = ['last_activity_on', 'next_followup_on', 'sessions_count', 'consent_at', 'created_by', 'updated_by'];

    /** @param  CounselingClient  $model */
    protected function extra(Model $model, string $event, array $changed): array
    {
        $extra = ['file_no' => $model->file_no];

        if ($event === 'created') {
            $extra['psychologist'] = $model->psychologist?->name;
        }

        if (in_array('psychologist_id', $changed, true)) {
            $extra['reassigned'] = [
                'from' => User::find($model->getOriginal('psychologist_id'))?->name,
                'to' => User::find($model->psychologist_id)?->name,
            ];
        }

        if ($event === 'updated' && $changed === ['status']) {
            $extra['summary'] = $model->status === CaseStatus::Closed
                ? "Closed case {$model->file_no}"
                : "Reopened case {$model->file_no}";
            if (filled(request('note'))) {
                $extra['note'] = trim((string) request('note'));
            }
        }

        return $extra;
    }
}

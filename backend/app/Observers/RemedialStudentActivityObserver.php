<?php

namespace App\Observers;

use App\Models\RemedialStudent;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

/** Logs registering, editing and reassigning a remedial student. */
class RemedialStudentActivityObserver extends RecordsActivity
{
    protected string $log = 'remedial';

    protected array $visible = ['reg_no', 'teacher_id'];

    protected array $ignored = ['consent_at', 'created_by', 'updated_by'];

    /** @param  RemedialStudent  $model */
    protected function extra(Model $model, string $event, array $changed): array
    {
        $reg = $model->reg_no;

        return ['reg_no' => $reg, 'summary' => match (true) {
            $event === 'created' => "Registered student {$reg}",
            $event === 'deleted' => "Deleted student {$reg}",
            $event === 'restored' => "Restored student {$reg}",
            in_array('teacher_id', $changed, true) => "Reassigned student {$reg} from "
                .(User::find($model->getOriginal('teacher_id'))?->name ?? '—').' to '
                .(User::find($model->teacher_id)?->name ?? '—'),
            default => "Edited student {$reg}",
        }];
    }
}

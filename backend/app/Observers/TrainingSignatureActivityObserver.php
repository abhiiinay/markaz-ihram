<?php

namespace App\Observers;

use App\Models\TrainingSignature;
use Illuminate\Database\Eloquent\Model;

/** Logs signing, re-signing and removing a signature. The image itself is never logged. */
class TrainingSignatureActivityObserver extends RecordsActivity
{
    protected string $log = 'remedial';

    protected array $visible = ['slot', 'signer_name'];

    protected array $ignored = ['signed_at', 'signed_by'];

    /** @param  TrainingSignature  $model */
    protected function extra(Model $model, string $event, array $changed): array
    {
        $record = $model->trainingRecord;
        $reg = $record->student->reg_no;
        $subject = $record->subject->label();
        $slot = $model->slot->label();

        return ['reg_no' => $reg, 'summary' => match ($event) {
            'created' => "Signed as {$slot} on the {$subject} training of {$reg}",
            'deleted' => "Removed the {$slot} signature on the {$subject} training of {$reg}",
            default => "Replaced the {$slot} signature on the {$subject} training of {$reg}",
        }];
    }
}

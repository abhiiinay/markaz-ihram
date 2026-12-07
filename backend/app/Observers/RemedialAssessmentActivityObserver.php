<?php

namespace App\Observers;

use App\Models\RemedialAssessment;
use Illuminate\Database\Eloquent\Model;

/** Logs recording and editing an assessment. The findings are private: only field names are logged. */
class RemedialAssessmentActivityObserver extends RecordsActivity
{
    protected string $log = 'remedial';

    protected array $visible = ['assessed_on'];

    protected array $ignored = ['assessed_by', 'created_by', 'updated_by'];

    /** @param  RemedialAssessment  $model */
    protected function extra(Model $model, string $event, array $changed): array
    {
        $reg = $model->student->reg_no;

        return ['reg_no' => $reg, 'summary' => match ($event) {
            'created' => "Recorded an assessment for {$reg}",
            'deleted' => "Deleted the assessment of {$reg}",
            'restored' => "Restored the assessment of {$reg}",
            default => "Edited the assessment of {$reg}",
        }];
    }
}

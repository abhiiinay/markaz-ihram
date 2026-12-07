<?php

namespace App\Models;

use App\Enums\RemedialSubject;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** The findings for one subject of one assessment, and whether it needs remedial. */
#[Fillable(['subject', 'needs_remedial', 'reading', 'copy_writing', 'writing', 'current_status'])]
class RemedialAssessmentResult extends Model
{
    public const FINDINGS = ['reading', 'copy_writing', 'writing', 'current_status'];

    protected function casts(): array
    {
        return [
            'subject' => RemedialSubject::class,
            'needs_remedial' => 'boolean',
            ...array_fill_keys(self::FINDINGS, 'encrypted'),
        ];
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(RemedialAssessment::class, 'assessment_id');
    }
}

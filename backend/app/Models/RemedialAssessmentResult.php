<?php

namespace App\Models;

use App\Enums\RemedialSubject;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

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

    /** Subjects marked "needs remedial" whose training has not been started yet. */
    public function scopeAwaitingTraining(Builder $query, User $user): Builder
    {
        return $query
            ->where('needs_remedial', true)
            ->whereHas('assessment', fn ($q) => $q->visibleTo($user))
            ->whereNotExists(fn ($q) => $q->select(DB::raw(1))
                ->from('training_records')
                ->whereColumn('training_records.assessment_id', 'remedial_assessment_results.assessment_id')
                ->whereColumn('training_records.subject', 'remedial_assessment_results.subject'));
    }
}

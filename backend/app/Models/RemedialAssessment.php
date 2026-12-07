<?php

namespace App\Models;

use App\Observers\RemedialAssessmentActivityObserver;
use Database\Factories\RemedialAssessmentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * One run of the paper Assessment Form for a student. The per-subject findings
 * are in results; the subjects marked "needs remedial" go on to training.
 */
#[Fillable(['assessed_on', 'developmental_history', 'impression', 'language_for_remedial'])]
#[ObservedBy([RemedialAssessmentActivityObserver::class])]
class RemedialAssessment extends Model
{
    /** @use HasFactory<RemedialAssessmentFactory> */
    use HasFactory, SoftDeletes;

    protected function casts(): array
    {
        return [
            'assessed_on' => 'date',
            'developmental_history' => 'encrypted',
            'impression' => 'encrypted',
            'language_for_remedial' => 'encrypted',
        ];
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(RemedialStudent::class, 'student_id');
    }

    public function assessor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assessed_by');
    }

    public function results(): HasMany
    {
        return $this->hasMany(RemedialAssessmentResult::class, 'assessment_id');
    }

    public function trainingRecords(): HasMany
    {
        return $this->hasMany(TrainingRecord::class, 'assessment_id');
    }

    /** An assessment is visible to whoever may see its student. */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        return $query->whereHas('student', fn (Builder $student) => $student->visibleTo($user));
    }
}

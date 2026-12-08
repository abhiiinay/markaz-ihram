<?php

namespace App\Models;

use App\Enums\Role;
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

    public function resolveRouteBinding($value, $field = null): ?self
    {
        if (ctype_digit((string) $value)) {
            return $this->where('id', (int) $value)->first();
        }

        return $this->whereHas('student', fn ($q) => $q->whereRaw('LOWER(reg_no) = ?', [strtolower((string) $value)]))
            ->latest('id')
            ->first();
    }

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

    /**
     * @param  array{q?: ?string, teacher_id?: int|string|null}  $filters
     */
    public function scopeForList(Builder $query, User $user, array $filters): Builder
    {
        return $query
            ->visibleTo($user)
            ->with(['student.teacher:id,name', 'results', 'trainingRecords:id,assessment_id,subject,status'])
            ->when($user->role === Role::Admin && filled($filters['teacher_id'] ?? null),
                fn (Builder $q) => $q->whereHas('student', fn (Builder $s) => $s->where('teacher_id', (int) $filters['teacher_id'])))
            ->when(filled($filters['q'] ?? null), function (Builder $query) use ($filters) {
                $term = '%'.addcslashes((string) $filters['q'], '%_\\').'%';
                $query->whereHas('student', fn (Builder $s) => $s->where(fn (Builder $q) => $q
                    ->where('name', 'like', $term)
                    ->orWhere('phone', 'like', $term)
                    ->orWhere('reg_no', 'like', $term)));
            })
            ->orderByDesc('assessed_on')
            ->orderByDesc('id');
    }
}

<?php

namespace App\Models;

use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Observers\TrainingRecordActivityObserver;
use Database\Factories\TrainingRecordFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * The paper Training Record: one student, one subject. The diary has as many
 * days as the teacher adds. Status, teacher and ids are set by the controller.
 */
#[Fillable([
    'started_on', 'diagnosis', 'complaints_at_registration',
    'baseline_reading', 'baseline_copying', 'baseline_writing', 'baseline_notes',
    'therapies_administered', 'improvements',
    'final_reading', 'final_copying', 'final_writing', 'final_notes',
    'remarks', 'parent_feedback',
])]
#[ObservedBy([TrainingRecordActivityObserver::class])]
class TrainingRecord extends Model
{
    /** @use HasFactory<TrainingRecordFactory> */
    use HasFactory, SoftDeletes;

    /** Long answers about a child: encrypted at rest, so never searched or sorted. */
    public const NARRATIVE_FIELDS = [
        'diagnosis', 'complaints_at_registration',
        'baseline_reading', 'baseline_copying', 'baseline_writing', 'baseline_notes',
        'therapies_administered', 'improvements',
        'final_reading', 'final_copying', 'final_writing', 'final_notes',
        'remarks', 'parent_feedback',
    ];

    protected function casts(): array
    {
        return [
            'subject' => RemedialSubject::class,
            'status' => TrainingStatus::class,
            'started_on' => 'date',
            'completed_at' => 'datetime',
            ...array_fill_keys(self::NARRATIVE_FIELDS, 'encrypted'),
        ];
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(RemedialStudent::class, 'student_id');
    }

    public function assessment(): BelongsTo
    {
        return $this->belongsTo(RemedialAssessment::class, 'assessment_id');
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function days(): HasMany
    {
        return $this->hasMany(TrainingDay::class)->orderBy('day_no');
    }

    public function signatures(): HasMany
    {
        return $this->hasMany(TrainingSignature::class);
    }

    public function isCompleted(): bool
    {
        return $this->status === TrainingStatus::Completed;
    }

    /** The post-remedial report on the last day: the three language boxes, or arithmetic's one. */
    public function finalReportFilled(): bool
    {
        $fields = $this->subject->isLanguage()
            ? ['final_reading', 'final_copying', 'final_writing']
            : ['final_notes'];

        foreach ($fields as $field) {
            if (filled($this->{$field})) {
                return true;
            }
        }

        return false;
    }

    /** The admin sees every record, a teacher only their own, anyone else none. */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        return match ($user->role) {
            Role::Admin => $query,
            Role::Teacher => $query->where('teacher_id', $user->id),
            default => $query->whereRaw('1 = 0'),
        };
    }
}

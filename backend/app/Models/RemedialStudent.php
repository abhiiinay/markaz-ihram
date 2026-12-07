<?php

namespace App\Models;

use App\Enums\Gender;
use App\Enums\Role;
use App\Observers\RemedialStudentActivityObserver;
use Database\Factories\RemedialStudentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A remedial student: who they are, shared by every assessment and training record.
 * reg_no, teacher_id, consent and created_by are set by the controller, never from a request.
 */
#[Fillable([
    'name', 'gender', 'age', 'dob', 'education', 'place', 'guardian_name',
    'informant_name', 'address', 'phone', 'whatsapp_no', 'email',
])]
#[ObservedBy([RemedialStudentActivityObserver::class])]
class RemedialStudent extends Model
{
    /** @use HasFactory<RemedialStudentFactory> */
    use HasFactory, SoftDeletes;

    protected function casts(): array
    {
        return [
            'gender' => Gender::class,
            'dob' => 'date',
            'age' => 'integer',
            'consent_at' => 'datetime',
        ];
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function assessments(): HasMany
    {
        return $this->hasMany(RemedialAssessment::class, 'student_id');
    }

    public function trainingRecords(): HasMany
    {
        return $this->hasMany(TrainingRecord::class, 'student_id');
    }

    /** The admin sees every student, a teacher only their own, anyone else none. */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        return match ($user->role) {
            Role::Admin => $query,
            Role::Teacher => $query->where('teacher_id', $user->id),
            default => $query->whereRaw('1 = 0'),
        };
    }

    /**
     * The next registration number for a year: RM-2026-0001, RM-2026-0002, ...
     * Call inside a transaction; the unique index on reg_no is the final guard.
     */
    public static function nextRegNo(int $year): string
    {
        $prefix = "RM-{$year}-";

        $last = static::withTrashed()
            ->where('reg_no', 'like', $prefix.'%')
            ->lockForUpdate()
            ->orderByDesc('reg_no')
            ->value('reg_no');

        $next = $last ? ((int) substr($last, strlen($prefix))) + 1 : 1;

        return $prefix.str_pad((string) $next, 4, '0', STR_PAD_LEFT);
    }
}

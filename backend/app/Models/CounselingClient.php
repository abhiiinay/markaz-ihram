<?php

namespace App\Models;

use App\Enums\CaseStatus;
use App\Enums\ConsentBy;
use App\Enums\Gender;
use App\Enums\MaritalStatus;
use App\Enums\Role;
use App\Observers\CounselingClientActivityObserver;
use Database\Factories\CounselingClientFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A counseling client and the answers from the paper case-history form.
 * System fields (file_no, status, dates, counts, consent time, created_by)
 * are set by the controller, never filled from a request.
 */
#[Fillable([
    'psychologist_id', 'enrolled_on',
    'name', 'gender', 'age', 'informant_name', 'address', 'phone', 'marital_status',
    'religion', 'education', 'occupation', 'family_income', 'family_size', 'adults', 'children',
    'family_tree', 'family_mental_illness_history', 'client_report', 'past_illness',
    'substance_abuse_history', 'premorbid_personality', 'mental_status_examination', 'insight',
    'informant_report', 'diagnostic_formulation', 'therapeutic_plan', 'referred_to',
    'consent_by', 'consent_name',
])]
#[ObservedBy([CounselingClientActivityObserver::class])]
class CounselingClient extends Model
{
    /** @use HasFactory<CounselingClientFactory> */
    use HasFactory, SoftDeletes;

    /** Long clinical answers: encrypted at rest, so never searched or sorted. */
    public const NARRATIVE_FIELDS = [
        'family_mental_illness_history',
        'client_report',
        'past_illness',
        'substance_abuse_history',
        'premorbid_personality',
        'mental_status_examination',
        'insight',
        'informant_report',
        'diagnostic_formulation',
        'therapeutic_plan',
    ];

    protected function casts(): array
    {
        return [
            'status' => CaseStatus::class,
            'gender' => Gender::class,
            'marital_status' => MaritalStatus::class,
            'consent_by' => ConsentBy::class,
            'enrolled_on' => 'date',
            'last_activity_on' => 'date',
            'next_followup_on' => 'date',
            'consent_at' => 'datetime',
            'age' => 'integer',
            'family_income' => 'integer',
            'family_size' => 'integer',
            'adults' => 'integer',
            'children' => 'integer',
            'sessions_count' => 'integer',
            ...array_fill_keys(self::NARRATIVE_FIELDS, 'encrypted'),
            // The family tree (see App\Support\FamilyTree), encrypted too.
            'family_tree' => 'encrypted:array',
        ];
    }

    public function psychologist(): BelongsTo
    {
        return $this->belongsTo(User::class, 'psychologist_id');
    }

    /** The admin sees every client, a psychologist only their own, anyone else none. */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        return match ($user->role) {
            Role::Admin => $query,
            Role::Psychologist => $query->where('psychologist_id', $user->id),
            default => $query->whereRaw('1 = 0'),
        };
    }

    /**
     * The next file number for a year: CN-2026-0001, CN-2026-0002, ...
     * Call inside a transaction; the unique index on file_no is the final guard.
     */
    public static function nextFileNo(int $year): string
    {
        $prefix = "CN-{$year}-";

        $last = static::withTrashed()
            ->where('file_no', 'like', $prefix.'%')
            ->lockForUpdate()
            ->orderByDesc('file_no')
            ->value('file_no');

        $next = $last ? ((int) substr($last, strlen($prefix))) + 1 : 1;

        return $prefix.str_pad((string) $next, 4, '0', STR_PAD_LEFT);
    }
}

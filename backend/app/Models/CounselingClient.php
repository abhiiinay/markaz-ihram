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
use Illuminate\Database\Eloquent\Relations\HasMany;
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

    public function resolveRouteBinding($value, $field = null): ?self
    {
        if (ctype_digit((string) $value)) {
            return $this->where('id', (int) $value)->first();
        }

        return $this->whereRaw('LOWER(file_no) = ?', [strtolower((string) $value)])->first();
    }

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

    public function sessions(): HasMany
    {
        return $this->hasMany(CounselingSession::class, 'client_id');
    }

    /**
     * Keep the client's summary in step with its sessions: how many there are,
     * the latest activity, the next follow-up, and whether the case is closed
     * (the latest session decides; adding a session to a closed case reopens it).
     */
    public function syncFromSessions(): void
    {
        $latest = $this->sessions()->orderByDesc('day_no')->first();

        $this->sessions_count = $this->sessions()->count();
        $this->last_activity_on = $latest->held_on ?? $this->enrolled_on;
        if ($latest) {
            $this->status = $latest->closes_case ? CaseStatus::Closed : CaseStatus::Active;
        }
        $this->next_followup_on = $this->status === CaseStatus::Active ? $latest?->next_followup_on : null;
        $this->save();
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
     * @param  array{q?: ?string, status?: ?string, psychologist_id?: int|string|null}  $filters
     */
    public function scopeForList(Builder $query, User $user, array $filters): Builder
    {
        $status = $filters['status'] ?? CaseStatus::Active->value;

        return $query
            ->visibleTo($user)
            ->with('psychologist:id,name')
            ->when($status !== 'all', fn (Builder $q) => $q->where('status', $status))
            ->when($user->role === Role::Admin && filled($filters['psychologist_id'] ?? null),
                fn (Builder $q) => $q->where('psychologist_id', (int) $filters['psychologist_id']))
            ->when(filled($filters['q'] ?? null), function (Builder $query) use ($filters) {
                $term = '%'.addcslashes((string) $filters['q'], '%_\\').'%';
                $query->where(fn (Builder $q) => $q
                    ->where('name', 'like', $term)
                    ->orWhere('phone', 'like', $term)
                    ->orWhere('file_no', 'like', $term));
            })
            ->orderByDesc('last_activity_on')
            ->orderByDesc('id');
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

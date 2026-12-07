<?php

namespace App\Models;

use App\Observers\CounselingSessionActivityObserver;
use Database\Factories\CounselingSessionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One counseling session ("Day 1", "Day 2", ...) and what comes after it:
 * the next follow-up date, or closing the case. Notes are encrypted at rest.
 * client_id, day_no, created_by and updated_by are set by the controller.
 */
#[Fillable(['held_on', 'notes', 'next_followup_on', 'closes_case'])]
#[ObservedBy([CounselingSessionActivityObserver::class])]
class CounselingSession extends Model
{
    /** @use HasFactory<CounselingSessionFactory> */
    use HasFactory;

    /** A psychologist can change a session they wrote for this many days; the admin always can. */
    public const EDIT_DAYS = 7;

    protected function casts(): array
    {
        return [
            'day_no' => 'integer',
            'held_on' => 'date',
            'next_followup_on' => 'date',
            'closes_case' => 'boolean',
            'notes' => 'encrypted',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(CounselingClient::class, 'client_id');
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

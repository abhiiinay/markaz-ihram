<?php

namespace App\Models;

use App\Observers\TrainingDayActivityObserver;
use Database\Factories\TrainingDayFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One day of the Therapeutic Diary: a date the teacher chose and a note. */
#[Fillable(['entry_date', 'note'])]
#[ObservedBy([TrainingDayActivityObserver::class])]
class TrainingDay extends Model
{
    /** @use HasFactory<TrainingDayFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'entry_date' => 'date',
            'note' => 'encrypted',
        ];
    }

    public function trainingRecord(): BelongsTo
    {
        return $this->belongsTo(TrainingRecord::class);
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use LogicException;
use Spatie\Activitylog\Models\Activity as SpatieActivity;

/**
 * One line of the activity log. Lines are added, never changed or removed:
 * the model refuses updates and deletes, and no route offers them.
 */
class Activity extends SpatieActivity
{
    /** What the admin's filter calls each group of lines. */
    public const KINDS = ['logins', 'failed_logins', 'staff', 'counseling', 'remedial'];

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('The activity log cannot be edited.'));
        static::deleting(fn () => throw new LogicException('The activity log cannot be deleted from.'));
    }

    /** @param  Builder<static>  $query */
    public function scopeOfKind(Builder $query, string $kind): void
    {
        match ($kind) {
            'logins' => $query->where('log_name', 'auth')->whereIn('event', ['login', 'logout']),
            'failed_logins' => $query->where('log_name', 'auth')->where('event', 'login_failed'),
            'staff' => $query->where(fn (Builder $q) => $q
                ->where('log_name', 'staff')
                ->orWhere(fn (Builder $q) => $q->where('log_name', 'auth')->whereIn('event', ['password_changed', 'reset_link_sent']))),
            'counseling' => $query->where('log_name', 'counseling'),
            'remedial' => $query->where('log_name', 'remedial'),
            default => null,
        };
    }
}

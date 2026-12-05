<?php

namespace App\Support;

use App\Models\Activity;
use BackedEnum;
use DateTimeInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Writes the activity log: who did what, when, on which record, from which IP.
 * Values of private fields are never written, only their names.
 */
class ActivityLog
{
    /**
     * @param  array{attributes?: array<string, mixed>, old?: array<string, mixed>}  $changes  visible values only
     * @param  array<string, mixed>  $properties
     */
    public static function record(
        string $log,
        string $event,
        ?Model $subject = null,
        ?Model $causer = null,
        array $changes = [],
        array $properties = [],
        bool $useLoggedInUser = true,
    ): ?Activity {
        $logger = activity($log)->event($event);

        if ($subject) {
            $logger->performedOn($subject);
        }

        if ($causer) {
            $logger->causedBy($causer);
        } elseif (! $useLoggedInUser) {
            $logger->causedByAnonymous();
        }

        if ($changes) {
            $logger->withChanges($changes);
        }

        $request = request();
        $logger->withProperties(array_filter([
            ...$properties,
            'ip' => $request->ip(),
            'user_agent' => Str::limit((string) $request->userAgent(), 250, ''),
        ], fn ($value) => $value !== null && $value !== '' && $value !== []));

        /** @var Activity|null */
        return $logger->log($event);
    }

    /**
     * "Opened this file". A user re-opening the same file within a few minutes
     * (or the page refreshing itself) is one line, not many.
     *
     * @param  array<string, mixed>  $properties
     */
    public static function viewed(string $log, Model $subject, Model $causer, array $properties = []): void
    {
        $recent = Activity::query()
            ->whereMorphedTo('subject', $subject)
            ->whereMorphedTo('causer', $causer)
            ->where('event', 'viewed')
            ->where('created_at', '>=', now()->subMinutes(10))
            ->exists();

        if (! $recent) {
            self::record($log, 'viewed', $subject, $causer, properties: $properties);
        }
    }

    /** A value as it is stored in the log: enums by value, dates as text. */
    public static function plain(mixed $value): mixed
    {
        return match (true) {
            $value instanceof BackedEnum => $value->value,
            $value instanceof DateTimeInterface => $value->format('Y-m-d'),
            default => $value,
        };
    }
}

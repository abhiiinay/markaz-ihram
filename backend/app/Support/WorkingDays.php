<?php

namespace App\Support;

use App\Models\Holiday;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;

/**
 * Counts working days between two dates, skipping Sundays (when configured)
 * and recorded holidays.
 */
class WorkingDays
{
    public const HOLIDAY_CACHE_KEY = 'portal_holiday_dates';

    /**
     * Days strictly after $from up to and including $to.
     */
    public static function between(Carbon $from, Carbon $to): int
    {
        $start = $from->copy()->startOfDay();
        $end = $to->copy()->startOfDay();

        if ($end->lessThanOrEqualTo($start)) {
            return 0;
        }

        $skipSundays = (bool) Settings::get('skip_sundays');
        $holidays = self::holidaySet();
        $count = 0;

        for ($cursor = $start->copy()->addDay(); $cursor->lessThanOrEqualTo($end); $cursor->addDay()) {
            if ($skipSundays && $cursor->isSunday()) {
                continue;
            }
            if (isset($holidays[$cursor->toDateString()])) {
                continue;
            }
            $count++;
        }

        return $count;
    }

    /**
     * True when the date is a working day: not a Sunday (when skip_sundays
     * is on) and not a recorded holiday.
     */
    public static function isWorkingDay(Carbon $date): bool
    {
        if ((bool) Settings::get('skip_sundays') && $date->isSunday()) {
            return false;
        }

        return ! isset(self::holidaySet()[$date->toDateString()]);
    }

    public static function clearCache(): void
    {
        Cache::forget(self::HOLIDAY_CACHE_KEY);
    }

    /** @return array<string, true> */
    private static function holidaySet(): array
    {
        return Cache::rememberForever(self::HOLIDAY_CACHE_KEY, function (): array {
            $dates = Holiday::query()->pluck('date');
            $set = [];
            foreach ($dates as $date) {
                $set[$date->toDateString()] = true;
            }

            return $set;
        });
    }
}


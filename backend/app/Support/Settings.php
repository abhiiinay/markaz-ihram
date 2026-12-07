<?php

namespace App\Support;

use App\Models\Setting;
use Illuminate\Support\Facades\Cache;
use InvalidArgumentException;

/**
 * Cached portal settings with typed defaults.
 */
class Settings
{
    public const CACHE_KEY = 'portal_settings';

    public const DEFAULTS = [
        'session_timeout_minutes' => 30,
        'diary_gap_days' => 3,
        'skip_sundays' => true,
    ];

    public static function get(string $key): int|bool
    {
        if (! array_key_exists($key, self::DEFAULTS)) {
            throw new InvalidArgumentException("Unknown setting: {$key}");
        }

        return self::all()[$key];
    }

    /**
     * @return array{session_timeout_minutes: int, diary_gap_days: int, skip_sundays: bool}
     */
    public static function all(): array
    {
        $stored = Cache::rememberForever(self::CACHE_KEY, function (): array {
            return Setting::query()->pluck('value', 'key')->all();
        });

        return [
            'session_timeout_minutes' => isset($stored['session_timeout_minutes'])
                ? (int) $stored['session_timeout_minutes']
                : self::DEFAULTS['session_timeout_minutes'],
            'diary_gap_days' => isset($stored['diary_gap_days'])
                ? (int) $stored['diary_gap_days']
                : self::DEFAULTS['diary_gap_days'],
            'skip_sundays' => isset($stored['skip_sundays'])
                ? filter_var($stored['skip_sundays'], FILTER_VALIDATE_BOOLEAN)
                : self::DEFAULTS['skip_sundays'],
        ];
    }

    /**
     * @param  array<string, int|bool>  $values
     */
    public static function setMany(array $values): void
    {
        foreach ($values as $key => $value) {
            if (! array_key_exists($key, self::DEFAULTS)) {
                continue;
            }
            $encoded = is_bool($value) ? ($value ? '1' : '0') : (string) $value;
            Setting::query()->updateOrCreate(['key' => $key], ['value' => $encoded]);
        }

        self::clearCache();
    }

    public static function clearCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}


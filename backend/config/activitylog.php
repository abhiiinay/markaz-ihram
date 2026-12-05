<?php

use Spatie\Activitylog\Actions\CleanActivityLogAction;
use Spatie\Activitylog\Actions\LogActivityAction;

return [

    // Turn logging off only in an emergency: the spec asks for everything to be logged.
    'enabled' => env('ACTIVITYLOG_ENABLED', true),

    // Used only by `php artisan activitylog:clean`, which this app never schedules:
    // the log is kept, not cleaned.
    'clean_after_days' => 3650,

    'default_log_name' => 'default',

    'default_auth_driver' => 'web',

    // Show the record a log line is about even after it was soft-deleted.
    'include_soft_deleted_subjects' => true,

    // Our model refuses edits and deletes, so the log cannot be changed from the app.
    'activity_model' => App\Models\Activity::class,

    'default_except_attributes' => [],

    'buffer' => [
        'enabled' => false,
    ],

    'actions' => [
        'log_activity' => LogActivityAction::class,
        'clean_log' => CleanActivityLogAction::class,
    ],
];

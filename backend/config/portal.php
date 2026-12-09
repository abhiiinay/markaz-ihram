<?php

return [

    /*
    | Where the React app is opened. Password reset emails link here.
    | Development: http://localhost:5173. Production: the portal's own URL.
    */

    'frontend_url' => env('FRONTEND_URL', env('APP_URL', 'http://localhost')),

    /*
    | The afternoon email to each remedial teacher listing the diaries they
    | have not written yet today. Sent only on working days (Sundays when
    | skip_sundays is on, and holidays, are skipped). 24-hour time, IST.
    */

    'teacher_reminders' => (bool) env('TEACHER_REMINDERS', true),

    'teacher_reminder_time' => env('TEACHER_REMINDER_TIME', '16:00'),

    /*
    | The morning email to each psychologist listing their follow-ups due
    | today and any that are overdue (file numbers only, no client names).
    | Sent only on working days, like the teacher reminder. 24-hour time, IST.
    */

    'psychologist_reminders' => (bool) env('PSYCHOLOGIST_REMINDERS', true),

    'psychologist_reminder_time' => env('PSYCHOLOGIST_REMINDER_TIME', '08:00'),

];

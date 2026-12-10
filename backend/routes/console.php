<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
| Scheduled jobs. On the server, cron runs `php artisan schedule:run` every
| minute; on your own computer, keep `php artisan schedule:work` open instead.
| All times are India time.
*/

// The portal's own backup runs only when BACKUPS=true in .env (off by default).
$backupsOn = fn (): bool => (bool) config('portal.backups', false);

// Nightly backup: database plus uploaded photos and signatures, encrypted when
// BACKUP_ARCHIVE_PASSWORD is set, kept for 30 days.
Schedule::command('backup:clean')->dailyAt('01:30')->timezone('Asia/Kolkata')->withoutOverlapping()->when($backupsOn);
Schedule::command('backup:run')->dailyAt('02:00')->timezone('Asia/Kolkata')->withoutOverlapping()->when($backupsOn);

// Emails the admins if the newest backup is more than a day old or too large.
Schedule::command('backup:monitor')->dailyAt('09:00')->timezone('Asia/Kolkata')->when($backupsOn);

// Morning email to each psychologist about follow-ups due today or overdue.
Schedule::command('reminders:psychologists')
    ->dailyAt((string) config('portal.psychologist_reminder_time', '08:00'))
    ->timezone('Asia/Kolkata')
    ->when(fn (): bool => (bool) config('portal.psychologist_reminders', true));

// Afternoon email to each teacher about diaries not written yet today.
Schedule::command('reminders:teachers')
    ->dailyAt((string) config('portal.teacher_reminder_time', '16:00'))
    ->timezone('Asia/Kolkata')
    ->when(fn (): bool => (bool) config('portal.teacher_reminders', true));

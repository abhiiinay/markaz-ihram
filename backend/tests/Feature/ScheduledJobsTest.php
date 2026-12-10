<?php

use App\Enums\CaseStatus;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Models\CounselingClient;
use App\Models\Holiday;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use App\Models\User;
use App\Notifications\DiaryReminder;
use App\Notifications\FollowUpReminder;
use App\Support\BackupNotifiable;
use App\Support\Settings;
use App\Support\WorkingDays;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Spatie\Backup\Notifications\Notifications\BackupHasFailedNotification;
use Spatie\Backup\Notifications\Notifications\BackupWasSuccessfulNotification;
use Spatie\Backup\Notifications\Notifications\UnhealthyBackupWasFoundNotification;
use Spatie\Backup\Tasks\Monitor\HealthChecks\MaximumAgeInDays;

uses(RefreshDatabase::class);

beforeEach(function () {
    Settings::clearCache();
    WorkingDays::clearCache();
});

/** The scheduled event whose command ends with $command. */
function scheduledEvent(string $command): ?Event
{
    return collect(app(Schedule::class)->events())
        ->first(fn (Event $event) => str_ends_with((string) $event->command, $command));
}

test('the backup jobs and the reminders are scheduled at fixed India times', function (string $command, string $cron) {
    $event = scheduledEvent($command);

    expect($event)->not->toBeNull()
        ->and($event->expression)->toBe($cron)
        ->and($event->timezone)->toBe('Asia/Kolkata');
})->with([
    'clean old backups' => ['backup:clean', '30 1 * * *'],
    'nightly backup' => ['backup:run', '0 2 * * *'],
    'check the newest backup' => ['backup:monitor', '0 9 * * *'],
    'psychologist follow-up reminder' => ['reminders:psychologists', '0 8 * * *'],
    'teacher diary reminder' => ['reminders:teachers', '0 16 * * *'],
]);

test('backups hold the database and the uploaded photos and signatures', function () {
    expect(config('backup.backup.source.databases'))->toBe([config('database.default')])
        ->and(config('backup.backup.source.files.include'))->toBe([storage_path('app/private')])
        ->and(config('backup.backup.destination.disks'))->toBe(['backups'])
        ->and(config('backup.backup.encryption'))->toBe('default')
        ->and(config('backup.cleanup.default_strategy.keep_all_backups_for_days'))->toBe(30)
        ->and(config('backup.cleanup.default_strategy.keep_monthly_backups_for_months'))->toBe(12)
        ->and(config('backup.monitor_backups.0.health_checks'))->toHaveKey(MaximumAgeInDays::class, 1)
        ->and(config('filesystems.disks.backups.root'))->toBe(storage_path('app/backups'));
});

test('only backup problems are emailed, and they go to the active admins', function () {
    $notifications = config('backup.notifications.notifications');
    expect($notifications[BackupHasFailedNotification::class])->toBe(['mail'])
        ->and($notifications[UnhealthyBackupWasFoundNotification::class])->toBe(['mail'])
        ->and($notifications[BackupWasSuccessfulNotification::class])->toBe([]);

    User::factory()->create(['role' => Role::Admin, 'email' => 'head@markaz.test']);
    User::factory()->create(['role' => Role::Admin, 'email' => 'old@markaz.test', 'is_active' => false]);
    User::factory()->create(['role' => Role::Teacher, 'email' => 'teacher@markaz.test']);

    expect((new BackupNotifiable)->routeNotificationForMail())->toBe(['head@markaz.test']);
});

test('with no active admin, backup emails go to BACKUP_NOTIFICATION_EMAIL', function () {
    config(['backup.notifications.mail.to' => 'fallback@markaz.test']);

    expect((new BackupNotifiable)->routeNotificationForMail())->toBe('fallback@markaz.test');
});

test('each teacher is emailed only the diaries they have not written today', function () {
    $this->travelTo('2026-12-07 16:00:00'); // Monday
    Notification::fake();

    $fathima = User::factory()->create(['role' => Role::Teacher, 'name' => 'Fathima']);
    $ashraf = User::factory()->create(['role' => Role::Teacher, 'name' => 'Ashraf']);
    $away = User::factory()->create(['role' => Role::Teacher, 'is_active' => false]);

    $notWritten = TrainingRecord::factory()->create(['teacher_id' => $fathima->id, 'started_on' => '2026-12-01']);
    $written = TrainingRecord::factory()->create(['teacher_id' => $fathima->id, 'started_on' => '2026-12-01']);
    TrainingDay::factory()->create(['training_record_id' => $written->id, 'day_no' => 1, 'entry_date' => '2026-12-07']);
    TrainingRecord::factory()->create(['teacher_id' => $fathima->id, 'started_on' => '2026-11-01', 'status' => TrainingStatus::Completed]);
    TrainingRecord::factory()->create(['teacher_id' => $fathima->id, 'started_on' => '2026-12-08']); // starts tomorrow

    $ashrafs = TrainingRecord::factory()->create(['teacher_id' => $ashraf->id, 'started_on' => '2026-12-01']);
    TrainingDay::factory()->create(['training_record_id' => $ashrafs->id, 'day_no' => 1, 'entry_date' => '2026-12-07']);
    TrainingRecord::factory()->create(['teacher_id' => $away->id, 'started_on' => '2026-12-01']);

    $this->artisan('reminders:teachers')->expectsOutput('Reminded 1 teacher.')->assertSuccessful();

    Notification::assertSentTo($fathima, DiaryReminder::class, function (DiaryReminder $reminder) use ($notWritten) {
        return $reminder->trainings->pluck('id')->all() === [$notWritten->id];
    });
    Notification::assertNotSentTo($ashraf, DiaryReminder::class);
    Notification::assertNotSentTo($away, DiaryReminder::class);
});

test('no reminders on a Sunday or a holiday', function (string $day, bool $holiday) {
    $this->travelTo("$day 16:00:00");
    Notification::fake();
    if ($holiday) {
        Holiday::create(['date' => $day, 'name' => 'Test holiday']);
        WorkingDays::clearCache();
    }
    $teacher = User::factory()->create(['role' => Role::Teacher]);
    TrainingRecord::factory()->create(['teacher_id' => $teacher->id, 'started_on' => '2026-12-01']);

    $this->artisan('reminders:teachers')->expectsOutput('Not a working day. No reminders sent.')->assertSuccessful();

    Notification::assertNothingSent();
})->with([
    'Sunday' => ['2026-12-13', false],
    'holiday' => ['2026-12-09', true],
]);

test('the reminder email is queued and lists names and subjects only', function () {
    $teacher = User::factory()->create(['role' => Role::Teacher, 'name' => 'Fathima']);
    $training = TrainingRecord::factory()->create(['teacher_id' => $teacher->id]);
    $training->load('student');

    $reminder = new DiaryReminder(collect([$training]));
    $mail = $reminder->toMail($teacher);

    expect($reminder)->toBeInstanceOf(ShouldQueue::class)
        ->and($mail->subject)->toBe('1 diary still to write today')
        ->and(implode("\n", $mail->introLines))->toContain($training->student->name)
        ->and(implode("\n", $mail->introLines))->toContain('Arabic');
});

test('the nightly backup is off unless BACKUPS=true', function (string $job) {
    expect(config('portal.backups'))->toBeFalse()
        ->and(scheduledEvent($job)->filtersPass(app()))->toBeFalse();

    config(['portal.backups' => true]);

    expect(scheduledEvent($job)->filtersPass(app()))->toBeTrue();
})->with(['backup:clean', 'backup:run', 'backup:monitor']);

test('the teacher reminder can be switched off in .env', function () {
    config(['portal.teacher_reminders' => false]);

    expect(scheduledEvent('reminders:teachers')->filtersPass(app()))->toBeFalse();

    config(['portal.teacher_reminders' => true]);

    expect(scheduledEvent('reminders:teachers')->filtersPass(app()))->toBeTrue();
});

test('the nightly clean-up keeps 30 days of backups, then the last one of each month for a year', function () {
    $this->travelTo(Carbon\Carbon::parse('2027-06-15 01:30:00'));
    Storage::fake('backups');
    $disk = Storage::disk('backups');

    // A backup every night at 2 AM for the last 500 days.
    for ($day = 1; $day <= 500; $day++) {
        $disk->put('markaz-ihram/'.now()->subDays($day)->setTime(2, 0)->format('Y-m-d-H-i-s').'.zip', 'backup');
    }

    $this->artisan('backup:clean')->assertSuccessful();

    $left = collect($disk->files('markaz-ihram'))->map(fn (string $path) => basename($path, '.zip'))->sort()->values();
    $recent = $left->filter(fn (string $name) => $name >= '2027-05-16');
    $older = $left->diff($recent)->values();

    // Every night of the last 30 days is still there.
    expect($recent)->toHaveCount(30)
        // Before that, one backup per month: the last one made in that month.
        ->and($older->all())->toBe([
            '2026-05-31-02-00-00', '2026-06-30-02-00-00', '2026-07-31-02-00-00', '2026-08-31-02-00-00',
            '2026-09-30-02-00-00', '2026-10-31-02-00-00', '2026-11-30-02-00-00', '2026-12-31-02-00-00',
            '2027-01-31-02-00-00', '2027-02-28-02-00-00', '2027-03-31-02-00-00', '2027-04-30-02-00-00',
            '2027-05-15-02-00-00',
        ]);
});

/** An open counseling case with its next follow-up on $date. */
function caseFollowingUpOn(User $psychologist, ?string $date, array $extra = []): CounselingClient
{
    return CounselingClient::factory()->create([
        'psychologist_id' => $psychologist->id,
        'enrolled_on' => '2026-10-01',
        'next_followup_on' => $date,
        ...$extra,
    ]);
}

test('each psychologist is emailed their follow-ups due today and overdue, and nothing else', function () {
    $this->travelTo('2026-12-07 08:00:00'); // Monday
    Notification::fake();

    $anjali = User::factory()->psychologist()->create(['name' => 'Anjali']);
    $rahul = User::factory()->psychologist()->create(['name' => 'Rahul']);
    $away = User::factory()->psychologist()->create(['is_active' => false]);

    $today = caseFollowingUpOn($anjali, '2026-12-07');
    $lastWeek = caseFollowingUpOn($anjali, '2026-12-01');
    $lastMonth = caseFollowingUpOn($anjali, '2026-11-10');
    caseFollowingUpOn($anjali, '2026-12-08');                                   // tomorrow
    caseFollowingUpOn($anjali, null);                                           // no follow-up set
    caseFollowingUpOn($anjali, '2026-12-01', ['status' => CaseStatus::Closed]); // case closed
    caseFollowingUpOn($anjali, '2026-12-03')->delete();                         // deleted

    caseFollowingUpOn($rahul, '2026-12-09');                                    // only later ones
    caseFollowingUpOn($away, '2026-12-01');                                     // account switched off

    $this->artisan('reminders:psychologists')->expectsOutput('Reminded 1 psychologist.')->assertSuccessful();

    Notification::assertSentTo($anjali, FollowUpReminder::class, function (FollowUpReminder $reminder) use ($today, $lastWeek, $lastMonth) {
        return $reminder->dueToday->pluck('id')->all() === [$today->id]
            && $reminder->overdue->pluck('id')->all() === [$lastMonth->id, $lastWeek->id]; // oldest first
    });
    Notification::assertSentToTimes($anjali, FollowUpReminder::class, 1);
    Notification::assertNotSentTo($rahul, FollowUpReminder::class);
    Notification::assertNotSentTo($away, FollowUpReminder::class);
});

test('no follow-up reminders on a Sunday or a holiday', function (string $day, bool $holiday) {
    $this->travelTo("$day 08:00:00");
    Notification::fake();
    if ($holiday) {
        Holiday::create(['date' => $day, 'name' => 'Test holiday']);
        WorkingDays::clearCache();
    }
    caseFollowingUpOn(User::factory()->psychologist()->create(), $day);

    $this->artisan('reminders:psychologists')->expectsOutput('Not a working day. No reminders sent.')->assertSuccessful();

    Notification::assertNothingSent();
})->with([
    'Sunday' => ['2026-12-13', false],
    'holiday' => ['2026-12-09', true],
]);

test('the follow-up email is queued and shows file numbers and dates, never client names', function () {
    $anjali = User::factory()->psychologist()->create(['name' => 'Anjali']);
    $today = caseFollowingUpOn($anjali, '2026-12-07', ['name' => 'Meera Nair']);
    $late = caseFollowingUpOn($anjali, '2026-12-03', ['name' => 'Suresh Kumar']);

    $reminder = new FollowUpReminder(collect([$today]), collect([$late]));
    $mail = $reminder->toMail($anjali);
    $text = implode("\n", [...$mail->introLines, ...$mail->outroLines]);

    expect($reminder)->toBeInstanceOf(ShouldQueue::class)
        ->and($mail->subject)->toBe('1 follow-up due today, 1 overdue')
        ->and($text)->toContain('• '.$today->file_no)
        ->and($text)->toContain('• '.$late->file_no.' · was due 3 Dec 2026')
        ->and($text)->not->toContain('Meera')
        ->and($text)->not->toContain('Suresh')
        ->and($mail->actionUrl)->toEndWith('/counseling');
});

test('the follow-up email subject fits what is due', function (int $today, int $late, string $subject) {
    $psychologist = User::factory()->psychologist()->create();
    $make = fn (int $n, string $date) => Collection::times($n, fn () => caseFollowingUpOn($psychologist, $date));

    expect((new FollowUpReminder($make($today, '2026-12-07'), $make($late, '2026-12-01')))->subject())->toBe($subject);
})->with([
    'one today' => [1, 0, '1 follow-up due today'],
    'several today' => [3, 0, '3 follow-ups due today'],
    'only overdue' => [0, 2, '2 follow-ups overdue'],
    'both' => [2, 1, '2 follow-ups due today, 1 overdue'],
]);

test('a long overdue list is cut at 20 file numbers, with a count of the rest', function () {
    $psychologist = User::factory()->psychologist()->create();
    $overdue = collect(range(1, 23))->map(fn () => caseFollowingUpOn($psychologist, '2026-11-20'));

    $lines = (new FollowUpReminder(collect(), $overdue))->toMail($psychologist)->introLines;

    expect(collect($lines)->filter(fn (string $line) => str_starts_with($line, '• ')))->toHaveCount(20)
        ->and($lines)->toContain('…and 3 more.');
});

test('the psychologist reminder can be switched off in .env', function () {
    config(['portal.psychologist_reminders' => false]);

    expect(scheduledEvent('reminders:psychologists')->filtersPass(app()))->toBeFalse();

    config(['portal.psychologist_reminders' => true]);

    expect(scheduledEvent('reminders:psychologists')->filtersPass(app()))->toBeTrue();
});

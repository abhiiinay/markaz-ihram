<?php

namespace App\Notifications;

use App\Models\TrainingRecord;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Collection;

/**
 * The afternoon email to a remedial teacher: which diaries are still to write
 * today. Names, registration numbers and subjects only, never diary text.
 */
class DiaryReminder extends Notification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @param  Collection<int, TrainingRecord>  $trainings */
    public function __construct(public Collection $trainings) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [60, 300];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $count = $this->trainings->count();

        $mail = (new MailMessage)
            ->subject($count === 1 ? '1 diary still to write today' : "{$count} diaries still to write today")
            ->greeting('Hello '.$notifiable->name.',')
            ->line($count === 1
                ? 'This training has no diary entry for today yet:'
                : 'These trainings have no diary entry for today yet:');

        foreach ($this->trainings as $training) {
            $mail->line('• '.$training->student->name.' ('.$training->student->reg_no.') · '.$training->subject->label());
        }

        return $mail
            ->action('Open training', rtrim((string) config('portal.frontend_url'), '/').'/training')
            ->line('You are getting this because you are their remedial teacher.');
    }
}

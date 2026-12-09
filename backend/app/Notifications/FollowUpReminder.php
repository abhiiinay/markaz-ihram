<?php

namespace App\Notifications;

use App\Models\CounselingClient;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Collection;

/**
 * The morning email to a psychologist: follow-ups due today and any overdue.
 * File numbers and dates only. Client names and notes stay inside the portal,
 * because the email passes through mail servers and phones the portal does
 * not control.
 */
class FollowUpReminder extends Notification implements ShouldQueue
{
    use Queueable;

    /** The most file numbers listed per section; the rest are counted. */
    public const MAX_LISTED = 20;

    public int $tries = 3;

    /**
     * @param  Collection<int, CounselingClient>  $dueToday
     * @param  Collection<int, CounselingClient>  $overdue  oldest first
     */
    public function __construct(public Collection $dueToday, public Collection $overdue) {}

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

    public function subject(): string
    {
        $today = $this->dueToday->count();
        $late = $this->overdue->count();

        return match (true) {
            $today > 0 && $late > 0 => $this->followUps($today).' due today, '.$late.' overdue',
            $today > 0 => $this->followUps($today).' due today',
            default => $this->followUps($late).' overdue',
        };
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)
            ->subject($this->subject())
            ->greeting('Good morning '.$notifiable->name.',');

        if ($this->dueToday->isNotEmpty()) {
            $mail->line('**Due today**');
            $this->listFiles($mail, $this->dueToday, fn (CounselingClient $client) => '• '.$client->file_no);
        }

        if ($this->overdue->isNotEmpty()) {
            $mail->line('**Overdue**');
            $this->listFiles($mail, $this->overdue, fn (CounselingClient $client) => '• '.$client->file_no
                .' · was due '.$client->next_followup_on->format('j M Y'));
        }

        return $mail
            ->action('Open counseling', rtrim((string) config('portal.frontend_url'), '/').'/counseling')
            ->line('Client names are left out of this email to keep counseling private. Sign in to see them.')
            ->line('You are getting this because these clients are assigned to you.');
    }

    /** @param  Collection<int, CounselingClient>  $clients */
    private function listFiles(MailMessage $mail, Collection $clients, callable $line): void
    {
        foreach ($clients->take(self::MAX_LISTED) as $client) {
            $mail->line($line($client));
        }

        if ($clients->count() > self::MAX_LISTED) {
            $mail->line('…and '.($clients->count() - self::MAX_LISTED).' more.');
        }
    }

    private function followUps(int $count): string
    {
        return $count === 1 ? '1 follow-up' : "{$count} follow-ups";
    }
}

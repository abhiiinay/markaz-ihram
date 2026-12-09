<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;

/**
 * The password email: a forgotten password, or a new staff member choosing
 * their first one. It goes through the queue, so a slow or broken mail server
 * never holds up the save that sent it. The link itself is set up in
 * AppServiceProvider (ResetPassword::createUrlUsing), which this keeps.
 */
class QueuedResetPassword extends ResetPassword implements ShouldQueue
{
    use Queueable;

    /** If the mail server is down, try again a few times before giving up. */
    public int $tries = 3;

    /**
     * Seconds to wait before the second and third tries.
     *
     * @return list<int>
     */
    public function backoff(): array
    {
        return [60, 300];
    }
}

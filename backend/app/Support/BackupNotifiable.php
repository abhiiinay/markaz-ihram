<?php

namespace App\Support;

use App\Enums\Role;
use App\Models\User;
use Spatie\Backup\Notifications\Notifiable;

/**
 * Who hears about backup problems: every active admin with an email address.
 * If there is none (a fresh install), the BACKUP_NOTIFICATION_EMAIL address.
 */
class BackupNotifiable extends Notifiable
{
    /** @return string|array<int, string> */
    public function routeNotificationForMail(): string|array
    {
        $admins = User::query()
            ->where('role', Role::Admin)
            ->where('is_active', true)
            ->whereNotNull('email')
            ->orderBy('id')
            ->pluck('email')
            ->all();

        return $admins !== [] ? $admins : parent::routeNotificationForMail();
    }
}

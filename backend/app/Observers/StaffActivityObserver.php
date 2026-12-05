<?php

namespace App\Observers;

/**
 * Logs every change to a staff account. Passwords are never logged, only that
 * one was changed; login times are left out (logins have their own lines).
 */
class StaffActivityObserver extends RecordsActivity
{
    protected string $log = 'staff';

    protected array $visible = [
        'name', 'email', 'phone', 'gender', 'role', 'is_active', 'designation', 'rci_crr_no',
    ];

    protected array $ignored = ['last_login_at', 'remember_token', 'email_verified_at'];

    protected array $ownEvents = ['password' => 'password_changed'];

    protected function ownLog(string $field): string
    {
        return 'auth';
    }
}

<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\User;

/** Only the admin reads the activity log; nobody can change it. */
class ActivityPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role === Role::Admin;
    }
}

<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Staff accounts are managed by the admin only.
 * Checks on a single record answer 404, so staff IDs cannot be probed.
 */
class UserPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role === Role::Admin;
    }

    public function create(User $user): bool
    {
        return $user->role === Role::Admin;
    }

    public function view(User $user, User $staff): Response
    {
        return $user->role === Role::Admin
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    public function update(User $user, User $staff): Response
    {
        return $this->view($user, $staff);
    }

    public function changeStatus(User $user, User $staff): Response
    {
        if ($user->role !== Role::Admin) {
            return Response::denyAsNotFound();
        }

        return $user->is($staff)
            ? Response::deny('You cannot deactivate your own account.')
            : Response::allow();
    }

    public function delete(User $user, User $staff): Response
    {
        if ($user->role !== Role::Admin) {
            return Response::denyAsNotFound();
        }

        return $user->is($staff)
            ? Response::deny('You cannot delete your own account.')
            : Response::allow();
    }

    public function sendPasswordReset(User $user, User $staff): Response
    {
        return $this->view($user, $staff);
    }

    /** A photo is shown to the admin and to its owner only. */
    public function viewPhoto(User $user, User $staff): Response
    {
        return $user->role === Role::Admin || $user->is($staff)
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    /** Photos are managed by the admin together with the rest of the account. */
    public function managePhoto(User $user, User $staff): Response
    {
        return $this->view($user, $staff);
    }
}

<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\TrainingRecord;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Training records: the admin sees all, a teacher their own, a psychologist none.
 * A single record outside the user's scope answers 404.
 */
class TrainingRecordPolicy
{
    public function viewAny(User $user): bool
    {
        return in_array($user->role, [Role::Admin, Role::Teacher], true);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function view(User $user, TrainingRecord $training): Response
    {
        return $user->role === Role::Admin || ($user->role === Role::Teacher && $training->teacher_id === $user->id)
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    public function update(User $user, TrainingRecord $training): Response
    {
        return $this->view($user, $training);
    }

    /** Only the admin can take a completed record back to in progress. */
    public function reopen(User $user, TrainingRecord $training): Response
    {
        $seen = $this->view($user, $training);

        return $seen->denied() || $user->role === Role::Admin
            ? $seen
            : Response::deny('Only the admin can reopen a completed training record.');
    }
}

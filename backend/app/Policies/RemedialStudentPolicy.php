<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\RemedialStudent;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/** Remedial students: the admin sees all of them, a teacher only their own, a psychologist none. */
class RemedialStudentPolicy
{
    public function view(User $user, RemedialStudent $student): Response
    {
        return $user->role === Role::Admin || ($user->role === Role::Teacher && $student->teacher_id === $user->id)
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    public function reassign(User $user, RemedialStudent $student): bool
    {
        return $user->role === Role::Admin;
    }
}

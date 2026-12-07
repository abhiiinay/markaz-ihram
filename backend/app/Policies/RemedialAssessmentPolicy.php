<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\RemedialAssessment;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Assessments follow their student: the admin sees all, a teacher the assessments
 * of their own students, a psychologist none. A single record outside the user's scope answers 404.
 */
class RemedialAssessmentPolicy
{
    public function viewAny(User $user): bool
    {
        return in_array($user->role, [Role::Admin, Role::Teacher], true);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function view(User $user, RemedialAssessment $assessment): Response
    {
        return $user->role === Role::Admin
            || ($user->role === Role::Teacher && $assessment->student->teacher_id === $user->id)
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    public function update(User $user, RemedialAssessment $assessment): Response
    {
        return $this->view($user, $assessment);
    }
}

<?php

namespace App\Enums;

/** The signature lines of the paper training record. */
enum SignatureSlot: string
{
    case Remediator = 'remediator';
    case Parent = 'parent';
    case ChiefRemediator = 'chief_remediator';
    case Coordinator = 'coordinator';
    case HeadOfDepartment = 'head_of_department';

    public function label(): string
    {
        return match ($this) {
            self::Remediator => 'therapist/remediator',
            self::Parent => 'parent',
            self::ChiefRemediator => 'chief remediator',
            self::Coordinator => 'coordinator',
            self::HeadOfDepartment => 'head of the department',
        };
    }

    /** The supervising authorities sign through the admin; the teacher and the parent sign on the teacher's device. */
    public function adminOnly(): bool
    {
        return in_array($this, [self::ChiefRemediator, self::Coordinator, self::HeadOfDepartment], true);
    }
}

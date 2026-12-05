<?php

namespace App\Enums;

/** A counseling case is Active until the psychologist closes it. */
enum CaseStatus: string
{
    case Active = 'active';
    case Closed = 'closed';
}

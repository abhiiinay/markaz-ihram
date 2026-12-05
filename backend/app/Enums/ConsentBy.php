<?php

namespace App\Enums;

/** Who gave consent for counseling: the client, or a guardian for a client under 18. */
enum ConsentBy: string
{
    case Self = 'self';
    case Guardian = 'guardian';
}

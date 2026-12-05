<?php

namespace App\Enums;

enum MaritalStatus: string
{
    case Unmarried = 'unmarried';
    case Married = 'married';
    case Separated = 'separated';
    case Divorced = 'divorced';
    case Widowed = 'widowed';
}

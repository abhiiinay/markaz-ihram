<?php

namespace App\Enums;

enum Role: string
{
    case Admin = 'admin';
    case Psychologist = 'psychologist';
    case Teacher = 'teacher';
}
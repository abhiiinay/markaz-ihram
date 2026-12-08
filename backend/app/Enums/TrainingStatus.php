<?php

namespace App\Enums;

enum TrainingStatus: string
{
    case InProgress = 'in_progress';
    case Review = 'review';
    case Completed = 'completed';
    case Discontinued = 'discontinued';
}

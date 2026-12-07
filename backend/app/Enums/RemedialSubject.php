<?php

namespace App\Enums;

/** What the assessment form tests, and what a training record can be for. */
enum RemedialSubject: string
{
    case Arabic = 'arabic';
    case Malayalam = 'malayalam';
    case English = 'english';
    case Arithmetic = 'arithmetic';

    public function label(): string
    {
        return ucfirst($this->value);
    }

    /** Arithmetic has one box on the paper form; the languages have reading, copy writing and writing. */
    public function isLanguage(): bool
    {
        return $this !== self::Arithmetic;
    }
}

<?php

namespace App\Support;

/**
 * The family tree (genogram) from page 2 of the paper form, stored as:
 *
 *   father:       {name, age, deceased} | null
 *   mother:       {name, age, deceased} | null
 *   children:     [{name, age, gender, deceased, is_client}]  the client and their brothers
 *                                                             and sisters, oldest first
 *   spouse:       {name, age, gender, deceased} | null        only for a client who is or was married
 *   own_children: [{name, age, gender, deceased}]             the client's own children, oldest first
 *   notes:        string | null                               anyone or anything the boxes do not cover
 *
 * gender is male, female or null; the client's box takes the client's own name and gender.
 */
class FamilyTree
{
    /** Marital statuses that show a spouse and the client's own children. */
    public const EVER_MARRIED = ['married', 'separated', 'divorced', 'widowed'];

    /**
     * Trims the tree to what was filled in, or null when nothing was.
     * The spouse and own children are kept only for a client who is or was married;
     * a widowed client's spouse is always marked as having died.
     */
    public static function normalize(?array $tree, ?string $maritalStatus): ?array
    {
        if ($tree === null) {
            return null;
        }

        $everMarried = in_array($maritalStatus, self::EVER_MARRIED, true);

        $children = [];
        foreach ($tree['children'] ?? [] as $child) {
            if (self::bool($child['is_client'] ?? false)) {
                $children[] = ['name' => null, 'age' => null, 'gender' => null, 'deceased' => false, 'is_client' => true];
            } elseif ($sibling = self::person($child, withGender: true)) {
                $children[] = [...$sibling, 'is_client' => false];
            }
        }

        $spouse = $everMarried ? self::person($tree['spouse'] ?? null, withGender: true) : null;
        if ($spouse && $maritalStatus === 'widowed') {
            $spouse['deceased'] = true;
        }

        $ownChildren = [];
        if ($everMarried) {
            foreach ($tree['own_children'] ?? [] as $child) {
                if ($kid = self::person($child, withGender: true)) {
                    $ownChildren[] = $kid;
                }
            }
        }

        $normalized = [
            'father' => self::person($tree['father'] ?? null),
            'mother' => self::person($tree['mother'] ?? null),
            'children' => $children,
            'spouse' => $spouse,
            'own_children' => $ownChildren,
            'notes' => trim((string) ($tree['notes'] ?? '')) ?: null,
        ];

        $hasSiblings = count(array_filter($children, fn ($c) => ! $c['is_client'])) > 0;

        return $normalized['father'] || $normalized['mother'] || $hasSiblings || $spouse || $ownChildren || $normalized['notes']
            ? $normalized
            : null;
    }

    /** The tree with every key present, also for trees saved before spouse, gender and deceased existed. */
    public static function forResponse(?array $tree): ?array
    {
        if ($tree === null) {
            return null;
        }

        $fill = fn (?array $p, bool $withGender = false) => $p === null ? null : [
            'name' => $p['name'] ?? null,
            'age' => $p['age'] ?? null,
            ...($withGender ? ['gender' => $p['gender'] ?? null] : []),
            'deceased' => (bool) ($p['deceased'] ?? false),
        ];

        return [
            'father' => $fill($tree['father'] ?? null),
            'mother' => $fill($tree['mother'] ?? null),
            'children' => array_map(
                fn ($c) => [...$fill($c, true), 'is_client' => (bool) ($c['is_client'] ?? false)],
                $tree['children'] ?? [],
            ),
            'spouse' => $fill($tree['spouse'] ?? null, true),
            'own_children' => array_map(fn ($c) => $fill($c, true), $tree['own_children'] ?? []),
            'notes' => $tree['notes'] ?? null,
        ];
    }

    /** A person with something filled in, or null for an empty box. */
    private static function person(?array $p, bool $withGender = false): ?array
    {
        if ($p === null) {
            return null;
        }

        $name = trim((string) ($p['name'] ?? ''));
        $age = isset($p['age']) && $p['age'] !== '' ? (int) $p['age'] : null;
        $gender = $withGender && in_array($p['gender'] ?? null, ['male', 'female'], true) ? $p['gender'] : null;
        $deceased = self::bool($p['deceased'] ?? false);

        if ($name === '' && $age === null && $gender === null && ! $deceased) {
            return null;
        }

        return [
            'name' => $name === '' ? null : $name,
            'age' => $age,
            ...($withGender ? ['gender' => $gender] : []),
            'deceased' => $deceased,
        ];
    }

    private static function bool(mixed $value): bool
    {
        return filter_var($value, FILTER_VALIDATE_BOOLEAN);
    }
}

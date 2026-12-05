<?php

namespace App\Support;

/**
 * The family tree drawn on page 2 of the paper form, stored as:
 *
 *   father:   {name, age} | null
 *   mother:   {name, age} | null
 *   children: [{name, age, is_client}]   the client and their brothers and sisters, oldest first
 *   notes:    string | null              anyone or anything the boxes do not cover
 *
 * The client's own box keeps no name: the client's name is shown there.
 */
class FamilyTree
{
    /** Trims the tree to what was filled in, or null when nothing was. */
    public static function normalize(?array $tree): ?array
    {
        if ($tree === null) {
            return null;
        }

        $person = function (?array $p): ?array {
            $name = trim((string) ($p['name'] ?? ''));
            $age = isset($p['age']) && $p['age'] !== '' ? (int) $p['age'] : null;

            return $name === '' && $age === null ? null : ['name' => $name === '' ? null : $name, 'age' => $age];
        };

        $children = [];
        foreach ($tree['children'] ?? [] as $child) {
            if (filter_var($child['is_client'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                $children[] = ['name' => null, 'age' => null, 'is_client' => true];

                continue;
            }
            if ($sibling = $person($child)) {
                $children[] = [...$sibling, 'is_client' => false];
            }
        }

        $normalized = [
            'father' => $person($tree['father'] ?? null),
            'mother' => $person($tree['mother'] ?? null),
            'children' => $children,
            'notes' => trim((string) ($tree['notes'] ?? '')) ?: null,
        ];

        $hasSiblings = count(array_filter($children, fn ($c) => ! $c['is_client'])) > 0;

        return $normalized['father'] || $normalized['mother'] || $hasSiblings || $normalized['notes']
            ? $normalized
            : null;
    }
}

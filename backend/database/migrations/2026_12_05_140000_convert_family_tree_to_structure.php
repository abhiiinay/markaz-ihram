<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

/**
 * The family tree changes from free text to a drawn tree (see App\Support\FamilyTree).
 * Text already typed into it is kept as the tree's notes. The column stays encrypted text.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('counseling_clients')->whereNotNull('family_tree')->orderBy('id')->each(function ($row) {
            $text = Crypt::decryptString($row->family_tree);
            $decoded = json_decode($text, true);

            if (is_array($decoded) && array_key_exists('children', $decoded)) {
                return; // already a tree
            }

            $tree = [
                'father' => null,
                'mother' => null,
                'children' => [['name' => null, 'age' => null, 'is_client' => true]],
                'notes' => $text,
            ];

            DB::table('counseling_clients')->where('id', $row->id)
                ->update(['family_tree' => Crypt::encryptString(json_encode($tree))]);
        });
    }

    public function down(): void
    {
        // Back to text: keep the notes, and list the people on one line each.
        DB::table('counseling_clients')->whereNotNull('family_tree')->orderBy('id')->each(function ($row) {
            $tree = json_decode(Crypt::decryptString($row->family_tree), true);
            if (! is_array($tree)) {
                return;
            }

            $lines = [];
            foreach (['father' => 'Father', 'mother' => 'Mother'] as $key => $label) {
                if (! empty($tree[$key])) {
                    $lines[] = trim($label.': '.($tree[$key]['name'] ?? '').' '.($tree[$key]['age'] ?? ''));
                }
            }
            foreach ($tree['children'] ?? [] as $child) {
                if (! $child['is_client']) {
                    $lines[] = trim('Sibling: '.($child['name'] ?? '').' '.($child['age'] ?? ''));
                }
            }
            if (! empty($tree['notes'])) {
                $lines[] = $tree['notes'];
            }

            DB::table('counseling_clients')->where('id', $row->id)
                ->update(['family_tree' => Crypt::encryptString(implode("\n", $lines))]);
        });
    }
};

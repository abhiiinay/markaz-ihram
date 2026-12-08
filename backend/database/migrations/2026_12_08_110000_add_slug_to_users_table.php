<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('slug', 120)->nullable()->unique()->after('name');
        });

        $used = [];
        $users = DB::table('users')->select('id', 'name')->orderBy('id')->get();
        foreach ($users as $user) {
            $base = Str::slug((string) $user->name) ?: 'staff';
            $slug = $base;
            $n = 2;
            while (in_array($slug, $used, true)) {
                $slug = "{$base}-{$n}";
                $n++;
            }
            $used[] = $slug;
            DB::table('users')->where('id', $user->id)->update(['slug' => $slug]);
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['slug']);
            $table->dropColumn('slug');
        });
    }
};


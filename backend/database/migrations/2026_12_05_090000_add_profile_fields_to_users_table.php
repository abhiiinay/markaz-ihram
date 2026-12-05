<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Kept on the private disk; served only through an authenticated route.
            $table->string('photo_path')->nullable()->after('phone');
            // Lists of small entries, always read and written as a whole.
            $table->json('qualifications')->nullable()->after('photo_path'); // [{degree, institution, year}]
            $table->json('work_history')->nullable()->after('qualifications'); // [{organisation, role, from_year, to_year|null}]
            $table->json('languages')->nullable()->after('work_history'); // ["Malayalam", "English"]
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['photo_path', 'qualifications', 'work_history', 'languages']);
        });
    }
};

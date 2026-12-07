<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('training_records', function (Blueprint $table) {
            $table->text('discontinued_reason')->nullable()->after('completed_at');
            $table->timestamp('discontinued_at')->nullable()->after('discontinued_reason');
        });
    }

    public function down(): void
    {
        Schema::table('training_records', function (Blueprint $table) {
            $table->dropColumn(['discontinued_reason', 'discontinued_at']);
        });
    }
};


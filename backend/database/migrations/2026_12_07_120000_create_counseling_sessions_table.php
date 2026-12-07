<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Counseling sessions: Day 1 is the first session after the client is
 * enrolled, then Day 2, Day 3 ... at each follow-up. Each session says when
 * the next follow-up is, or that the case is closed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('counseling_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_id')->constrained('counseling_clients');
            $table->unsignedSmallInteger('day_no'); // Day 1, Day 2, ... in date order
            $table->date('held_on');
            $table->text('notes'); // encrypted
            $table->date('next_followup_on')->nullable();
            $table->boolean('closes_case')->default(false);
            $table->foreignId('created_by')->constrained('users'); // who wrote it
            $table->foreignId('updated_by')->constrained('users');
            $table->timestamps();

            $table->unique(['client_id', 'day_no']);
            $table->index(['client_id', 'held_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('counseling_sessions');
    }
};

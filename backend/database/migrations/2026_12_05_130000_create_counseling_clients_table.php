<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Counseling clients, with the fields of the paper "case history" form in its order.
 * Long clinical answers (pages 2 to 4) are stored encrypted, so they are text columns.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('counseling_clients', function (Blueprint $table) {
            $table->id();
            $table->string('file_no', 20)->unique(); // CN-2026-0001, the paper's "Reg. No"
            $table->foreignId('psychologist_id')->constrained('users');
            $table->string('status', 10)->default('active');
            $table->date('enrolled_on'); // the paper's "Date"
            $table->date('last_activity_on'); // enrolment date, later the latest session date
            $table->date('next_followup_on')->nullable()->index();
            $table->unsignedSmallInteger('sessions_count')->default(0);

            // Page 1: personal and family details
            $table->string('name', 150)->index();
            $table->string('gender', 10);
            $table->unsignedTinyInteger('age');
            $table->string('informant_name', 150)->nullable();
            $table->string('address', 500)->nullable();
            $table->string('phone', 10)->index();
            $table->string('marital_status', 20)->nullable();
            $table->string('religion', 50)->nullable();
            $table->string('education', 150)->nullable();
            $table->string('occupation', 150)->nullable();
            $table->unsignedInteger('family_income')->nullable(); // rupees a month
            $table->unsignedTinyInteger('family_size')->nullable();
            $table->unsignedTinyInteger('adults')->nullable();
            $table->unsignedTinyInteger('children')->nullable();

            // Pages 2 to 4: case history, encrypted
            $table->text('family_tree')->nullable();
            $table->text('family_mental_illness_history')->nullable();
            $table->text('client_report');
            $table->text('past_illness')->nullable();
            $table->text('substance_abuse_history')->nullable();
            $table->text('premorbid_personality')->nullable();
            $table->text('mental_status_examination')->nullable();
            $table->text('insight')->nullable();
            $table->text('informant_report')->nullable();
            $table->text('diagnostic_formulation')->nullable();
            $table->text('therapeutic_plan')->nullable();
            $table->string('referred_to')->nullable();

            // Consent, recorded once at enrolment
            $table->string('consent_by', 10);
            $table->string('consent_name', 150);
            $table->timestamp('consent_at');

            $table->foreignId('created_by')->constrained('users');
            $table->foreignId('updated_by')->constrained('users');
            $table->timestamps();
            $table->softDeletes();

            $table->index(['psychologist_id', 'status', 'last_activity_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('counseling_clients');
    }
};

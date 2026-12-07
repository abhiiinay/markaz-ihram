<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The remedial programme, in the order of its paper forms:
 * a student, an assessment (with one result row per subject), then a training
 * record for each subject marked "needs remedial", with its diary and signatures.
 * Long answers about a child are stored encrypted, so they are text columns.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('remedial_students', function (Blueprint $table) {
            $table->id();
            $table->string('reg_no', 20)->unique(); // RM-2026-0001
            $table->foreignId('teacher_id')->constrained('users');

            $table->string('name', 150)->index();
            $table->string('gender', 10);
            $table->unsignedTinyInteger('age');
            $table->date('dob')->nullable();
            $table->string('education', 150)->nullable();
            $table->string('place', 150)->nullable();
            $table->string('guardian_name', 150); // "Father/Guardian"
            $table->string('informant_name', 150)->nullable();
            $table->string('address', 500)->nullable();
            $table->string('phone', 10)->index();
            $table->string('whatsapp_no', 10)->nullable();
            $table->string('email', 150)->nullable();

            // Parent or guardian consent, recorded once, when the student is registered
            $table->string('consent_name', 150);
            $table->timestamp('consent_at');

            $table->foreignId('created_by')->constrained('users');
            $table->foreignId('updated_by')->constrained('users');
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('remedial_assessments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->constrained('remedial_students');
            $table->date('assessed_on')->index(); // "Dates of Interview"
            $table->foreignId('assessed_by')->constrained('users');
            $table->text('developmental_history')->nullable();
            $table->text('impression')->nullable();
            $table->text('language_for_remedial')->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->foreignId('updated_by')->constrained('users');
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('remedial_assessment_results', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assessment_id')->constrained('remedial_assessments')->cascadeOnDelete();
            $table->string('subject', 12);
            $table->boolean('needs_remedial')->default(false);
            $table->text('reading')->nullable();
            $table->text('copy_writing')->nullable();
            $table->text('writing')->nullable();
            $table->text('current_status')->nullable(); // arithmetic keeps its one box here
            $table->timestamps();

            $table->unique(['assessment_id', 'subject']);
            $table->index(['subject', 'needs_remedial']);
        });

        Schema::create('training_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->constrained('remedial_students');
            $table->foreignId('assessment_id')->constrained('remedial_assessments');
            $table->string('subject', 12);
            $table->foreignId('teacher_id')->constrained('users'); // the paper's "Consultant" and "Remediator"
            $table->date('started_on'); // "Date of Admission"
            $table->string('status', 12)->default('in_progress');
            $table->timestamp('completed_at')->nullable();

            $table->text('diagnosis')->nullable();
            $table->text('complaints_at_registration')->nullable();
            $table->text('baseline_reading')->nullable();
            $table->text('baseline_copying')->nullable();
            $table->text('baseline_writing')->nullable();
            $table->text('baseline_notes')->nullable(); // arithmetic's single box
            $table->text('therapies_administered')->nullable();
            $table->text('improvements')->nullable();
            $table->text('final_reading')->nullable();
            $table->text('final_copying')->nullable();
            $table->text('final_writing')->nullable();
            $table->text('final_notes')->nullable();
            $table->text('remarks')->nullable();
            $table->text('parent_feedback')->nullable();

            $table->foreignId('created_by')->constrained('users');
            $table->foreignId('updated_by')->constrained('users');
            $table->timestamps();
            $table->softDeletes();

            // One training record for each subject an assessment marked "needs remedial"
            $table->unique(['assessment_id', 'subject']);
            $table->index(['teacher_id', 'status']);
        });

        Schema::create('training_days', function (Blueprint $table) {
            $table->id();
            $table->foreignId('training_record_id')->constrained('training_records')->cascadeOnDelete();
            $table->unsignedSmallInteger('day_no');
            $table->date('entry_date'); // free: the teacher picks the date of each session
            $table->text('note')->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->foreignId('updated_by')->constrained('users');
            $table->timestamps();

            $table->unique(['training_record_id', 'day_no']);
        });

        Schema::create('training_signatures', function (Blueprint $table) {
            $table->id();
            $table->foreignId('training_record_id')->constrained('training_records')->cascadeOnDelete();
            $table->string('slot', 20);
            $table->string('signer_name', 150);
            $table->string('image_path'); // a PNG on the private disk
            $table->timestamp('signed_at');
            $table->foreignId('signed_by')->constrained('users');
            $table->timestamps();

            $table->unique(['training_record_id', 'slot']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('training_signatures');
        Schema::dropIfExists('training_days');
        Schema::dropIfExists('training_records');
        Schema::dropIfExists('remedial_assessment_results');
        Schema::dropIfExists('remedial_assessments');
        Schema::dropIfExists('remedial_students');
    }
};

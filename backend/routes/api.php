<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\CounselingClientController;
use App\Http\Controllers\CounselingSessionController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DeleteController;
use App\Http\Controllers\ExportController;
use App\Http\Controllers\HolidayController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PasswordResetController;
use App\Http\Controllers\PrintLogController;
use App\Http\Controllers\RemedialAssessmentController;
use App\Http\Controllers\SearchController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\TrainingDayController;
use App\Http\Controllers\TrainingRecordController;
use App\Http\Controllers\TrainingSignatureController;
use App\Http\Controllers\StaffController;
use App\Models\CounselingClient;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingRecord;
use App\Models\User;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\ActivityController;
use App\Http\Controllers\ProfileController;
use App\Models\Activity;


// Public: login and password reset (5 attempts a minute per email and IP)
Route::middleware('throttle:login')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/forgot-password', [PasswordResetController::class, 'sendLink']);
    Route::post('/reset-password', [PasswordResetController::class, 'reset']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/dashboard', [DashboardController::class, 'show']);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/search', [SearchController::class, 'index']);
    Route::get('/exports/{type}', [ExportController::class, 'show'])
        ->whereIn('type', ['counseling-clients', 'remedial-students', 'training-records']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::get('/me/session', [ProfileController::class, 'session']);
    Route::put('/me/password', [ProfileController::class, 'updatePassword'])->middleware('throttle:6,1');

    // Activity log (admin only; see ActivityPolicy)
    Route::get('/activity', [ActivityController::class, 'index'])->can('viewAny', Activity::class);

    // Staff accounts (admin only; see UserPolicy)
    Route::get('/users', [StaffController::class, 'index'])->can('viewAny', User::class);
    Route::post('/users', [StaffController::class, 'store'])->can('create', User::class);
    Route::get('/users/counts', [StaffController::class, 'counts'])->can('viewAny', User::class);
    Route::get('/users/{user}', [StaffController::class, 'show'])->can('view', 'user');
    Route::put('/users/{user}', [StaffController::class, 'update'])->can('update', 'user');
    Route::patch('/users/{user}', [StaffController::class, 'update'])->can('update', 'user');
    Route::patch('/users/{user}/status', [StaffController::class, 'updateStatus'])->can('changeStatus', 'user');
    Route::delete('/users/{user}', [StaffController::class, 'destroy'])->can('delete', 'user');
    Route::get('/users/{user}/photo', [StaffController::class, 'photo'])->can('viewPhoto', 'user');
    Route::post('/users/{user}/photo', [StaffController::class, 'storePhoto'])->can('managePhoto', 'user');
    Route::delete('/users/{user}/photo', [StaffController::class, 'destroyPhoto'])->can('managePhoto', 'user');
    Route::post('/users/{user}/password-reset', [StaffController::class, 'sendPasswordReset'])->can('sendPasswordReset', 'user');

    // Counseling clients (admin: all; psychologist: own; see CounselingClientPolicy)
    Route::get('/counseling/clients', [CounselingClientController::class, 'index'])->can('viewAny', CounselingClient::class);
    Route::post('/counseling/clients', [CounselingClientController::class, 'store'])->can('create', CounselingClient::class);
    Route::get('/counseling/clients/{client}', [CounselingClientController::class, 'show'])->can('view', 'client');
    Route::put('/counseling/clients/{client}', [CounselingClientController::class, 'update'])->can('update', 'client');
    Route::patch('/counseling/clients/{client}/status', [CounselingClientController::class, 'updateStatus'])->can('update', 'client');
    Route::patch('/counseling/clients/{client}/followup', [CounselingClientController::class, 'rescheduleFollowup'])->can('update', 'client');
    Route::delete('/counseling/clients/{client}', [DeleteController::class, 'destroyClient']);
    Route::post('/counseling/clients/{client}/printed', [PrintLogController::class, 'counseling'])->can('view', 'client');

    // Counseling sessions: Day 1 after enrolment, then each follow-up (see CounselingSessionPolicy)
    Route::get('/counseling/followups/upcoming', [CounselingSessionController::class, 'upcoming'])->can('viewAny', CounselingClient::class);
    Route::get('/counseling/clients/{client}/sessions', [CounselingSessionController::class, 'index'])->can('view', 'client');
    Route::post('/counseling/clients/{client}/sessions', [CounselingSessionController::class, 'store'])->can('update', 'client');
    Route::put('/counseling/sessions/{session}', [CounselingSessionController::class, 'update'])->can('update', 'session');

    // Remedial: assessments, then training records for the subjects marked "needs remedial".
    // The admin sees everything, a teacher their own students (see the Remedial* and Training* policies).
    Route::get('/remedial/students/{student}', [RemedialAssessmentController::class, 'student'])->can('view', 'student');
    Route::patch('/remedial/students/{student}/assign', [RemedialAssessmentController::class, 'assign'])->can('reassign', 'student');
    Route::delete('/remedial/students/{student}', [DeleteController::class, 'destroyStudent']);
    Route::get('/remedial/assessments', [RemedialAssessmentController::class, 'index'])->can('viewAny', RemedialAssessment::class);
    Route::post('/remedial/assessments', [RemedialAssessmentController::class, 'store'])->can('create', RemedialAssessment::class);
    Route::get('/remedial/assessments/{assessment}', [RemedialAssessmentController::class, 'show'])->can('view', 'assessment');
    Route::put('/remedial/assessments/{assessment}', [RemedialAssessmentController::class, 'update'])->can('update', 'assessment');

    // Before /remedial/training/{training}, so "queue" is not read as a record ID.
    Route::get('/remedial/training/queue', [TrainingRecordController::class, 'queue'])->can('viewAny', TrainingRecord::class);
    Route::get('/remedial/training', [TrainingRecordController::class, 'index'])->can('viewAny', TrainingRecord::class);
    Route::post('/remedial/training', [TrainingRecordController::class, 'store'])->can('create', TrainingRecord::class);
    Route::get('/remedial/training/{training}', [TrainingRecordController::class, 'show'])->can('view', 'training');
    Route::put('/remedial/training/{training}', [TrainingRecordController::class, 'update'])->can('update', 'training');
    Route::post('/remedial/training/{training}/printed', [PrintLogController::class, 'training'])->can('view', 'training');
    Route::post('/remedial/training/{training}/complete', [TrainingRecordController::class, 'complete'])->can('update', 'training');
    Route::post('/remedial/training/{training}/reopen', [TrainingRecordController::class, 'reopen'])->can('reopen', 'training');
    Route::patch('/remedial/training/{training}/status', [TrainingRecordController::class, 'updateStatus'])->can('update', 'training');
    Route::delete('/remedial/training/{training}', [DeleteController::class, 'destroyTraining']);

    // Deleted records (admin only; checked in DeleteController)
    Route::get('/deleted', [DeleteController::class, 'index']);
    Route::post('/deleted/{type}/{id}/restore', [DeleteController::class, 'restore'])
        ->whereIn('type', ['counseling-clients', 'remedial-students', 'training-records', 'staff-accounts']);

    // Settings & holidays (admin only; checked in controllers)
    Route::get('/settings', [SettingsController::class, 'show']);
    Route::put('/settings', [SettingsController::class, 'update']);
    Route::get('/holidays', [HolidayController::class, 'index']);
    Route::post('/holidays', [HolidayController::class, 'store']);
    Route::delete('/holidays/{holiday}', [HolidayController::class, 'destroy']);
    Route::post('/remedial/training/{training}/days', [TrainingDayController::class, 'store'])->can('update', 'training');
    Route::put('/remedial/training/{training}/days/{day}', [TrainingDayController::class, 'update'])->whereNumber('day')->can('update', 'training');
    Route::get('/remedial/training/{training}/signatures/{slot}', [TrainingSignatureController::class, 'show'])->can('view', 'training');
    Route::post('/remedial/training/{training}/signatures/{slot}', [TrainingSignatureController::class, 'store'])->can('update', 'training');
    Route::delete('/remedial/training/{training}/signatures/{slot}', [TrainingSignatureController::class, 'destroy'])->can('update', 'training');
});

<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\PasswordResetController;
use App\Http\Controllers\StaffController;
use App\Models\User;
use Illuminate\Support\Facades\Route;

// Public: login and password reset (5 attempts a minute per email and IP)
Route::middleware('throttle:login')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/forgot-password', [PasswordResetController::class, 'sendLink']);
    Route::post('/reset-password', [PasswordResetController::class, 'reset']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);

    // Staff accounts (admin only; see UserPolicy)
    Route::get('/users', [StaffController::class, 'index'])->can('viewAny', User::class);
    Route::post('/users', [StaffController::class, 'store'])->can('create', User::class);
    Route::get('/users/{user}', [StaffController::class, 'show'])->can('view', 'user');
    Route::put('/users/{user}', [StaffController::class, 'update'])->can('update', 'user');
    Route::patch('/users/{user}/status', [StaffController::class, 'updateStatus'])->can('changeStatus', 'user');
    Route::get('/users/{user}/photo', [StaffController::class, 'photo'])->can('viewPhoto', 'user');
    Route::post('/users/{user}/photo', [StaffController::class, 'storePhoto'])->can('managePhoto', 'user');
    Route::delete('/users/{user}/photo', [StaffController::class, 'destroyPhoto'])->can('managePhoto', 'user');
    Route::post('/users/{user}/password-reset', [StaffController::class, 'sendPasswordReset'])->can('sendPasswordReset', 'user');
});

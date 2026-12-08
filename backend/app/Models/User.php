<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use App\Observers\StaffActivityObserver;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;

#[Fillable(['name', 'email', 'password', 'phone', 'gender', 'role', 'is_active', 'designation', 'rci_crr_no', 'qualifications', 'work_history', 'languages'])]
#[Hidden(['password', 'remember_token'])]
#[ObservedBy([StaffActivityObserver::class])]

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, SoftDeletes;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'role' => \App\Enums\Role::class,
            'gender' => \App\Enums\Gender::class,
            'qualifications' => 'array',
            'work_history' => 'array',
            'languages' => 'array',
        ];
    }
}

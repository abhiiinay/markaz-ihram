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
use App\Notifications\QueuedResetPassword;
use App\Observers\StaffActivityObserver;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Support\Str;

#[Fillable(['name', 'email', 'password', 'phone', 'address', 'gender', 'dob', 'role', 'is_active', 'designation', 'rci_crr_no', 'qualifications', 'work_history', 'languages'])]
#[Hidden(['password', 'remember_token'])]
#[ObservedBy([StaffActivityObserver::class])]

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, SoftDeletes;

    protected static function booted(): void
    {
        static::saving(function (User $user): void {
            if (! $user->slug || $user->isDirty('name')) {
                $base = Str::slug((string) $user->name) ?: 'staff';
                $slug = $base;
                $suffix = 2;

                while (static::withTrashed()
                    ->where('slug', $slug)
                    ->when($user->exists, fn ($q) => $q->where('id', '!=', $user->id))
                    ->exists()) {
                    $slug = "{$base}-{$suffix}";
                    $suffix++;
                }

                $user->slug = $slug;
            }
        });
    }

    /**
     * Password emails (forgotten password, or a new account's first password)
     * are sent from the queue. Run `php artisan queue:work` to send them.
     */
    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        $this->notify(new QueuedResetPassword($token));
    }

    public function resolveRouteBinding($value, $field = null): ?self
    {
        if (ctype_digit((string) $value)) {
            return $this->where('id', (int) $value)->first();
        }

        return $this->where('slug', (string) $value)->first();
    }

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
            'dob' => 'date',
            'qualifications' => 'array',
            'work_history' => 'array',
            'languages' => 'array',
        ];
    }
}

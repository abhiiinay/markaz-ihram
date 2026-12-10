<?php

namespace App\Console\Commands;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

/**
 * The first admin on a new server: the admin then adds everyone else from
 * Staff. Asks for the password without showing it; nothing is printed or logged.
 */
#[Signature('portal:create-admin {--name= : Full name} {--email= : Work email}')]
#[Description('Create an admin account, for the first sign-in on a new server')]
class CreateAdmin extends Command
{
    public function handle(): int
    {
        $name = trim((string) ($this->option('name') ?: $this->ask('Full name')));
        $email = strtolower(trim((string) ($this->option('email') ?: $this->ask('Work email'))));

        $details = Validator::make(['name' => $name, 'email' => $email], [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
        ]);
        if ($details->fails()) {
            $this->error($details->errors()->first());

            return self::FAILURE;
        }

        $password = (string) $this->secret('Password (at least 10 characters)');
        $again = (string) $this->secret('Type the password again');

        $check = Validator::make(['password' => $password, 'password_confirmation' => $again], [
            'password' => ['required', 'string', 'min:10', 'confirmed'],
        ]);
        if ($check->fails()) {
            $this->error($check->errors()->first());

            return self::FAILURE;
        }

        User::create([
            'name' => $name,
            'email' => $email,
            'password' => $password,
            'role' => Role::Admin,
            'is_active' => true,
        ]);

        $this->info("Admin account created for {$name}. Sign in at ".rtrim((string) config('portal.frontend_url'), '/').'/login');

        return self::SUCCESS;
    }
}

[README.md](https://github.com/user-attachments/files/35906753/README.md)
# Markaz IHRAM Programme Portal

A web-based staff portal for managing the Counseling and Remedial
programmes at Markaz IHRAM. The project is structured as a Laravel REST
API with a React single-page application.

> **Development status:** This repository is a work in progress. The
> current codebase includes authentication, password-reset flows,
> role-aware navigation, and the admin staff-management module. The
> Counseling and Remedial screens are currently placeholders; the
> complete programme workflows described below are planned scope, not
> yet fully implemented.

## Tech stack

### Front end

-   React 19
-   TypeScript and Vite
-   React Router
-   TanStack Query and TanStack Table
-   Axios
-   React Hook Form and Zod
-   Tailwind CSS and shadcn/ui components
-   Vitest and Testing Library

### Back end

-   PHP 8.3+
-   Laravel 13
-   Laravel Sanctum for cookie-based SPA authentication
-   MySQL 8 for production (SQLite is configured by default for local
    development)
-   Pest for backend tests

## Project structure

``` text
markaz-ihram-develop/
├── backend/        # Laravel application, API, database and tests
│   ├── app/
│   ├── database/
│   ├── routes/
│   └── tests/
└── frontend/       # React + TypeScript application
    ├── public/
    └── src/
        ├── components/
        ├── features/
        ├── layouts/
        ├── lib/
        └── pages/
```

## Current functionality

-   Staff login and logout using Laravel Sanctum session cookies.
-   Forgot-password and reset-password flows.
-   Three staff roles: `admin`, `psychologist`, and `teacher`.
-   Admin staff management:
    -   List and search staff accounts.
    -   Filter staff by role and active status.
    -   Create and update staff profiles.
    -   Activate and deactivate staff accounts.
    -   Manage staff profile photos.
    -   Send password-reset links.
-   Role-aware route protection in the React application.
-   Backend authorization policies and feature tests for staff-account
    access.

## Planned programme modules

The wider product scope includes the following modules. These are
documented as planned functionality and should not be assumed to be
available in the current build.

### Counseling

-   Client enrolment and client records.
-   Follow-up sessions and case status management.
-   Upcoming and overdue follow-up views.
-   Client file printing and Excel export.

### Remedial

-   Student enrolment and 15-day programme tracking.
-   Daily attendance, activities and progress updates.
-   Automatic missed-day detection and late-update handling.
-   Admin missed-update grid and programme completion summaries.

### Administration

-   Role-scoped dashboards and reporting.
-   Settings, holidays and activity history.
-   Scheduled reminders and encrypted daily backups.

## Prerequisites

Install the following before setting up the project:

-   PHP 8.3 or newer
-   Composer
-   Node.js and npm
-   A database supported by Laravel (SQLite for the default local
    configuration; MySQL 8 is intended for production)

PHP extensions required by Laravel should also be enabled in your PHP
installation.

## Local setup

Open two terminals from the repository root.

### 1. Set up the Laravel backend

``` bash
cd backend

composer install

# Create the local environment file
cp .env.example .env

# Generate the application key
php artisan key:generate

# Run database migrations
php artisan migrate

# Start the Laravel development server
php artisan serve
```

The backend will be available at `http://127.0.0.1:8000`.

The supplied `.env.example` uses SQLite by default. Ensure the
configured SQLite database file exists and is writable before running
migrations. To use MySQL locally, update the `DB_*` values in
`backend/.env` and create the database first.

### 2. Set up the React frontend

In a second terminal:

``` bash
cd frontend

npm install
npm run dev
```

Vite runs at `http://localhost:5173`. Its development server proxies
`/api` and `/sanctum` requests to the Laravel server at
`http://127.0.0.1:8000` (configured in `frontend/vite.config.ts`).

Keep both development servers running while working locally.

## Local login account

The database seeder currently creates a development admin account:

``` text
Email:    admin@markaz.test
Password: change-me-123
```

To create the account, run:

``` bash
cd backend
php artisan db:seed
```

**Development only:** change this password immediately if you use the
account in a shared environment. Never use seeded credentials in
production.

## Useful commands

### Backend

Run the test suite:

``` bash
cd backend
php artisan test
```

Run code formatting:

``` bash
cd backend
./vendor/bin/pint
```

### Frontend

Start the development server:

``` bash
cd frontend
npm run dev
```

Create a production build (the Vite configuration outputs the build into
`backend/public/spa`):

``` bash
cd frontend
npm run build
```

Run frontend tests:

``` bash
cd frontend
npm test
```

Run lint checks:

``` bash
cd frontend
npm run lint
```

Preview a Vite build:

``` bash
cd frontend
npm run preview
```

## Authentication and security notes

-   The frontend uses Axios with credentials and XSRF support.
-   Sanctum cookie-based authentication is used; authentication tokens
    are not stored in browser local storage.
-   The frontend and API are designed to share an origin in production.
    The Vite proxy provides the corresponding local development setup.
-   Backend policies enforce access to protected staff endpoints.
    Front-end route guards are a user-interface convenience and are not
    a replacement for server-side authorization.
-   Keep `.env` files and application secrets out of version control.
-   Use HTTPS and production-safe environment settings when deploying.

## API overview

The current API routes are defined in `backend/routes/api.php`.

  ----------------------------------------------------------------------------------
  Method                  Endpoint                           Purpose
  ----------------------- ---------------------------------- -----------------------
  POST                    `/api/login`                       Sign in

  POST                    `/api/logout`                      Sign out

  GET                     `/api/me`                          Get the authenticated
                                                             user

  POST                    `/api/forgot-password`             Request a
                                                             password-reset link

  POST                    `/api/reset-password`              Reset a password

  GET                     `/api/users`                       List staff (admin only)

  POST                    `/api/users`                       Create a staff account
                                                             (admin only)

  GET                     `/api/users/{id}`                  View a staff account
                                                             (admin only)

  PUT                     `/api/users/{id}`                  Update a staff account
                                                             (admin only)

  PATCH                   `/api/users/{id}/status`           Activate or deactivate
                                                             staff (admin only)

  GET/POST/DELETE         `/api/users/{id}/photo`            View, upload or delete
                                                             a staff photo (policy
                                                             protected)

  POST                    `/api/users/{id}/password-reset`   Send a staff
                                                             password-reset link
                                                             (admin only)
  ----------------------------------------------------------------------------------

The API also uses `GET /sanctum/csrf-cookie` to initialise the CSRF
cookie before authentication requests.

## Development conventions

-   Keep API responses consistent with the existing Laravel resource
    pattern.
-   Use snake_case for database columns and API fields.
-   Keep authorization checks in Laravel policies and enforce them
    server-side.
-   Add backend feature tests for authorization and validation
    behaviour.
-   Add frontend component or page tests for user-facing flows.
-   Do not use real client, student or counseling information in local
    development or test data.

## Deployment

The intended production arrangement is a single VPS running Nginx,
PHP-FPM, Laravel, and MySQL. The React production build is served by
Laravel from the same domain so Sanctum SPA cookie authentication can
work without a cross-origin API setup.

Production deployment should be completed only after configuring the
production `.env`, database, HTTPS, mail, queue worker, scheduler, file
storage, and backups. Do not deploy the development seed credentials.

## Project specification

The accompanying developer specification describes the target product
scope, role permissions, data model, API plan, security requirements,
deployment approach, and delivery milestones. Some details---especially
the exact fields for the Counseling and Remedial forms---are provisional
and must be confirmed against the client's paper forms before
implementation.

## License

No project-specific open-source license is currently declared. Contact
the project owner before reusing or distributing this code.

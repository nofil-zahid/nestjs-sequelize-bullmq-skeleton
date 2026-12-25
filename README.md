# NestJS Backend Foundation

A modular NestJS and TypeScript backend foundation for APIs that need authentication, role-based access control, health checks, background jobs, Redis, validation, structured errors, logging, testing, and Docker-based local infrastructure.

This repository is intended to be forked as a starting point for a real service. It includes working example modules rather than a domain-specific product implementation.

## Features

- JWT authentication with sign-up, sign-in, refresh, sign-out, profile, email verification, password reset, invitations, and account settings
- HttpOnly access and refresh cookies with bearer-token support
- Role-based authorization for `ADMIN`, `MANAGER`, and `USER` roles
- Sequelize-backed PostgreSQL users and authentication tokens with migrations and seeders
- User management with role and blocked-status filtering, searching, pagination, and Zod validation
- SMTP email delivery with development logging when SMTP is not configured
- Authenticated in-memory job enqueueing, status lookup, progress reporting, and retries
- Health endpoint covering application, database, in-memory job data, and Redis status
- Global request logging, response formatting, exception handling, cookie parsing, and Zod validation
- Environment variables validated at startup
- Unit tests, end-to-end tests, coverage reporting, ESLint, Prettier, and Husky
- Docker Compose services for the API, PostgreSQL, and Redis

## Technology

| Area | Choice |
| --- | --- |
| Runtime | Node.js 22 |
| Framework | NestJS 11 |
| Language | TypeScript 5 |
| Authentication | Passport, JWT, bcryptjs |
| Database | PostgreSQL 16 / Sequelize / sequelize-typescript |
| Email | Nodemailer |
| Validation | Zod |
| Cache | Redis 7 / ioredis |
| Tests | Jest, Supertest |
| Local infrastructure | Docker Compose |

## Requirements

- Node.js 22 or later
- npm
- Docker Desktop and Docker Compose for containerized infrastructure
- GNU Make for the `make` commands

## Getting started

### Local Node.js setup

```bash
make setup
make dev
```

The API is available at `http://localhost:5000/api` when the generated `.env` uses port `5000`.

If you do not use Make:

```bash
cp .env.example .env
npm install
npm run start:dev
```

### Docker Compose setup

```bash
make setup
make docker:up
```

Useful Docker commands:

```bash
make docker:ps       # Show service status
make docker:logs     # Follow service logs
make docker:db       # Start only PostgreSQL and Redis
make docker:down     # Stop containers and networks
make docker:clean    # Stop containers and delete volumes
```

## Configuration

Copy `.env.example` to `.env` before starting the application. The supported variables are:

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `5000` | HTTP port; `.env.example` sets it to `5000` |
| `JWT_SECRET` | development fallback | Signing secret; set a long random value outside local development |
| `JWT_EXPIRES_IN` | `15m` | Access token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | Refresh token lifetime |
| `JWT_INVITATION_EXPIRES_IN` | `7d` | Invitation token lifetime |
| `JWT_RESET_EXPIRES_IN` | `1h` | Password reset token lifetime |
| `JWT_VERIFICATION_EXPIRES_IN` | `24h` | Email verification token lifetime |
| `AUTH_COOKIE_ACCESS_NAME` | `app_access` | HttpOnly access cookie name |
| `AUTH_COOKIE_REFRESH_NAME` | `app_refresh` | HttpOnly refresh cookie name |
| `DATABASE_URL` | empty | Optional PostgreSQL connection URL |
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PORT` | `5432` | PostgreSQL port |
| `DB_USERNAME` | `postgres` | PostgreSQL username |
| `DB_PASSWORD` | `password` | PostgreSQL password |
| `DB_NAME` | `your_db_name` | PostgreSQL database name |
| `DB_DEFAULT_SCHEMA` | `public` | PostgreSQL schema |
| `DB_SSL` | `false` | Enable PostgreSQL SSL |
| `DB_TEST_NAME` | empty | Optional PostgreSQL test database name |
| `FRONTEND_URL` | `http://localhost:3000` | Base URL used in emailed links |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed browser origins |
| `SMTP_HOST` | empty | SMTP server host |
| `SMTP_PORT` | `587` | SMTP server port |
| `SMTP_SECURE` | `false` | Use a secure SMTP connection |
| `SMTP_USER` | empty | SMTP username |
| `SMTP_PASS` | empty | SMTP password |
| `EMAIL_FROM` | `noreply@example.com` | Sender address |
| `ADMIN_EMAIL` | `admin@example.com` | Production/development admin seed email |
| `ADMIN_PASSWORD` | `ChangeMe123!` | Production/development admin seed password |
| `ADMIN_FULL_NAME` | `System Administrator` | Admin seed display name |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection URL |

Do not commit `.env` or production secrets. The application validates these values during startup.

## API overview

All routes use the `/api` prefix.

| Method | Route | Access |
| --- | --- | --- |
| `GET` | `/` | Public service metadata |
| `GET` | `/health` | Public health information |
| `POST` | `/auth/sign-up` | Public |
| `POST` | `/auth/verify-email` | Public |
| `POST` | `/auth/sign-in` | Public |
| `POST` | `/auth/refresh` | Public |
| `POST` | `/auth/sign-out` | Public |
| `POST` | `/auth/forgot-password` | Public |
| `POST` | `/auth/reset-password` | Public |
| `POST` | `/auth/set-password` | Public |
| `POST` | `/auth/resend-verification` | Public |
| `POST` | `/auth/resend-invite` | Public |
| `GET` | `/auth/validate-token` | Public |
| `GET` | `/auth/profile` | Authenticated |
| `PATCH` | `/auth/profile` | Authenticated |
| `POST` | `/auth/change-password` | Authenticated |
| `POST` | `/auth/invite` | Admin |
| `POST` | `/users` | Admin |
| `GET` | `/users` | Admin or manager |
| `GET` | `/users/:id` | Authenticated, including non-admin users |
| `PATCH` | `/users/:id` | Admin |
| `DELETE` | `/users/:id` | Admin |
| `POST` | `/jobs` | Bearer token |
| `GET` | `/jobs` | Bearer token |
| `GET` | `/jobs/:id` | Bearer token |

Send authenticated requests with:

```http
Authorization: Bearer <access-token>
```

The development/admin seed uses `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_FULL_NAME` from `.env` (defaults: `admin@example.com` / `ChangeMe123!`). The demo user is `user@example.com` / `User123!`. Change or remove these credentials before exposing an environment outside local development.

## Development commands

| Command | Purpose |
| --- | --- |
| `make help` | List Make targets |
| `make dev` | Run the API in watch mode |
| `make build` | Build the production bundle |
| `make start:prod` | Build and run the production bundle |
| `make lint` | Run ESLint with auto-fix |
| `make format` | Format source and test files |
| `make test` | Run unit tests |
| `make test:e2e` | Run end-to-end tests |
| `make test:cov` | Run tests with coverage |
| `make clean` | Remove `dist` and `coverage` |
| `make clean:all` | Also remove `node_modules` |

The equivalent npm commands are available in `package.json`.

Database migration and seeding commands are also available:

```bash
npm run db:create
npm run db:migrate
npm run db:seed
npm run db:migrate:status
npm run db:reset
```

## Production considerations

The Dockerfile uses a multi-stage Node.js 22 Alpine build and runs the compiled API as the non-root `node` user:

```bash
docker build -t nestjs-sequelize-bullmq-skeleton .
docker run --env-file .env -p 5000:5000 nestjs-sequelize-bullmq-skeleton
```

Before deploying, make sure to:

1. Set a strong, unique `JWT_SECRET` and production `NODE_ENV`.
2. Restrict CORS to the actual frontend origins.
3. Put TLS termination, rate limiting, secret management, and log collection in the deployment platform or reverse proxy.
4. Configure SMTP and frontend/auth cookie settings for the deployed domain.
5. Run migrations and seed only the intended production data.
6. Replace the timer-based job processor with a durable queue and separate worker process if jobs must survive restarts or scale horizontally.
7. Protect the health endpoint and service metadata if their operational details should not be public.

PostgreSQL is included in Docker Compose for local infrastructure. Users and authentication tokens are persisted through Sequelize migrations and models, while the current timer-based jobs remain in-memory and are not durable across restarts. Redis is connected for cache/status integration.

## Project structure

```text
src
├───common
│   ├───constants
│   ├───decorators
│   ├───exceptions
│   ├───filters
│   ├───guards
│   ├───interceptors
│   ├───middleware
│   ├───pipes
│   ├───types
│   └───utils
├───config
├───database
│   ├───config
│   ├───migrations
│   ├───models
│   ├───seeders
│   └───utils
├───health
├───jobs
│   ├───dto
│   └───types
├───lib
│   └───redis
├───modules
│   ├───auth
│   │   ├───dto
│   │   ├───strategies
│   │   └───types
│   ├───mail
│   └───users
│       ├───dto
│       └───types
└───redis

test
├───e2e
└───unit

scripts
└───sequelize.js
```

# NestJS Backend Foundation

A modular NestJS and TypeScript backend foundation for APIs that need authentication, role-based access control, health checks, background jobs, Redis, validation, structured errors, logging, testing, and Docker-based local infrastructure.

This repository is intended to be forked as a starting point for a real service. It includes working example modules rather than a domain-specific product implementation.

## Features

- JWT authentication with register, login, refresh-token, and profile endpoints
- Role-based authorization for `ADMIN`, `MANAGER`, and `USER` roles
- User management with filtering, searching, pagination, and validation
- Authenticated job enqueueing, status lookup, progress reporting, and retries
- Health endpoint covering application, in-memory data, and Redis status
- Global request logging, response formatting, exception handling, and Zod validation
- Configurable environment variables validated at startup
- Unit tests, end-to-end tests, coverage reporting, ESLint, Prettier, and Husky
- Docker Compose services for the API, PostgreSQL, and Redis

## Technology

| Area | Choice |
| --- | --- |
| Runtime | Node.js 22 |
| Framework | NestJS 11 |
| Language | TypeScript 5 |
| Authentication | Passport, JWT, bcryptjs |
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
| `JWT_EXPIRES_IN` | `1d` | JWT lifetime, such as `15m` or `1d` |
| `DATABASE_URL` | empty | Reserved database connection setting |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection URL |
| `REDIS_HOST` | `localhost` | Redis host fallback |
| `REDIS_PORT` | `6379` | Redis port fallback |

Do not commit `.env` or production secrets. The application validates these values during startup.

## API overview

All routes use the `/api` prefix.

| Method | Route | Access |
| --- | --- | --- |
| `GET` | `/` | Public service metadata |
| `GET` | `/health` | Public health information |
| `POST` | `/auth/register` | Public |
| `POST` | `/auth/login` | Public |
| `POST` | `/auth/refresh` | Public |
| `GET` | `/auth/profile` | Bearer token |
| `POST` | `/users` | Admin |
| `GET` | `/users` | Admin or manager |
| `GET` | `/users/:id` | Authenticated |
| `PATCH` | `/users/:id` | Admin |
| `DELETE` | `/users/:id` | Admin |
| `POST` | `/jobs` | Bearer token |
| `GET` | `/jobs` | Bearer token |
| `GET` | `/jobs/:id` | Bearer token |

Send authenticated requests with:

```http
Authorization: Bearer <access-token>
```

The development seed includes `admin@example.com` / `Admin123!` and `user@example.com` / `User123!`. Change or remove these credentials before exposing an environment outside local development.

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

## Production considerations

The Dockerfile uses a multi-stage Node.js 22 Alpine build and runs the compiled API as the non-root `node` user:

```bash
docker build -t nestjs-sequelize-bullmq-skeleton .
docker run --env-file .env -p 5000:5000 nestjs-sequelize-bullmq-skeleton
```

Before deploying, make sure to:

1. Set a strong, unique `JWT_SECRET` and production `NODE_ENV`.
2. Restrict CORS to the actual frontend origins. The current default allows `http://localhost:5000`.
3. Put TLS termination, rate limiting, secret management, and log collection in the deployment platform or reverse proxy.
4. Replace the in-memory `DatabaseService` with a persistent PostgreSQL repository and add migrations.
5. Replace the timer-based job processor with a durable queue and separate worker process if jobs must survive restarts or scale horizontally.
6. Protect the health endpoint and service metadata if their operational details should not be public.

PostgreSQL is included in Docker Compose for local infrastructure, but the current application stores users and jobs in memory. Redis is connected for cache/status integration; it does not make the in-memory records durable.

## Project structure

```text
src
├───common
│   ├───constants
│   ├───decorators
│   ├───exceptions
│   ├───filters
│   ├───guards
│   ├───interceptor
│   ├───interceptors
│   ├───middleware
│   ├───pipes
│   └───types
├───config
├───database
├───health
├───jobs
│   ├───dto
│   ├───processors
│   ├───queues
│   ├───types
│   └───workers
├───lib
│   ├───axios
│   └───redis
├───modules
│   ├───auth
│   │   ├───dto
│   │   ├───strategies
│   │   └───types
│   └───users
│       ├───dto
│       └───types
├───redis
└───shared
    ├───types
    └───utils
```

# Node Express Mongoose Template

A TypeScript REST API template built with Node.js, Express, MongoDB/Mongoose, Redis, Zod, Pino, Jest, and Supertest. It includes authentication, rate limiting, response caching, structured error responses, health checks, and Docker support.

## Features

- Express 5 REST API with TypeScript
- MongoDB and Mongoose models
- Redis-backed rate limiting and response caching
- JWT authentication stored in an HTTP-only cookie
- Argon2 password hashing
- Zod request and environment validation
- Helmet, CORS, Pino HTTP logging, and cookie parsing
- JSON success and error response conventions
- Jest and Supertest test suite
- Development, build, and Docker workflows

## Tech Stack

- [Node.js](https://nodejs.org/) and [Express](https://expressjs.com/)
- [TypeScript](https://www.typescriptlang.org/)
- [MongoDB](https://www.mongodb.com/) and [Mongoose](https://mongoosejs.com/)
- [Redis](https://redis.io/)
- [Zod](https://zod.dev/)
- [Pino](https://getpino.io/)
- [pnpm](https://pnpm.io/)
- [Jest](https://jestjs.io/) and [Supertest](https://github.com/ladjs/supertest)
- [Docker](https://www.docker.com/) and Docker Compose

## Prerequisites

- Node.js 26 or newer when using the provided Dockerfile
- Node.js 20 or newer for local development
- pnpm 12 or newer
- MongoDB
- Redis

## Getting Started

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure the environment

Copy the example file:

```bash
cp .env.example .env
```

Update `.env` with values for your environment:

```dotenv
# Server
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:3000
LOG_LEVEL=debug

# Authentication
JWT_SECRET=replace-with-at-least-32-random-characters

# Services
MONGODB_URI=mongodb://localhost:27017/node-template
REDIS_URL=redis://localhost:6379
```

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | HTTP port. Defaults to `3000`. |
| `NODE_ENV` | No | `development`, `test`, or `production`. Defaults to `development`. |
| `CLIENT_URL` | Yes | Comma-separated allowed browser origins. |
| `LOG_LEVEL` | No | Pino level: `fatal`, `error`, `warn`, `info`, `debug`, `trace`, or `silent`. |
| `JWT_SECRET` | Yes | Secret used for JWT signing and verification. Minimum 32 characters. |
| `MONGODB_URI` | Yes | MongoDB connection URI using `mongodb://` or `mongodb+srv://`. |
| `REDIS_URL` | Yes | Redis connection URI using `redis://` or `rediss://`. |

In production, every `CLIENT_URL` must use HTTPS and `REDIS_URL` should use TLS.

Generate a suitable JWT secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Start MongoDB and Redis

Start local services manually, or use the Docker Compose stack described below.

### 4. Run the API

Development mode:

```bash
pnpm dev
```

The API will be available at `http://localhost:5000` unless `PORT` is changed.

Production build and start:

```bash
pnpm build
pnpm start
```

## Docker

Docker Compose starts the API, MongoDB, Redis, and Mongonaut.

Create a `.env` file with the Compose credentials:

```dotenv
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:3000
JWT_SECRET=replace-with-at-least-32-random-characters
LOG_LEVEL=debug

MONGO_INITDB_ROOT_USERNAME=replace-user
MONGO_INITDB_ROOT_PASSWORD=replace-with-a-strong-random-password
MONGONAUT_AUTH_SECRET=replace-with-a-random-secret
```

Compose supplies `MONGODB_URI` and `REDIS_URL` to the API automatically. Start the stack:

```bash
docker compose up --build
```

Exposed services:

| Service | Address |
| --- | --- |
| API | `http://localhost:5000` |
| MongoDB | `localhost:27018` |
| Redis | `localhost:6002` |
| Mongonaut | `http://localhost:8082` |

Stop the stack:

```bash
docker compose down
```

Add `-v` to remove the MongoDB, Redis, and Mongonaut volumes.

## API

All endpoints are prefixed with `/api`.

### Health

| Method | Path | Authentication | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Returns database and Redis readiness information. |

Example:

```bash
curl http://localhost:5000/api/health
```

### Authentication

| Method | Path | Authentication | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/create` | No | Creates an account. |
| `POST` | `/api/auth/login` | No | Logs in and sets an HTTP-only `token` cookie. |
| `POST` | `/api/auth/logout` | Cookie | Clears the authentication cookie. |
| `GET` | `/api/auth/me` | Cookie | Returns the current authenticated user. |

Create account:

```bash
curl -X POST http://localhost:5000/api/auth/create \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"StrongPassword1"}'
```

Login:

```bash
curl -c cookies.txt -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"StrongPassword1"}'
```

Get the current user:

```bash
curl -b cookies.txt http://localhost:5000/api/auth/me
```

Passwords must be 8–128 characters and include an uppercase letter, lowercase letter, and number.

### Todos

Todo routes require the authentication cookie.

| Method | Path | Authentication | Description |
| --- | --- | --- | --- |
| `POST` | `/api/todo/create` | Cookie | Creates a todo. |
| `GET` | `/api/todo/getAll` | Cookie | Lists todos. |

Create a todo:

```bash
curl -b cookies.txt -X POST http://localhost:5000/api/todo/create \
  -H "Content-Type: application/json" \
  -d '{"title":"Ship README","description":"Document the REST API"}'
```

List todos:

```bash
curl -b cookies.txt http://localhost:5000/api/todo/getAll
```

Todo titles must contain 3–150 characters. Descriptions must contain 3–250 characters.

## Response Format

Successful endpoints generally use:

```json
{
  "success": true,
  "data": {}
}
```

The logout and some todo responses may use endpoint-specific shapes documented by their controllers.

Errors use:

```json
{
  "success": false,
  "error": {
    "code": "BAD_REQUEST",
    "message": "Validation Failed"
  }
}
```

Common status codes include `400`, `401`, `403`, `404`, `409`, `429`, `503`, and `500`.

## Testing

Run the Jest suite:

```bash
pnpm test
```

Run tests in watch mode:

```bash
pnpm test -- --watch
```

Tests use mocks and isolated setup where external MongoDB or Redis services are not required. See [jest.config.ts](./jest.config.ts) and [jest.setup.ts](./jest.setup.ts).

## Scripts

| Script | Description |
| --- | --- |
| `pnpm dev` | Run the API with `tsx` watch mode and pretty Pino output. |
| `pnpm build` | Build `src/server.ts` into `dist/server.js`. |
| `pnpm start` | Start the built application. |
| `pnpm test` | Run the Jest test suite. |

## Project Structure

```text
src/
├── app.ts                 # Express application setup
├── server.ts              # Server startup and lifecycle
├── config/                # Environment, CORS, Helmet, MongoDB, Redis
├── modules/
│   ├── auth/              # Authentication routes, schema, service, model
│   ├── health/            # Readiness endpoint
│   └── todo/              # Todo routes, schema, service, model
├── routes/                # Top-level API route registration
├── shared/
│   ├── middleware/        # Auth, cache, rate limiting, error handling
│   ├── types/             # Shared API and middleware types
│   └── utils/             # Logging, lifecycle, and error utilities
└── types/                 # Express type extensions
```

## License

This repository is published with the `ISC` license declared in [package.json](./package.json).

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Structure

This is a mono-repository for the Layer 2 AI Initiative training labs. The main application is located in the `fullstack-onlineshop/` directory:

```
layer2-demo-apps/
├── fullstack-onlineshop/     - Main e-commerce application
│   ├── docker/               - Docker configurations
│   │   └── development/      - Local development database
│   ├── onlineshopapi/        - Spring Boot backend
│   ├── onlineshopui/         - Angular frontend
│   └── docs/                 - Project documentation
└── .claude/                  - Claude Code configuration and skills
```

## Project Overview

This is a fullstack e-commerce application with:
- **Backend**: Spring Boot 4.0.6 API (`onlineshopapi/`)
- **Frontend**: Angular 21 SPA (`onlineshopui/`)
- **Database**: PostgreSQL 18

The application supports two user roles (Customer and Administrator) with features including product catalog, shopping cart, order management, and admin product CRUD operations.

## Quick Start

Start all services in order:

```bash
# 1. Start database (from repo root)
cd docker/development && docker-compose up -d && cd ../..

# 2. Start backend (from repo root, in new terminal)
cd fullstack-onlineshop/onlineshopapi && mvn spring-boot:run -Dspring-boot.run.profiles=local

# 3. Start frontend (from repo root, in new terminal)
cd fullstack-onlineshop/onlineshopui && npm install && npm start
```

Services will be available at:
- **Frontend**: http://localhost:4200
- **Backend API**: http://localhost:3000/api
- **Swagger UI**: http://localhost:3000/api/swagger-ui/index.html

Login with seeded test user: `admin@onlineshop.com` / `password`

## Development Setup

### Prerequisites
- Java 21 (backend)
- Node.js 24+ (frontend)
- Maven (backend build)
- Docker & Docker Compose (database)

### Database Setup

Start PostgreSQL database:
```bash
cd docker/development
docker-compose up -d
```

Database credentials (local):
- Host: localhost:5433 (mapped from container's 5432)
- Database: shopdb
- User: shopuser
- Password: shoppassword
- Schema: onlineshop

Flyway migrations run automatically on startup and create the schema and seed mock data.

**Seeded test users** (created by V1.1 migration):

| Email                  | Role       | Password   |
|------------------------|------------|------------|
| `admin@onlineshop.com` | `ADMIN`    | `password` |
| `john.doe@email.com`   | `CUSTOMER` | `password` |
| `jane.smith@email.com` | `CUSTOMER` | `password` |

### Backend (onlineshopapi)

**Run locally:**
```bash
cd onlineshopapi
mvn spring-boot:run -Dspring-boot.run.profiles=local
```

The API runs on `http://localhost:3000/api` (note the `/api` context path).

**Build:**
```bash
mvn clean install
```

**Run tests:**
```bash
mvn test
```

**Run a single test class:**
```bash
mvn test -Dtest=ProductControllerTest
```

**Run a single test method:**
```bash
mvn test -Dtest=ProductControllerTest#shouldReturnAllProducts
```

Tests use **Testcontainers** for integration tests, which automatically spins up PostgreSQL containers. Docker must be running for integration tests to pass.

**Test structure:**
- `src/test/java/.../controller/` - Controller layer tests (using `@WebMvcTest`)
- `src/test/java/.../integration/` - Integration tests (using Testcontainers)
- `src/test/java/.../unit/` - Unit tests for business logic

**Environment variables required:**
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` - Database connection
- `CORS_ALLOWED_ORIGINS` - Allowed CORS origins (comma-separated)
- `JWT_SECRET` - Secret key for JWT token generation

For local development, use the `local` profile which has these pre-configured in `application-local.yml`.

**Alternative: IntelliJ Run Configurations**

Predefined run configurations are available in the `.run/` folder:
- `api:local` - Runs with `-Dspring.profiles.active=local`

### Frontend (onlineshopui)

**Install dependencies:**
```bash
cd onlineshopui
npm install
```

**Run development server (with real API):**
```bash
npm start
# or
ng serve
```

Runs on `http://localhost:4200/`

**Run with mock backend:**
```bash
npm run start:mock
# or
ng serve --configuration mock
```

**Build:**
```bash
npm run build
```

**Run tests:**
```bash
npm test
# or
ng test
```

Frontend tests use **Vitest** as the test runner.

**Lint:**
```bash
npm run lint
```

**Format code:**
```bash
npm run format
```

## Gotchas

- **Database port mapping**: PostgreSQL runs on container port 5432 but is mapped to **host port 5433** to avoid conflicts. Use `localhost:5433` when connecting from host machine.
- **API context path**: Backend runs with `/api` context path. All endpoints are `http://localhost:3000/api/*`, not `http://localhost:3000/*`.
- **Testcontainers on first run**: Integration tests download PostgreSQL Docker image on first execution (~100MB). Ensure Docker is running and be patient on first test run.
- **Lombok annotation processing**: IntelliJ users must enable annotation processing (`Settings > Build > Compiler > Annotation Processors > Enable annotation processing`) or Lombok-generated code will show errors.
- **Frontend mock mode**: Uses Mock Service Worker (MSW) with different base URL. If switching between mock and real API, clear browser cache/localStorage to avoid stale auth tokens.

## Architecture

For detailed architectural constraints and design decisions, see [ARCHITECTURE.md](fullstack-onlineshop/docs/ARCHITECTURE.md).

### Backend Structure

```
onlineshopapi/src/main/java/msg/onlineshopapi/
├── config/          - Application configuration (OpenAPI, CORS)
├── controller/      - REST API endpoints
├── dto/             - Data Transfer Objects
│   └── mapper/      - Entity-DTO mappers
├── exception/       - Custom exceptions and handlers
├── model/           - JPA entities
├── repository/      - Spring Data JPA repositories
├── security/        - Security config, JWT filter, user details
└── service/         - Business logic
    └── strategy/    - Order processing strategies
```

**Key patterns:**
- REST controllers use DTOs for request/response
- Service layer contains business logic
- JWT-based authentication with Spring Security
- Strategy pattern for order processing (`SINGLE_LOCATION` vs `MULTIPLE_LOCATIONS`)
- Flyway for database migrations in `src/main/resources/db/migration/`

**API Documentation:**
Swagger UI available at `http://localhost:3000/api/swagger-ui/index.html` when running.

### Frontend Structure

```
onlineshopui/src/app/
├── clib/            - Shared component library (navbar, modals, cards, etc.)
│   ├── components/  - Reusable UI components
│   ├── layouts/     - Layout components (root-layout)
│   └── services/    - Shared services
├── core/            - Core app functionality
│   ├── config/      - Constants and navigation routes
│   ├── mocks/       - Mock data and MSW handlers for development
│   ├── providers/   - Dependency injection providers
│   ├── services/    - Core services (notifications, environment)
│   └── types/       - Shared types, DTOs, enums
└── features/        - Feature modules (lazy-loaded)
    ├── auth/        - Authentication (login, register, guards, interceptors)
    ├── cart/        - Shopping cart
    ├── orders/      - Order management
    └── products/    - Product catalog and management
```

**Key patterns:**
- Feature-based architecture with lazy-loaded routes
- Standalone components (no NgModules)
- Route guards: `authGuard` for authentication, `rolesGuard` for authorization, `guestGuard` for unauthenticated routes
- `AuthTokenInterceptor` adds JWT to requests
- Mock Service Worker (MSW) for API mocking in mock mode
- Signals for reactive state management
- Tailwind CSS 4 for styling
- Environment-based configuration with file replacements

**Environments:**
- `development` - Real backend at `${API_URL}` (set via environment variable)
- `mock` - Uses MSW to mock API responses
- `production` - Production build with real backend

### Authentication Flow

1. User logs in via `/api/auth/login` with username/password
2. Backend validates credentials and returns JWT token
3. Frontend stores token in localStorage
4. `AuthTokenInterceptor` adds `Authorization: Bearer {token}` header to all requests
5. Backend `JwtAuthFilter` validates token on protected endpoints

User roles (`ADMIN`, `CUSTOMER`) control access via `@PreAuthorize` annotations on backend and `hasRole` directive on frontend.

## Workflow Guidance

### When to Use Mock Backend
- **Use mock mode** (`npm run start:mock`) when:
  - Backend is not running or unavailable
  - Working on frontend UI/UX without needing real data
  - Testing frontend logic in isolation
  - Backend API is undergoing changes

- **Use real backend** (`npm start`) when:
  - Testing end-to-end flows (authentication, data persistence)
  - Verifying API integration
  - Testing with Testcontainers-backed data
  - Preparing for production deployment

### When to Run Integration Tests
- Before committing changes that affect database schema or queries
- After modifying service layer logic that interacts with repositories
- When fixing bugs related to transaction management or data consistency
- **Note**: Integration tests are slower due to Testcontainers; use unit tests for quick feedback loops

## Key Files

- `onlineshopapi/src/main/resources/application.yml` - Main backend configuration
- `onlineshopapi/src/main/resources/application-local.yml` - Local development overrides
- `onlineshopui/angular.json` - Angular build configurations
- `onlineshopui/src/environments/` - Environment-specific settings
- `onlineshopui/src/app/app.routes.ts` - Main routing configuration
- `onlineshopui/src/app/core/config/constants/navigation.constants.ts` - Route constants
- `docker/development/docker-compose.yml` - Local database setup
- `fullstack-onlineshop/onlineshopapi/README.md` - Contains ER diagram of database schema

## Troubleshooting

### Port Already in Use
```bash
# Check what's using the port
lsof -i :4200  # Frontend
lsof -i :3000  # Backend
lsof -i :5433  # Database

# Kill the process or change port in configuration
```

### Docker Not Running (Testcontainers Failure)
```
Error: Could not find a valid Docker environment
```
**Solution**: Start Docker Desktop before running integration tests. Testcontainers requires Docker daemon to be running.

### Database Connection Failed
```
org.postgresql.util.PSQLException: Connection refused
```
**Solution**: Ensure database is running (`docker-compose ps` shows `Up` status). Check `docker/development/docker-compose.yml` for correct credentials.

### Lombok Errors in IDE
```
Cannot resolve symbol 'get*' / 'set*'
```
**Solution**: Enable annotation processing in IntelliJ (`Settings > Build > Compiler > Annotation Processors > Enable annotation processing`). Rebuild project.

### Frontend Build Errors After Switching Branches
**Solution**: Delete `node_modules` and reinstall: `rm -rf node_modules && npm install`

### Authentication Issues in Browser
**Solution**: Clear localStorage (Dev Tools > Application > Local Storage > Clear All) and re-login. Stale JWT tokens can cause 401 errors.

## Cleanup

Stop all services:

```bash
# Stop frontend (Ctrl+C in terminal)
# Stop backend (Ctrl+C in terminal)

# Stop database
cd docker/development && docker-compose down

# Optional: Remove database volume (clears all data)
docker-compose down -v
```

## Custom Skills

This project includes custom Claude Code skills:

- **`/onboard-app`**: Automated demo walkthrough using browser automation. Starts services and guides through registration → login → product browsing → cart → order creation with screenshots at each step.

## Contributing

- All changes must go through a PR to the `main` branch
- Branch naming: `feat/<task_id>-<short-desc>`
- Backend uses Lombok - ensure annotation processing is enabled in your IDE
- Frontend uses Prettier - run `npm run format` before committing

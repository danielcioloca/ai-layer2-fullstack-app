# Architecture

This document describes the key architectural constraints and patterns for the fullstack e-commerce application.

## Technology Stack Constraints

### Backend
- **Java 21** (required)
- **Spring Boot 4.0.6**
- **Maven** for build management
- **PostgreSQL 18** (no alternative databases)
- **JWT-based authentication** with Spring Security
- **Lombok** for reducing boilerplate (annotation processing must be enabled in IDE)

### Frontend
- **Angular 21** with standalone components (no NgModules)
- **Node.js 24+**
- **Tailwind CSS 4** for styling
- **Vitest** for testing
- **Prettier** for code formatting (must format before committing)

### Infrastructure
- **Docker & Docker Compose** required for local database
- **Testcontainers** required for integration tests (Docker must be running)

## Architectural Patterns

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

**Key Patterns:**
- **Layered Architecture**: Controllers → Services → Repositories
- **DTO Pattern**: All REST endpoints use DTOs for request/response (no direct entity exposure)
- **Strategy Pattern**: Order processing uses strategies (`SINGLE_LOCATION` vs `MULTIPLE_LOCATIONS`)
- **Repository Pattern**: Spring Data JPA repositories for data access
- **Exception Handling**: Centralized exception handlers for consistent error responses

### Frontend Structure

```
onlineshopui/src/app/
├── clib/            - Shared component library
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

**Key Patterns:**
- **Feature-based Architecture**: Lazy-loaded feature modules for performance
- **Standalone Components**: No NgModules (Angular 21+ approach)
- **Guard-based Security**: `authGuard`, `rolesGuard`, `guestGuard` for route protection
- **Interceptor Pattern**: `AuthTokenInterceptor` for automatic JWT injection
- **Signals**: Reactive state management with Angular signals
- **Environment Configuration**: File replacements for different environments

## Security Constraints

### Authentication & Authorization
- **JWT tokens only** (no session-based authentication)
- Token stored in `localStorage`
- Token lifetime controlled by backend
- Role-based access control with two roles: `ADMIN`, `CUSTOMER`

### Backend Security
- Spring Security with JWT filter (`JwtAuthFilter`)
- `@PreAuthorize` annotations on protected endpoints
- CORS configuration via `CORS_ALLOWED_ORIGINS` environment variable
- Passwords hashed with BCrypt

### Frontend Security
- `AuthTokenInterceptor` adds `Authorization: Bearer {token}` to all requests
- Route guards prevent unauthorized access
- `hasRole` directive for conditional rendering based on roles
- Environment-based API URL configuration

## Database Constraints

### Schema Management
- **Flyway migrations only** for schema changes
- Migrations are versioned (`V1.0__`, `V1.1__`, etc.)
- **Forward-only**: No rollback support
- Migrations run automatically on application startup
- Schema: `onlineshop`

### Connection
- Local development uses Docker PostgreSQL on port **5433** (mapped from container's 5432)
- Connection parameters via environment variables:
  - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`

### Seeded Data
- Test users created by V1.1 migration:
  - `admin@onlineshop.com` (ADMIN role)
  - `john.doe@email.com` (CUSTOMER role)
  - `jane.smith@email.com` (CUSTOMER role)
- All test passwords: `password`

## API Constraints

### REST API Design
- Base path: `/api` (context path is fixed)
- RESTful conventions (GET, POST, PUT, DELETE)
- JSON request/response only
- OpenAPI/Swagger documentation at `/api/swagger-ui/index.html`

### Request/Response
- All endpoints use DTOs (no direct entity serialization)
- Entity-to-DTO mapping via dedicated mapper classes
- Consistent error response format via exception handlers

## Development Workflow Constraints

### Version Control
- All changes via **pull request** to `main` branch
- Branch naming: `feat/<task_id>-<short-desc>`
- No direct commits to `main`

### Code Quality
- **Backend**: Lombok annotation processing must be enabled
- **Frontend**: Must run `npm run format` (Prettier) before committing
- **Tests**: All integration tests require Docker to be running

### Testing Strategy
- **Backend**:
  - Unit tests for business logic (`src/test/java/.../unit/`)
  - Controller tests with `@WebMvcTest` (`src/test/java/.../controller/`)
  - Integration tests with Testcontainers (`src/test/java/.../integration/`)
- **Frontend**:
  - Vitest for unit and component tests
  - MSW (Mock Service Worker) for API mocking in tests

## Environment Configuration

### Backend Profiles
- `local` - Local development with pre-configured database
- `default` - Production-like configuration requiring environment variables

### Frontend Environments
- `development` - Real backend at `${API_URL}` (environment variable)
- `mock` - Uses MSW to mock API responses
- `production` - Production build with real backend

### Required Environment Variables (Production)
**Backend:**
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`
- `CORS_ALLOWED_ORIGINS` (comma-separated)
- `JWT_SECRET`

**Frontend:**
- `API_URL` (backend base URL)

## Constraints Summary

| Category | Constraint | Rationale |
|----------|-----------|-----------|
| **Database** | PostgreSQL only, Flyway migrations | Ensures schema consistency and version control |
| **Authentication** | JWT tokens only | Stateless, scalable authentication |
| **Frontend** | Standalone components, lazy-loading | Modern Angular best practices, better performance |
| **Backend** | DTO pattern for all endpoints | Decouples API contract from internal models |
| **Security** | Role-based access control | Clear separation between admin and customer capabilities |
| **Testing** | Testcontainers for integration tests | Real database behavior in tests |
| **API** | Fixed `/api` context path | Consistent URL structure |
| **Workflow** | All changes via PR | Code review and quality gates |

## Design Decisions

### Why Standalone Components?
Angular 21+ recommends standalone components over NgModules for better tree-shaking and simpler dependency management.

### Why Strategy Pattern for Orders?
Different order fulfillment strategies (`SINGLE_LOCATION` vs `MULTIPLE_LOCATIONS`) may have different business rules. The strategy pattern allows easy extension without modifying existing code.

### Why DTOs Everywhere?
- Prevents over-fetching/under-fetching
- API contract independent of database schema
- Security: prevents accidental exposure of sensitive entity fields

### Why Lazy Loading?
Improves initial load time by loading feature modules only when needed.

### Why Testcontainers?
Provides real PostgreSQL behavior in tests, catching issues that H2 or mocks would miss (e.g., SQL dialect differences, constraint behavior).

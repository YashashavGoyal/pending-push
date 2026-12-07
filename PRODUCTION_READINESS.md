# Production Readiness & Deployment Guide

> **Branch:** `main`
> **Verdict:** Ready for **Free Tier**, **Single Instance**, and **Multi-Instance Production** rollout purely through environment variables (`DEPLOYMENT_MODE`, `REDIS_URL`, `DB_POOL_MAX`, `COOKIE_SAMESITE`), once the deployment checklist below is completed.

---

## 1. Verified Safeguards in the Codebase

### Fail-Closed Boot & Runtime Hardening
- **Mandatory production secrets (`server/src/config/env.ts`, `server/src/db/index.ts`):** Server startup intentionally throws in `NODE_ENV=production` if `JWT_SECRET_KEY` or `DATABASE_URL` is missing. `HOST` defaults to `0.0.0.0` in production.
- **Headers, CORS & Docs (`server/src/app.ts`):** `@fastify/helmet` is enabled; CORS allows only `CLIENT_URL` in production; OpenAPI/Swagger UI (`/documentation`) and doc hints on `/` are disabled when `NODE_ENV=production`.
- **Safe Error Handling & Shutdown (`server/src/middleware/error.middleware.ts`, `server/src/server.ts`):** Stack traces and internal error details are omitted from `500` responses in production. `SIGINT` and `SIGTERM` close Fastify and drain the PostgreSQL pool cleanly.

### Auth, Sessions & Abuse Protection
- **JWT + DB State Verification (`server/src/middleware/auth.middleware.ts`):** `authPreHandler` verifies the signed Bearer JWT and checks `userRepository.findById(userId)` so soft-deleted users and role updates take effect immediately.
- **HttpOnly Refresh Flow (`server/src/controllers/auth.controller.ts`, `server/src/controllers/admin.controller.ts`, `client/src/lib/auth-context.tsx`, `client/src/lib/api.ts`):** `refreshToken` cookies use `httpOnly: true`, `sameSite: 'lax'`, `signed: true`, and `secure: true` in `NODE_ENV=production`, paired with a single-flight `401` refresh interceptor on the frontend.
- **Dual-Mode Hybrid Rate Limiting (`server/src/utils/rate-limit-keys.ts`, `server/src/utils/redis.ts`, `server/src/app.ts`):**
  - Store mode switches automatically via `RATE_LIMIT_STORE=auto|memory|redis` and `REDIS_URL` (`LocalStore` on free/single instance without Redis; shared `ioredis` + `RedisStore` with `skipOnError: true` across multi-instance clusters).
  - Global default: `globalRateLimitKey` (`250 req / 1 min` authenticated, `120 req / 1 min` unauthenticated).
  - User-scoped writes (`userRateLimitKey` with signed-JWT verification): post create (`4 / 10 min`), comments (`15 / 5 min`), claps/relates (`60 / 1 min`), bookmark & follow (`30 / 1 min`), realtime token (`20 / 1 min`).
  - Strict IP limits (`ipRateLimitKey`): login (`5 / 1 min`), register (`10 / 1 min`), refresh (`20 / 5 min`), forgot password (`3 / 5 min`), reset password (`5 / 5 min`), admin login (`5 / 1 min`), contact (`5 / 1 min`), post report (`10 / 5 min`), realtime health (`20 / 1 min`).
  - `getSharedLimiter` shares one bucket across route aliases (`/api` vs `/api/v1`, `/new` vs `/`) and namespaces Redis keys by `<bucketId>:` so separate limits never collide.

### Observability & Migrations
- **Health & Metrics (`server/src/routes/observability.routes.ts`):** `/health` and `/health/live` perform lightweight liveness checks without hitting external dependencies; `/health/ready` checks DB + OmniSocket (plus Redis when configured, and requires Redis to pass when `DEPLOYMENT_MODE=multi`) and `/health/ready` + `/metrics` require `x-internal-key` matching `INTERNAL_HEALTH_KEY` (or loopback-only when unset) in `NODE_ENV=production`.
- **Database Migrations (`server/drizzle/`):** `0000_silent_catseye.sql`, `0001_greedy_mongu.sql`, and idempotent `0002_smiling_omega_sentinel.sql` (including `password_reset_tokens` and `post_reports`) apply cleanly via `npm run db:migrate`.

---

## 2. Verification Baseline

Run on `fix/frontend-backend-audit-bugs` (`006fb3c`):

| Area | Check | Result |
|---|---|---|
| Backend (`Blogs/server`) | `npm run build` (`tsc`) | Passed (`0` errors) |
| Backend (`Blogs/server`) | `npm test` (`vitest run`) | Passed (`15/15` files, `113/113` tests) |
| Backend (`Blogs/server`) | `npm run db:migrate` | Passed against Neon PostgreSQL |
| Frontend (`Blogs/client`) | `npx tsc --noEmit` (`strict: true`) | Passed (`0` errors) |
| Frontend (`Blogs/client`) | `npm run lint` (`eslint src`) | Passed (`0` errors, `0` warnings) |
| Frontend (`Blogs/client`) | `npm test` | Passed (`17/17` tests) |
| Frontend (`Blogs/client`) | `npm run build` (`next build`) | Passed (`0` errors, `0` warnings; `16/16` pages built) |

*(Note: `next/font/google` in `client/src/app/layout.tsx` fetches font assets from `fonts.googleapis.com` at `next build` time, so build environments require outbound network access.)*

---

## 3. Mandatory Deployment Checklist

1. **Backend Environment Variables (`Blogs/server`):**
   - `NODE_ENV=production`
   - `DATABASE_URL` (hosted PostgreSQL with SSL)
   - `JWT_SECRET_KEY` (strong random secret)
   - `CLIENT_URL` (exact `https://` frontend origin for CORS and reset links; or comma-separated origins)
   - `INTERNAL_HEALTH_KEY` (protects `/health/ready` and `/metrics`)
   - `OMNISOCKET_URL`, `OMNISOCKET_APP_ID`, `OMNISOCKET_API_KEY`
   - Transactional email (`server/src/services/email.service.ts`): set `EMAIL_PROVIDER=smtp` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`), `EMAIL_PROVIDER=resend` (`RESEND_API_KEY` + verified `EMAIL_FROM`), or `EMAIL_PROVIDER=webhook` (`EMAIL_WEBHOOK_URL` / `EMAIL_WEBHOOK_SECRET`). Leaving it unconfigured in production returns `delivered: false` for password-reset emails.
2. **Frontend Environment Variables (`Blogs/client`):**
   - `NEXT_PUBLIC_API_URL` (live backend origin used by Next.js SSR and `/api/*` rewrites in `client/next.config.mjs`)
   - `NEXT_PUBLIC_SITE_URL` (canonical `https://` origin for `robots.ts` and `sitemap.ts`)
   - `NEXT_PUBLIC_OMNISOCKET_URL`
3. **HTTPS & Reverse Proxy:**
   - Serve the app over **HTTPS** so browsers store `Secure` `refreshToken` cookies.
   - Keep `/api/*` routed through the same-origin proxy (`client/next.config.mjs` or ingress) so `COOKIE_SAMESITE=lax` cookies remain first-party (or set `COOKIE_SAMESITE=none` if calling a separate API domain directly).
   - Keep the Fastify port behind your platform reverse proxy / load balancer (not directly exposed to the public internet) and configure `TRUST_PROXY` (`true`, hop count like `1`, or proxy CIDR list) so `X-Forwarded-For` cannot be spoofed to bypass IP rate limits.
4. **Production Database & Admin Bootstrap:**
   - Run `npm run db:migrate` against the production database.
   - Create/promote your real admin user explicitly — **do not** run dev `server/src/db/seed.ts` (which inserts sample accounts like `Password123!` / `Admin123!`) in a live production database.

---

## 4. Environment Profiles by Deployment Tier

### Profile A: Free Platform (Vercel + Render/Fly + Neon, zero Redis)
```env
NODE_ENV=production
DEPLOYMENT_MODE=free
RATE_LIMIT_STORE=auto
DB_POOL_MAX=5
TRUST_PROXY=true
COOKIE_SAMESITE=lax
```
- Keeps `@fastify/rate-limit` in memory (`0` extra cost) and limits PostgreSQL connections per cold-started process to `5`.
- Keep Next.js `/api/*` rewrites (`client/next.config.mjs`) active so `SameSite=Lax` cookies work first-party.

### Profile B: Single Instance (1 VPS / 1 Container)
```env
NODE_ENV=production
DEPLOYMENT_MODE=single
DB_POOL_MAX=10
TRUST_PROXY=1
COOKIE_SAMESITE=lax
```
- Add `REDIS_URL` anytime without code changes to persist rate-limit windows across restarts.

### Profile C: Multi-Instance Production (2+ Replicas + Load Balancer)
```env
NODE_ENV=production
DEPLOYMENT_MODE=multi
REDIS_URL=rediss://...
RATE_LIMIT_STORE=redis
DB_POOL_MAX=10
TRUST_PROXY=1
# Use lax if proxied on same domain; use none + Secure if API sits on separate domain
COOKIE_SAMESITE=lax
```
- Startup fails fast if `REDIS_URL` is missing in `DEPLOYMENT_MODE=multi`.
- All replicas share Redis rate-limit counters (with `skipOnError: true` fail-open safety) and `/health/ready` checks PostgreSQL + Redis + OmniSocket.

---

## 5. Optional Post-Launch Improvements

- Scheduled cleanup of expired rows in `user_sessions` and `password_reset_tokens`, managed object storage for cover/avatar uploads, a `/terms` page alongside `/privacy`, and an automated CI workflow running backend + frontend checks on push.

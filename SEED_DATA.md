# 🔐 Seeded Accounts & Platform Data Reference

This document provides a comprehensive reference of all seeded user credentials, roles, taxonomy tags, published stories across spaces, and the social interaction graph seeded into the Pending Push platform database via `npm run db:seed`.

---

## 👤 1. Seeded User Accounts & Credentials

All accounts are pre-hashed using `bcrypt` and are immediately ready for login via `/login` or `/admin/login` (admin only).

| Role | Username | Email | Password | Name | Persona & Focus |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `admin@pendingpush.dev` | `Admin123!` | Platform Administrator | Core Platform Maintainer. Has administrative telemetry, moderation, and role management access. |
| **Author** | `alex_dev` | `alex@pendingpush.dev` | `Password123!` | Alex Chen | Staff Distributed Systems Engineer. Writes about Node.js concurrency, Rust, Socket.IO, and database optimization. |
| **Author** | `sarah_ui` | `sarah@pendingpush.dev` | `Password123!` | Sarah Connor | Frontend/UX Architect. Focuses on Next.js 15 App Router, React 19 compiler primitives, design systems, and fullstack ergonomics. |
| **Author** | `marcus_sec` | `marcus@pendingpush.dev` | `Password123!` | Marcus Brody | SRE & Cloud Security specialist. Writes on Kubernetes, eBPF, zero-trust architectures, and database migrations. |

### Default Profile Preferences
- **Theme & Appearance**: Configured per user (`dark` / `system`, `mono` / `sans` / `serif`, code ligatures enabled).
- **Privacy Controls**: Public activity heatmap enabled; reading lists and follower lists configured according to user role.

---

## 🏷️ 2. Seeded Taxonomy & Tags

The platform taxonomy engine includes the following canonical tags:

| Tag Name | Slug | Primary Space Association |
| :--- | :--- | :--- |
| **Architecture** | `architecture` | Articles / Dev-Logs |
| **TypeScript** | `typescript` | Articles / Tutorials |
| **Node.js** | `nodejs` | Articles / Dev-Logs / Tutorials |
| **Next.js** | `nextjs` | Articles / Tutorials |
| **React** | `react` | Articles / Tutorials |
| **PostgreSQL** | `postgresql` | Dev-Logs / Tutorials |
| **Performance** | `performance` | Articles / Dev-Logs |
| **DevOps** | `devops` | Dev-Logs / Articles |
| **Career** | `career` | Confessions |
| **Confessions** | `confessions` | Confessions Space |
| **Security** | `security` | Articles / Tutorials |
| **Socket.IO** | `socketio` | Articles / Tutorials / Realtime |

---

## 📚 3. Seeded Stories Across Publishing Spaces

### 📖 Articles Space (`format: 'article'`)
High-quality, long-form technical architectural essays.

1. **"Architecting Real-Time Microservices with Socket.IO and Node.js"**
   - **Author**: Alex Chen (`alex_dev`)
   - **Slug**: `architecting-real-time-microservices-with-socketio-and-nodejs`
   - **Reading Time**: 6 min | **Views**: 1,420 | **Claps**: 185
   - **Tags**: `architecture`, `socketio`, `nodejs`, `performance`
   - **Summary**: Architectural deep dive into the dual-mode authentication flow using backend-minted ephemeral client connection tokens and scoped room broadcasting.

2. **"Inside Next.js 15 App Router: Server Actions & Partial Prerendering"**
   - **Author**: Sarah Connor (`sarah_ui`)
   - **Slug**: `inside-nextjs-15-app-router-server-actions-and-partial-prerendering`
   - **Reading Time**: 5 min | **Views**: 980 | **Claps**: 112
   - **Tags**: `nextjs`, `react`, `typescript`
   - **Summary**: Exploring React 19 `useActionState`, PPR fallback boundaries, and zero-JS shell rendering with seamless REST APIs.

---

### 🛠️ Dev-Logs Space (`format: 'dev_log'`)
Unfiltered engineering logs, debugging post-mortems, and incident retrospectives.

1. **"DevLog #42: Debugging a 2GB Memory Leak in V8 Garbage Collection"**
   - **Author**: Alex Chen (`alex_dev`)
   - **Slug**: `devlog-42-debugging-a-2gb-memory-leak-in-v8-garbage-collection`
   - **Reading Time**: 4 min | **Views**: 1,100 | **Claps**: 145
   - **Tags**: `nodejs`, `performance`, `devops`
   - **Summary**: A forensic incident investigation into detached DOM buffers, unclosed EventEmitter listeners, and the `AbortController` signal fix.

2. **"DevLog #19: Zero-Downtime Migration from MongoDB to Neon PostgreSQL"**
   - **Author**: Marcus Brody (`marcus_sec`)
   - **Slug**: `devlog-19-zero-downtime-migration-from-mongodb-to-neon-postgresql`
   - **Reading Time**: 5 min | **Views**: 820 | **Claps**: 94
   - **Tags**: `postgresql`, `devops`, `architecture`
   - **Summary**: Moving 100,000 document records into relational tables using dual-write adapters and zero-downtime backfill workers.

---

### 🎓 Tutorials Space (`format: 'tutorial'`)
Interactive, step-by-step developer tutorials.

1. **"Step-by-Step: Type-Safe Fullstack API with Drizzle ORM & Fastify"**
   - **Author**: Sarah Connor (`sarah_ui`)
   - **Slug**: `step-by-step-type-safe-fullstack-api-with-drizzle-orm-and-fastify`
   - **Reading Time**: 7 min | **Views**: 1,650 | **Claps**: 210
   - **Tags**: `typescript`, `nodejs`, `postgresql`
   - **Summary**: Comprehensive guide constructing a 4-tier layered architecture with TypeScript, Zod middleware, and Drizzle ORM.

---

### 🤫 Confessions Space (`format: 'confession'`, `isAnonymous: true`)
Anonymous, candid developer experiences and workplace confessions.

1. **"I accidentally dropped production database replicas at 2 AM on a Friday"**
   - **Masked Author**: Marcus Brody (`marcus_sec`) — Displayed as **Anonymous Developer**
   - **Slug**: `i-accidentally-dropped-production-database-replicas-at-2-am-on-a-friday`
   - **Reading Time**: 3 min | **Views**: 3,400 | **Claps**: 395
   - **Tags**: `confessions`, `career`, `devops`
   - **Summary**: A cautionary tale of ambiguous terminal tabs, standard green fonts, DROP DATABASE, and how WAL point-in-time recovery saved the day.

2. **"I've been using AI copilot for 80% of my regex and nobody has noticed"**
   - **Masked Author**: Alex Chen (`alex_dev`) — Displayed as **Anonymous Developer**
   - **Slug**: `ive-been-using-ai-copilot-for-80-percent-of-my-regex-and-nobody-has-noticed`
   - **Reading Time**: 2 min | **Views**: 2,900 | **Claps**: 310
   - **Tags**: `confessions`, `career`
   - **Summary**: Confessing that life is too short to write RFC 5322 regex lookarounds by hand at 10 PM.

---

### ✍️ Author Studio Drafts (`status: 'draft'`, `publishedAt: null`)
Unpublished stories immediately available for editing and testing in Author Studio (`/studio` and `GET /api/v1/posts/drafts`).

1. **"Draft: Benchmarking Bun vs Node 22 on High-Throughput HTTP Workloads"**
   - **Author**: Alex Chen (`alex_dev`)
   - **Slug**: `draft-benchmarking-bun-vs-node-22-on-high-throughput-http-workloads`
   - **Tags**: `nodejs`, `performance`
   - **Status**: `draft` (only visible to Alex Chen in the Studio editor).

---

## 💬 4. Social & Interaction Graph

### 👏 Claps
- **Socket.IO Microservices Article**:
  - Sarah Connor (`sarah_ui`): 25 claps
  - Marcus Brody (`marcus_sec`): 15 claps
- **Next.js 15 App Router Article**:
  - Alex Chen (`alex_dev`): 30 claps
  - Platform Admin (`admin`): 10 claps

### 🗨️ Threaded Nested Comments
- **On Socket.IO Microservices Article**:
  - **Root Comment**: Sarah Connor (`sarah_ui`):  
    *"The dual-mode authentication flow using ephemeral tokens solves the API key leak issue completely. Great writeup, Alex!"*
    - ↳ **Nested Author Reply**: Alex Chen (`alex_dev`):  
      *"Thanks Sarah! The 1-hour TTL combined with room grant scoping makes it rock solid in production."*
- **On Drizzle ORM Tutorial**:
  - **Root Comment**: Marcus Brody (`marcus_sec`):  
    *"Drizzle ORM with Neon serverless has cut our cold-start latency down to sub-15ms. Excellent guide!"*

### 👥 Follow Graph
- `alex_dev` ⇄ `sarah_ui` (Mutual follows)
- `marcus_sec` ➔ `alex_dev`
- `admin` ➔ `alex_dev`, `sarah_ui`

### 🔖 Bookmarks (Saved Reading Lists)
- **Alex Chen (`alex_dev`)**: Bookmarked *"Step-by-Step: Type-Safe Fullstack API with Drizzle ORM & Fastify"*
- **Sarah Connor (`sarah_ui`)**: Bookmarked *"Architecting Real-Time Microservices with Socket.IO and Node.js"*
- **Admin (`admin`)**: Bookmarked *"Inside Next.js 15 App Router: Server Actions & Partial Prerendering"*

---

## ⚡ 5. How to Re-Run the Seed Script

The seed script is **fully idempotent**. Running it multiple times will safely update existing records without duplicate-key errors.

```bash
# From server directory:
cd server
npm run db:seed
```

Or from project root:
```bash
npm --prefix server run db:seed
```

# CreditLift

**Improve your credit score, step by step.**

CreditLift is a privacy-first credit health and repayment planning web application built with Next.js 16, React 19, TypeScript, and MongoDB. It helps users understand what affects their credit profile, visualize credit card utilization in real time, simulate repayment strategies, compare loan rates, and track monthly progress—without ever asking for sensitive credentials like PAN, Aadhaar, or real 16-digit card numbers.

---

## Home Page

![CreditLift Home Page — Hero](docs/screenshots/home-hero.png)

### Features & Interactive Simulator

![CreditLift Home Page — Features](docs/screenshots/home-features.png)

![CreditLift Home Page — Simulator](docs/screenshots/home-simulator.png)

---

## Key Features

- **Credit Health Overview**: Track reported score (`300–900`), overall utilization, overdue balances, recent enquiries, and credit history length in one clean dashboard.
- **Interactive Live Credit Card Studio**: When adding or editing credit cards, a live 3D-tilting credit card preview updates in real time as you type—reflecting the account nickname, auto-detected issuer/network finish, balance vs. limit utilization bar, minimum due, and due date, with active-field spotlighting.
- **Repayment Simulator**: Test one-time and monthly extra payments against your cards and see estimated balance and utilization changes before committing.
- **Personalized Improvement Plan**: Prioritize actionable steps around due dates and your monthly repayment budget.
- **Loan Rate Comparison**: Compare current EMIs against alternative interest rates and calculate estimated net savings after switching costs.
- **Progress Check-ins & Reminders**: Log monthly snapshots and schedule in-app or email reminders (`Asia/Kolkata`).
- **Lift AI Assistant**: Ask questions about your credit profile, test repayment ideas in chat, and receive grounded explanations powered by Google Gemini (`@google/genai`) with deterministic server-side calculations.
- **PDF Report Extraction**: Import text-based credit report PDFs (`pdf-parse`, up to 5 MB) for tentative field extraction with manual verification.

---

## Authentication & JWT Architecture

CreditLift supports both **Google OAuth** and **Demo Profiles** (`DEMO_MODE=true`), backed by **NextAuth v5** and a custom **HS256 JWT active + refresh token** lifecycle:

- **Active Access Token (`15m` TTL)**: Stored in an `httpOnly` cookie (`creditlift_access_token`) and accepted via `Authorization: Bearer <token>`. Validated against `AuthSession` in MongoDB.
- **Refresh Token (`7d` TTL)**: Stored in an `httpOnly` cookie (`creditlift_refresh_token`) with its SHA-256 hash persisted in MongoDB. Automatically rotates on `POST /api/session/refresh` when an access token expires (`401` auto-retry).
- **MongoDB User & Demo Persistence**: Both Google users and demo users (`demo:*`) are persisted in MongoDB (`User` collection with a 7-day TTL for demo accounts) and isolated by `userId`.
- **Unified Logout**: Clicking **Log out** revokes the active `AuthSession` in MongoDB (`POST /api/session/logout`), clears JWT cookies, signs out of NextAuth, and clears local demo state.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack), React 19, TypeScript
- **Styling & Motion**: Custom CSS design tokens (`Plus Jakarta Sans` & `JetBrains Mono`), `motion`, `@iconify/react`
- **Database**: MongoDB with Mongoose (`User`, `AuthSession`, `CreditProfile`, `CreditSnapshot`, `ActionPlan`, `ChatSession`, `Reminder`, `SavedScenario`)
- **Auth**: NextAuth v5 (`next-auth`) + HS256 JWT active/refresh session management
- **AI & Services**: Google Gemini (`@google/genai`), Resend (`resend`), Upstash Redis Ratelimit (`@upstash/ratelimit`), `pdf-parse`, `recharts`, `zod`
- **Testing**: Vitest (`vitest`), ESLint, TypeScript (`tsc --noEmit`)

---

## Getting Started

### 1. Install dependencies

```bash
cd creditlift
npm install
```

### 2. Configure environment variables

Create `creditlift/.env.local` with the variables you need:

```env
# Required for authentication & JWT signing
AUTH_SECRET=your-random-secret

# MongoDB persistence (for both Google and Demo users)
MONGODB_URI=mongodb+srv://...
MONGODB_DB_NAME=creditlift

# Demo mode ("true" or "false")
DEMO_MODE=true

# Optional: Google OAuth
AUTH_GOOGLE_ID=...
AUTH_GOOGLE_SECRET=...

# Optional: Lift AI (Google Gemini)
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.5-flash

# Optional: Email reminders (Resend) & Cron
RESEND_API_KEY=...
EMAIL_FROM=...
CRON_SECRET=...

# Optional: Rate limiting (Upstash Redis)
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
```

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript type checker (`tsc --noEmit`) |
| `npm test` | Run Vitest unit tests |
| `npm run test:e2e` | Run end-to-end suite (`tests/e2e.mjs`) |

---

## Project Structure

```text
creditlift/
├── docs/screenshots/          # Home page screenshots
├── public/                    # Static assets & sample synthetic PDF
├── src/
│   ├── app/
│   │   ├── [[...section]]/    # Landing & workspace routes
│   │   ├── api/               # NextAuth & unified API routes (JWT, profile, AI, etc.)
│   │   ├── globals.css        # Design tokens, workspace & Card Studio styles
│   │   └── layout.tsx         # Root layout & Google Fonts
│   ├── components/
│   │   ├── access-screen.tsx  # Sign-in & demo profile selector
│   │   ├── credit-card-preview.tsx # Live interactive 3D credit card preview
│   │   ├── landing.tsx        # Public landing page
│   │   └── workspace.tsx      # Main application workspace
│   ├── features/profile/      # Profile & Card Studio editor
│   ├── lib/                   # Auth, JWT, domain logic, API guards, AI assistant
│   └── models/                # Mongoose schemas
└── tests/                     # E2E tests
```
# creditlift

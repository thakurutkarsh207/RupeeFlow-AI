# RupeeFlow AI

RupeeFlow AI is a personal finance application built as a React client and an Express/MongoDB API. Financial amounts are stored as integer minor units (paise); authenticated data is always scoped to the signed-in user.

## Project architecture

```text
client/                 React, TypeScript, Vite, Tailwind, charts
  src/
    api/                Typed API client
    auth/               Session state and protected routes
    components/         Shared layout and UI
    pages/              Dashboard, transactions, sign-in
    styles.css          Design tokens and Tailwind layers
server/                 Express API, TypeScript, Mongoose
  src/
    config/             Validated environment configuration
    middleware/         Authentication, validation, errors
    models/             MongoDB schemas and indexes
    routes/             REST endpoints
    services/           Financial calculations
    tests/              Focused calculation tests
docs/
  architecture.md       Data model, API boundaries, security, roadmap
```

## Getting started

Requirements: Node.js 20+ and MongoDB 6+.

1. Copy `.env.example` to `.env` and set a random `JWT_SECRET` (at least 32 characters) and your MongoDB URI.
2. Run `npm install`.
3. Run `npm run dev`, then open `http://localhost:5173`.
4. Run `npm test` and `npm run build` to validate the application.

The API listens on port 4000 by default. The browser receives the JWT only in an HTTP-only cookie; do not put secrets in `VITE_*` variables.

## Implemented in this first slice

- Account registration, login, logout, and current-session restoration.
- User-owned income and expense creation, editing, deletion, and history.
- Financial dashboard with transaction cash flow, live category budget progress, savings-goal progress, and roommate balances; shared-group records remain separate from personal transactions to avoid double counting.
- Owner-scoped monthly category budgets with spending progress, overspend alerts, and month selection.
- Finance assistant with recorded-data answers for transactions, budgets, savings goals, unpaid student bills, and roommate settlements; it is rule-based and does not connect to an external AI model.
- Student Mode with a protected student profile, pocket-money dashboard, allowance planner, bills, editable savings goals, transaction-grounded assistant, monthly CSV/print-to-PDF reports, and collaborative roommate expense groups.
- Responsive navigation, transaction filters, charts, empty/loading/error states, and INR formatting.

Savings challenges, a full financial calendar with delivered reminders, OCR, and subscriptions remain on the roadmap in [docs/architecture.md](./docs/architecture.md). Group members must have an existing RupeeFlow AI account before they can be added.

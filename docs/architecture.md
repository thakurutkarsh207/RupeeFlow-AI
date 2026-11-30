# Architecture and delivery roadmap

## Data and ownership model

All monetary values are integer paise (`amountMinor`); API amounts are validated as positive integers. UTC timestamps are stored as dates. Every private record has an owner reference, and API queries include the authenticated user ID rather than accepting an owner ID from request data.

| Collection | Key fields | Access boundary |
| --- | --- | --- |
| `users` | normalized email, password hash, display name | Private account |
| `transactions` | owner, type, amountMinor, category, description, occurredAt, payment method | Owner only |
| `studentProfiles` | owner, college/course details, living arrangement, allowance, daily limit, custom plan | Owner only |
| `studentBills` | owner, title, category, amountMinor, paidMinor, dueDate, recurrence | Owner only |
| `studentSavingsGoals` | owner, title, targetMinor, savedMinor, dated contributions, deadline | Owner only |
| `studentExpenseGroups` | owner, name, registered user members, embedded expenses and settlements | Group member only |
| `categories` | owner, name, transaction type, color | Owner only; shared defaults are read-only |
| `budgets` | owner, period, category, amountMinor, start/end | Owner only |
| `groups` | owner, name, member references | Creator/member authorization |
| `groupExpenses` | group, payer, split method, participant shares | Authorized group members |
| `settlements` | group, payer, payee, amountMinor, status | Authorized group members |
| `savingsGoals` | owner, targetMinor, savedMinor, deadline | Owner only |
| `savingsContributions` | goal, owner, amountMinor, occurredAt | Owner only |
| `subscriptions` | owner, name, amountMinor, cadence, nextDueAt | Owner only |
| `notifications` | owner, kind, message, readAt | Owner only |

The first delivery slice implements users and personal transactions. Additional collections are introduced with their modules and indexes to keep migrations and access policies cohesive.

## API boundaries

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/dashboard?period=day|week|month|year` returns transaction trends plus current-month budget progress, savings-goal progress, and per-group roommate balances. Shared expenses remain separate from personal transaction totals.
- `GET|POST /api/transactions`, `PATCH|DELETE /api/transactions/:id`
- Budgets: `GET /api/budgets?month=YYYY-MM`, `POST /api/budgets`, `PATCH|DELETE /api/budgets/:id`.
- Finance assistant: `POST /api/assistant`, with answers grounded in the signed-in user’s recorded transactions, monthly budgets, savings goals, unpaid student bills, and group settlements. Replies are deterministic rules-based answers; no external language model is connected.
- Student Mode: `GET|PUT /api/student/profile`, `GET /api/student/dashboard`, `POST /api/student/transactions`, `PATCH /api/student/plan`, `GET|POST /api/student/bills`, `PATCH|DELETE /api/student/bills/:id`, `GET|POST /api/student/goals`, `PATCH|DELETE /api/student/goals/:id`, `POST /api/student/goals/:id/contributions`, `POST /api/student/assistant`.
- Roommate splits: `GET|POST /api/student/groups`, `GET /api/student/groups/:groupId`, `POST /api/student/groups/:groupId/expenses`, `POST /api/student/groups/:groupId/settlements`. Every member must have a RupeeFlow AI account; group records are visible only to registered group members.
- Planned routers: `/api/users`, `/api/categories`, `/api/budgets`, `/api/groups`, `/api/group-expenses`, `/api/settlements`, `/api/savings`, `/api/subscriptions`, `/api/analytics`, `/api/ai`, `/api/notifications`.

The API uses JSON schemas at boundaries, an HTTP-only same-site cookie for JWT sessions, rate limits on authentication, security headers, and generic server errors. AI-generated transaction data must be confirmed by the user before it is persisted. AI responses will use authenticated database calculations as evidence and label estimates.

## UI design system

- Deep navy navigation and text, soft neutral canvas, purple primary actions, emerald positive values, and muted red expenses.
- Responsive sidebar on wide screens; compact top-level navigation on narrow screens.
- Rounded cards, consistent spacing, visible focus states, semantic labels, and clear loading, empty, and error states.
- Recharts visualizations use the same palette and include text summaries.
- Dark mode is planned after core flows; the initial slice uses the light palette.

## Development roadmap

1. **Foundation and personal finance (implemented):** workspace setup, validated configuration, MongoDB, authentication, user-owned transaction CRUD, real dashboard calculations, and monthly category budgets.
2. **Student Mode (implemented first slice):** student profile, pocket-money transactions, education/hostel/food categories, daily spending limits, editable allowance allocation, bill due dates/status, savings goals/contributions, database-grounded financial answers, and monthly summary reports downloadable as CSV or printable to PDF. The separate savings-goals page supports creating, editing, deleting, and contributing to goals.
3. **Student engagement:** calendar reminders, no-spend challenges, and achievement tracking.
4. **Groups (implemented first slice):** groups of registered roommates, authenticated membership, equal/custom expense shares, net balances, and settlements capped by current debt/credit. Email invitations for people without accounts and transfer-minimizing settlement suggestions remain future work.
5. **Insights and reports:** comparative trends, AI-assisted categorization and natural-language drafts with confirmation, and a database-grounded financial assistant.
6. **OCR and release hardening:** receipt upload/OCR with review-before-save, subscriptions, in-app notifications, accessibility/performance review, deployment, and observability.

Each phase adds its own validation, ownership rules, focused tests, and UI loading/empty/error states before moving on.

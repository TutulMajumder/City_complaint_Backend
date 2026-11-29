# City Complaint & Service Platform

A REST API for reporting municipal issues, assigning work to city departments, and tracking complaints through resolution. Built for the Programming Hero B7A6 backend assignment.

## Contents

- [Project overview](#project-overview)
- [Key features](#key-features)
- [Tech stack](#tech-stack)
- [Installation and setup](#installation-and-setup)
- [Test with Postman](#test-with-postman)
- [Google sign-in and Stripe Checkout](#google-sign-in-and-stripe-checkout)
- [Folder structure](#folder-structure)
- [Checks and deployment](#checks-and-deployment)

## Project overview

| Role | What they can do |
| --- | --- |
| **Citizen** | Register, submit a complaint with its category and location, edit it while pending, track progress, and rate the resolution. |
| **Department staff** | Review complaints in their own department and accept, start, or complete work assigned to them. |
| **Admin** | Manage departments and staff, assign or cancel work, moderate accounts, and review audit logs and dashboard metrics. |

```text
PENDING → UNDER_REVIEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED
```

Staff can reject an open complaint during review. Cancelling an assignment returns the complaint to review for reassignment. A citizen can submit one rating after resolution. The admin dashboard counts open complaints older than 72 hours as overdue.

## Key features

- **40 versioned endpoints** with request examples in the [Postman collection](./City%20Complaint%20API.postman_collection.json).
- **Email/password and Google sign-in** with Bearer access tokens, rotating refresh tokens, and revocable sessions.
- **Complaint search and tracking** with pagination, filters, status history, and privacy-limited public tracking.
- **Transactional assignments and audit logs** with a database constraint preventing two active assignments for one complaint.
- **Stripe Checkout** for an optional USD 5 resolution report. Reporting and tracking complaints are free.
- **Redis** for dashboard caching and shared authentication rate limits. The backend falls back to PostgreSQL and in-process rate limits when Redis is unavailable.
- **Zod validation** with structured errors and field-level messages.

## Tech stack

- **API** — Node.js, Express, TypeScript, Zod
- **Data** — PostgreSQL, Prisma, Redis
- **Authentication** — JWT, bcryptjs, Google Identity Services
- **Payments and developer tools** — Stripe Checkout, Postman, Biome, Node.js test runner

## Installation and setup

Use Node.js **22.12+** and a PostgreSQL database. Run the following from the backend directory.

1. Copy [`.env.example`](./.env.example) to `.env`. Set `DATABASE_URL`, two different JWT secrets, and the demo account passwords. Use `PORT=5000` and `APP_URL=http://localhost:5000` for local testing. Clear optional placeholders for integrations you are skipping.
2. Install, build, migrate, seed, and start:

   ```sh
   npm ci
   npm run build
   npm run db:migrate
   npm run seed
   npm start
   ```

3. Open `http://localhost:5000/api/v1/health`. A working connection returns `data.status: "ready"`.

The seed creates the departments and a demo admin. Set `DEMO_STAFF_PASSWORD` to seed the staff account as well. Re-running the seed preserves existing account passwords. Keep `.env` local and share demo credentials through the submission portal.

## Test with Postman

Import the [City Complaint API collection](./City%20Complaint%20API.postman_collection.json). Set `baseUrl` to `http://localhost:5000/api/v1`, copy the demo emails and passwords into the corresponding collection variables, and choose a new `citizenEmail`. Run requests individually in this order:

1. Run **Database readiness**, **Sign in as admin**, **Sign in as staff**, and **Register citizen**. The collection captures the tokens.
2. Run **List active departments** and **Find staff profile IDs** to capture Public Works and the staff account.
3. Run **Submit a road complaint**, **Edit pending complaint**, **Track complaint publicly**, and **Review complaint**.
4. Run **Assign complaint to staff**, **Accept assignment**, **Start work**, and **Complete work and resolve complaint**. Then run **Rate resolution** as the citizen.
5. Open the admin dashboard and audit log. To demonstrate role restrictions, send the dashboard request with the citizen's Bearer token and expect `403`.

Protected requests use `Authorization: Bearer <accessToken>`. Login, registration, and Google sign-in set an HTTP-only `city_refresh` cookie and return the access JWT in JSON. Keep the access JWT in memory and call `POST /api/v1/auth/refresh-token` with the cookie and an empty body to rotate the session. Browser clients must use `credentials: "include"` and have their exact origin in `FRONTEND_URL`. Postman uses its cookie jar. Log in as the citizen immediately before running **Rotate citizen tokens**, since the cookie tracks the most recent sign-in on that API origin. Set `APP_URL` to the HTTPS API origin in deployment so the cookie uses `Secure`. Successful responses contain `success`, `message`, and `data`. Errors contain `success`, `message`, and `errors`.

## Google sign-in and Stripe Checkout

For Google sign-in, set `GOOGLE_CLIENT_ID` and obtain a Google ID token issued for that client. Put it in Postman's `googleIdToken` variable and run **Sign in with verified Google ID token**. A first sign-in creates a citizen account and profile. Later sign-ins use the same Google subject to find the account. [Google ID token verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)

For payments, set `STRIPE_SECRET_KEY` to your test key. From a separate PowerShell terminal in the backend directory, run:

```powershell
$env:STRIPE_API_KEY = node --env-file=.env --print 'process.env.STRIPE_SECRET_KEY'
npm run stripe:webhook
```

Set `STRIPE_WEBHOOK_SECRET` to the signing secret printed by the listener and restart the API. Checkout initiation requires both Stripe settings. As the owner of a resolved complaint, run **Create Stripe Checkout session**, open the returned `checkoutUrl`, and pay in Stripe test mode. Confirm the listener receives `checkout.session.completed`, then run **Get payment status** and check for `SUCCESS` before running **Download resolution report data**. The return page displays the payment ID. Use **Verify directly with Stripe** to retrieve the current Stripe session if webhook delivery is delayed. [Stripe test cards](https://docs.stripe.com/testing#cards)

## Folder structure

```text
City Complaint & Service Platform_Backend/
├── api/               Vercel Express entry point
├── prisma/
│   ├── migrations/    PostgreSQL migrations
│   ├── schema/        Prisma models
│   └── seed.ts        Demo accounts and departments
├── src/
│   ├── config/        Environment configuration
│   ├── lib/           PostgreSQL, Redis, Google, and Stripe clients
│   ├── middlewares/   Authentication, validation, and error handling
│   ├── modules/       Auth, users, departments, complaints, assignments, payments, and admin
│   ├── utils/         Shared helpers
│   ├── app.ts         Express setup and routes
│   └── server.ts      Process startup and shutdown
├── tests/             PostgreSQL-backed API tests
├── .env.example
├── biome.json
├── City Complaint API.postman_collection.json
├── package.json
└── vercel.json
```

## Checks and deployment

Run `npm run check` for Biome formatting, linting, and import order. To run `npm test`, export `DATABASE_URL` and `DEMO_ADMIN_PASSWORD` for a **disposable** PostgreSQL database, apply migrations, seed it, and build the backend first.

On Vercel, set the project root to this backend directory. The repository's `vercel.json` routes requests to `api/index.ts`, and the install hook generates the Prisma client. Set `APP_URL` to the public API origin, register the Stripe webhook at `/api/v1/payments/webhook`, and set the signing secret issued for that endpoint. In Postman, update `baseUrl` to the public origin followed by `/api/v1`.

For the assignment submission, include the repository URL, live API URL, collection link, 5–10 minute walkthrough, and dedicated demo admin credentials.

# City_complaint_Backend

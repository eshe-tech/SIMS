# Mizan-Tepi University Campus Portal

## Full Project Documentation

**Project:** Mizan-Tepi University (MTU) Campus Services Portal
**Type:** Full-stack web application (single-page front end + REST API)
**Version:** 1.0.0
**Document basis:** This document is derived directly from the project source code
(`server/`, `shared/`, `src/`, `test/`) and describes the system exactly as it is
implemented.

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [System Overview](#2-system-overview)
3. [Technology Stack](#3-technology-stack)
4. [System Architecture](#4-system-architecture)
5. [Project Structure](#5-project-structure)
6. [Database Design](#6-database-design)
7. [Roles & Access Control](#7-roles--access-control)
8. [Feature Walkthrough](#8-feature-walkthrough)
9. [API Reference](#9-api-reference)
10. [Key Workflows](#10-key-workflows)
11. [Security](#11-security)
12. [Testing & Verification](#12-testing--verification)
13. [Setup, Configuration & Deployment](#13-setup-configuration--deployment)
14. [Limitations & Future Work](#14-limitations--future-work)
15. [Conclusion](#15-conclusion)
- [Appendix A — Demo Accounts](#appendix-a--demo-accounts)
- [Appendix B — File Inventory](#appendix-b--file-inventory)
- [Appendix C — Glossary](#appendix-c--glossary)
- [Appendix D — Full Request Routing Map](#appendix-d--full-request-routing-map)
- [Appendix E — Arrow Flows: Submit → Queue → Receiver](#appendix-e--arrow-flows-submit--queue--receiver)
- [Appendix F — Mermaid Flowcharts (24 Direct Queues)](#appendix-f--mermaid-flowcharts-24-direct-queues)
- [Appendix G — Mermaid: The Two Non-Direct Queues](#appendix-g--mermaid-the-two-non-direct-queues)

---

## 1. Introduction

### 1.1 Purpose

The **Mizan-Tepi University Campus Portal** is a runnable campus-services
application that digitises the day-to-day academic and administrative
interactions between a university's students, academic staff, and its
administrative offices. It provides a single web portal where each campus role
signs in and sees exactly the pages and work queues that belong to that role.

The system is an **MVP (minimum viable product) / starter application** intended
for local evaluation and demonstration. It is not a complete production
university ERP.

### 1.2 Problem Statement

University campuses handle a large number of routine requests — transcripts,
enrollment letters, certificates, grade appeals, course changes, dormitory
applications, club and event approvals, internships, thesis tracking,
graduation, and clearance. When these are handled on paper or by e-mail they are
hard to route, track, and audit, and the student rarely knows which office owns
their request or what the current status is.

This project addresses that by providing:

- **One submission point per request type**, with the system forwarding each
  request to the office that actually owns the work.
- **A visible status** for every request, for both the student and the office.
- **A tangible outcome** for the common document requests: a printable,
  QR-verifiable transcript, enrollment letter, or certificate that can be saved
  as a PDF.
- **An audit trail** of sensitive actions (grades, payments, clearance, holds,
  account changes).

### 1.3 Objectives

1. Cover the campus roles requested by the institution with a real, working
   workspace for each (23 roles, 26 work-queue modules).
2. Implement the core academic flows end to end: onboarding/admissions, course
   registration, attendance, grading, transcripts, fees, clearance, and holds.
3. Route each student request to its owning office and let only that office
   update it.
4. Produce tangible, downloadable documents (transcript, enrollment letter,
   certificate of enrollment) with an **Official** stamp that unlocks once the
   matching request is completed.
5. Enforce role-based access control on every API endpoint and every page.
6. Keep an auditable log of sensitive operations.

### 1.4 Scope

**In scope**

- Email + password authentication with JSON Web Tokens.
- A first-login admission/onboarding workflow for every role except the
  Admissions Officer, gated until approved.
- Student self-service: profile, digital ID, course add/drop, timetable, degree
  audit, grades & GPA, transcript, letters & certificates, evaluations, fees,
  attendance, holds, clearance, and student requests.
- Campus Security: an operational dashboard, zone-based campus-ID checks with
  access audit records, visitor/vehicle passes, patrol checkpoints, incident
  response and referrals, emergency logs, maintenance reports, lost-and-found
  custody, equipment registers, and shift handovers.
- Cafeteria: menus and meal-plan requests, Finance-approved sponsorships,
  QR/student-ID meal scans with per-period duplicate and daily plan-limit checks,
  simulated pay-per-meal receipts, stock movements, food-safety checks,
  feedback triage, notifications, and audit records.
- Laboratory / Property: lab rooms and asset records, tagged-asset transfers,
  expiring lab-specific training, collision-checked and safety-gated bookings,
  equipment loans and condition-checked returns, calibration due-date guards,
  unsafe-asset quarantine, maintenance/incident reporting, and equipment-aware
  Laboratory clearance.
- Instructor: classes, roster, attendance (manual **and** automatic via a
  digital-ID wall scanner), grade entry, at-risk alerts, teaching-services queue.
- Office work queues for all 23 roles / 26 modules.
- Registrar, Department Head, Dean, Advisor, Admissions, Finance, Library,
  Dormitory, Laboratory, Student Affairs, Security, Clinic, Cafeteria, IT, HR,
  Research, Career/Alumni, Quality Assurance, Executive, and Parent/Guardian
  functionality as role-specific queues and views.
- Document generation and QR verification.
- An audit log.

**Out of scope (explicitly simulated or deferred)**

- Real payment settlement (payments are recorded in the database only).
- Official, cryptographically-signed PDF generation (printing uses the
  browser's "Save as PDF").
- Real institutional identity management / SSO.
- Full electronic health-record, pharmacy, laboratory, and counselling
  management. Limited Clinic workflows keep clinical notes encrypted and
  assigned-clinician scoped, but they are not a certified EHR.
- Physical gate/readers, cameras and alarms; external emergency notifications;
  offline device control; evidence/footage storage and release; and policy-led
  retention/deletion. Campus Security job-level roles (gate, supervisor,
  control-room, head) are not separately modeled; the current workspace uses
  the shared `campus_security` role.
- Cafeteria integrations with Finance invoices/payment settlement, Housing and
  Registrar eligibility, procurement and suppliers, health-handler clearance,
  offline scanners, sensors, food traceability/recall, year-end close, and
  cashier/storekeeper/manager role separation.
- Laboratory / Property integrations with procurement, course eligibility,
  physical door access, chemical/hazardous-material controls, offline scanning,
  disposal-committee approvals, asset depreciation, and distinct
  technician/property/safety roles.

### 1.5 Intended Users

| User | What they get |
| --- | --- |
| **Student** | Self-service academic portal and request submission. |
| **Faculty / Instructor** | Class and attendance management, grading, teaching queue. |
| **Department Head** | Department planning, offerings, student records, clearance. |
| **School / College Head (Dean)** | School-level approvals and appeals. |
| **Registrar** | Central academic records, documents, holds, audit, student-request queue. |
| **Academic Advisor** | Advising, course plans, student-request queue. |
| **Admissions Officer** | Review, approve, and reject applications. |
| **Administrative offices** | Dedicated work queues for their function. |
| **University Executive** | KPIs, policy/senate decisions, audit. |
| **Parent / Guardian** | Read-only summary of a linked student. |

### 1.6 Terminology

- **Role** — one of the 23 campus identities; determines pages and permissions.
- **Module** (`moduleKey`) — a named work queue belonging to one or more roles
  (e.g. `housing`, `student-requests`, `library-services`).
- **Category** — a request/work-item type inside a module (e.g. `transcript`,
  `roommate`, `grade-appeal`).
- **Work item** — a row in `campus_workflows`: a submitted request with a status.
- **Routed request** — a student request whose category is forwarded from the
  central `student-requests` queue to its owning office.
- **Official document** — a transcript/letter/certificate stamped "official"
  once the matching request reaches `approved`/`completed`.

---

## 2. System Overview

### 2.1 What the system does

The portal is a role-driven application. A user signs in, and the front end asks
the API who they are (`GET /api/auth/me`) and then renders a navigation menu
built from a **static role → modules map** plus a set of **base pages**. Every
API call carries a JWT; the server independently re-checks the caller's role
against the `allow(...)` list on each route, so the front end never has the
final say on permissions.

Behind the pages is a set of shared "office queues" (`campus_workflows`). A
student submits a request once; the system determines the **owning office** from
the request category and forwards it there. Offices see their own items plus any
student requests routed to them, and only the owning office can change status.

### 2.2 Roles at a glance

The system defines **23 roles** (`shared/roles.js → roleDefinitions`):

Student · Faculty/Instructor · Department Head · Dean · Registrar ·
Admissions Officer · Academic Advisor · Finance · Examination Office · Library ·
Dormitory/Housing · Student Affairs · Campus Security · Health Clinic ·
Cafeteria Services · Laboratory/Property · IT Administrator · HR Office ·
Research/Postgraduate · Career/Alumni · Quality Assurance · University Executive ·
Parent/Guardian.

Each role has exactly one fixed demo account (`<name>@campus.test`) and a set of
assigned work-queue modules.

### 2.3 High-level feature map

```
                         ┌─────────────────────────────────────────────┐
                         │        Mizan-Tepi University Portal          │
                         └─────────────────────────────────────────────┘
                                            │
        ┌───────────────────┬───────────────┼───────────────┬───────────────────┐
        │                   │               │               │                   │
   ┌─────────┐        ┌───────────┐   ┌───────────┐   ┌───────────┐      ┌─────────────┐
   │ Student │        │ Academic  │   │ Registrar │   │  Campus   │      │  Executive  │
   │  Portal │        │   Staff   │   │  / Docs   │   │  Offices  │      │  / Guardian │
   └─────────┘        └───────────┘   └───────────┘   └───────────┘      └─────────────┘
   • Overview          • My classes    • Directory     • Finance           • KPIs
   • Digital ID        • Attendance    • Transcripts   • Library           • Policy/senate
   • Registration      • Grading       • Certificates  • Housing           • Audit
   • Timetable         • At-risk       • Holds         • Lab/Property      • Guardian
   • Degree audit      • Teaching      • Audit log     • Affairs           │  summary
   • Grades/GPA        │  services     • Student       • Security
   • Transcript        │               │  requests     • Clinic/Cafeteria
   • Letters/certs     └───┐           │               • IT / HR
   • Evaluations           │           │               • Research/Career
   • Fees                  │           │               • Quality
   • Attendance ───────────┘           │
   • Holds / Clearance                 │
   • Student requests ─────────────────┘ (routed to owner offices)
```

---

## 3. Technology Stack

### 3.1 Frontend

| Concern | Choice |
| --- | --- |
| Library | **React 18** (`react`, `react-dom`) |
| Language | **JavaScript (JSX)** — no TypeScript |
| Styling | **Plain CSS** (`src/styles.css`, ~990 lines) with CSS variables |
| Build tool / dev server | **Vite 6** (`@vitejs/plugin-react`) |
| State | React hooks (`useState`, `useEffect`, `useCallback`, `useRef`) |
| HTTP | Native `fetch` wrapped in `src/api.js` |
| Routing | **No router library** — a single `page` state string drives `renderPage()` |
| Icons | Inline SVG paths in an `iconPaths` map |

### 3.2 Backend

| Concern | Choice |
| --- | --- |
| Runtime | **Node.js 20+** (ES modules, top-level `await`) |
| Framework | **Express 4** |
| Auth | **jsonwebtoken** (JWT, HS256) |
| Passwords | **bcryptjs** (cost factor 12) |
| Security headers | **helmet** |
| CORS | **cors** (origin = `CLIENT_ORIGIN`) |
| Rate limiting | **express-rate-limit** (login route) |
| Config | **dotenv** |

### 3.3 Database

| Concern | Choice |
| --- | --- |
| Engine | **MySQL 8.0+** |
| Driver | **mysql2/promise** (connection pool, named placeholders, `decimalNumbers`) |
| Schema management | Idempotent `CREATE TABLE IF NOT EXISTS` + lightweight `ALTER` migrations at startup |
| Seed data | Created on first API start (demo accounts, courses, sections, enrollments, invoice, clearance, hold) |

### 3.4 Tooling & scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the API (`node --watch`) and Vite dev server together via `concurrently`. |
| `npm run dev:server` | API only, with file watching. |
| `npm run dev:client` | Vite dev server only. |
| `npm run build` | Production front-end bundle into `dist/`. |
| `npm start` | API server only. |
| `npm run check` | `node --check` syntax validation of the three main server files. |
| `npm test` | Runs the Node test runner (`node --test`) over `test/`. |

### 3.5 Dependency list (from `package.json`)

**Dependencies:** `bcryptjs ^2.4.3`, `cors ^2.8.5`, `dotenv ^16.4.7`,
`express ^4.21.2`, `express-rate-limit ^7.5.0`, `helmet ^8.0.0`,
`jsonwebtoken ^9.0.2`, `mysql2 ^3.12.0`, `react ^18.3.1`, `react-dom ^18.3.1`.

**Dev dependencies:** `@vitejs/plugin-react ^4.3.4`, `concurrently ^9.1.2`,
`vite ^6.0.7`.

**Override:** `shell-quote ^1.12.0` (transitive security pin).

---

## 4. System Architecture

### 4.1 Architectural style

The application follows a **three-tier, client–server architecture**:

1. **Presentation tier** — a React single-page application served by Vite
   (dev) or the built `dist/` bundle (production).
2. **Application tier** — an Express REST API that owns all business rules,
   authentication, and authorisation.
3. **Data tier** — a MySQL database accessed through a pooled `mysql2`
   connection.

The front end and API are **separate processes** during development. Vite
proxies `/api/*` to the API on port `4000` (`vite.config.js`), so the browser
only ever talks to one origin and there are no CORS issues in the browser
(other than the API's own `cors` configuration).

### 4.2 Component diagram

```
┌──────────────────────────────────────────────────────────────┐
│                         Browser (SPA)                         │
│                                                              │
│  src/main.jsx ─► src/App.jsx                                  │
│    ├─ Login / Toast / App shell (sidebar + topbar)           │
│    ├─ getNavigation(role)  ← baseNavigation + role modules   │
│    ├─ renderPage()  → page components (Dashboard, Courses,   │
│    │                  Transcript, Documents, … )             │
│    └─ WorkspacePage(moduleKey) → generic office queue        │
│                                                              │
│  src/api.js  ── fetch('/api/...', Bearer <token>)            │
└───────────────┬──────────────────────────────────────────────┘
                │  HTTP  (Vite proxies /api → :4000)
┌───────────────▼──────────────────────────────────────────────┐
│                    Express API  (server/index.js)            │
│                                                              │
│  helmet → cors → express.json                                │
│  POST /api/auth/login   (rate-limited, issues JWT)           │
│  app.use('/api', authenticate)   ← every later route          │
│    ├─ allow(...roles)   per-route role gate                  │
│    ├─ workspace routes  (queue read/create/update)           │
│    ├─ academic, fees, clearance, ID, admissions, docs        │
│    └─ writeAudit(...)   audit trail                          │
│  error handler (status-coded JSON)                           │
└───────────────┬──────────────────────────────────────────────┘
                │  mysql2/promise pool
┌───────────────▼──────────────────────────────────────────────┐
│                    MySQL  (database: campus_portal)          │
│  users, students, courses, sections, enrollments,            │
│  attendance(+sessions,+scan_logs), invoices, payments,       │
│  clearances, audit_logs, campus_workflows, guardian_links,   │
│  degree_requirements, registration_holds, course_evaluations,│
│  id_scan_logs, campus_id_cards, admission_applications,      │
│  prerequisites, id_counters            (22 tables)           │
└──────────────────────────────────────────────────────────────┘
```

### 4.3 Request lifecycle

1. The user submits a form / clicks a navigation item.
2. The front end calls `api(path, options)`.
3. `api()` attaches the JWT from `localStorage.campus_token` as
   `Authorization: Bearer <token>` and sends JSON.
4. The API runs global middleware: **helmet** (headers), **cors**, **json body
   parser**.
5. If the route is not public, **`authenticate`** verifies the JWT and sets
   `req.user = { id, role, name, email }`. A `401` triggers the front end to
   clear the session and dispatch a `campus:logout` event.
6. The route handler runs (usually wrapped in `asyncRoute`), optionally guarded
   by **`allow(...roles)`**. Query values are parameterised (`?` placeholders),
   so SQL injection is not possible through inputs.
7. Business logic may run in a transaction (`getConnection` → `beginTransaction`
   → `commit`/`rollback`), and sensitive actions call **`writeAudit`**.
8. The handler returns JSON; errors bubble to the central error handler which
   maps them to `400/401/403/404/409/500` with a human-readable `error` message.

### 4.4 Authentication & session flow

- **Login:** `POST /api/auth/login` looks the user up by email, compares the
  password with bcrypt, signs an 8-hour JWT `{ id, role, name, email }`, writes a
  `login` audit row, and returns `{ token, user }`.
- **Session on the client:** the token and a cached `user` object are stored in
  `localStorage` (`campus_token`, `campus_user`). On reload, the app re-verifies
  the session with `GET /api/auth/me`.
- **Onboarding gate:** a user whose `onboarding_status !== 'complete'` (and whose
  role is an onboarding role, i.e. every role except `admissions_officer`) sees
  only **Admissions** and **My profile**; the navigation and `renderPage()` both
  enforce this.
- **Logout:** clears `localStorage` and resets to the login screen; a `401`
  anywhere logs the user out automatically via the `campus:logout` event.
- **Token types:** the environment also mints short-lived *content* tokens for
  QR verification — `campus_id` (12 h), `transcript` (30 d), and `document`
  (30 d). These are verified by public `/verify` endpoints.

### 4.5 Frontend architecture (`src/App.jsx`, ~6,650 lines)

The whole client lives in a small number of files; the bulk is one `App.jsx`
containing the shell plus every page component.

- **`App()`** — the root. Holds `user`, `page`, `toast`, and `sidebarOpen`
  state. Restores the session, provides `notify()` toasts, and renders the
  shell (sidebar + topbar + `renderPage()` + footer).
- **`baseNavigation`** (lines 10–97) — per-role arrays of `[label, pageKey]`
  for pages that are not backed by a work-queue module.
- **`getNavigation(role, user)`** — merges `baseNavigation[role]` with one link
  per assigned module (`getRoleModules(role)`), deduplicates, and injects a
  **Digital ID** link for roles that don't already have one.
- **`iconPaths`** — inline SVG for every page/module key; `Icon({ name })` looks
  it up with a fallback.
- **`renderPage()`** — a role-aware switch that returns the right page
  component. Any page key that matches a module falls through to
  **`WorkspacePage`**, the generic office-queue UI, except Housing Office which
  uses its dedicated `HousingOfficePage`.
- **`WorkspacePage`** — fetches `GET /api/workspace/:moduleKey`, shows the
  module's items and categories, lets authorised users create items and change
  status/priority, uses `item.category_label` for readable labels, and surfaces
  the server's routing `message` in the toast.
- **`StudentHousingPage`** — students submit and track a term application, inspect
  their assignment, report facilities issues/incidents, submit room inspections,
  and request checkout.
- **`HousingOfficePage`** — has Overview, Applications & requests, Dorm
  management, Residence operations, Facilities & safety, Policies & fees, and
  Office work sections. It supports application decisions, room/bed inventory,
  check-in/out, keys, visitors, work orders, incident and inspection reviews,
  safety checks, and housing fee policy.
- **Specialised pages** include `TranscriptPage` and `DocumentPage` (printable
  documents with QR and an Official stamp), `StudentIdPage` (printable campus
  card), `AdmissionsOfficePage`, `AdmissionPage` (onboarding form + camera),
  `CoursePage`, `TimetablePage`, `GradesPage`, `DegreeAuditPage`,
  `EvaluationsPage`, `FeesPage`, `AttendancePage`, `AttendanceKioskPage`,
  `HoldsPage`, `ClearancePage`, `StudentsPage`, `InstructorPage`, `AtRiskPage`,
  `AuditLogsPage`, `GuardianPage`, `UserManagementPage` (`src/UserManagement.jsx`),
  the Registrar pages (`RegistrarRecordsPage`, `RegistrarDocumentsPage`,
  `RegistrarArchivePage`, `RegistrarReportsPage`, `RegistrarHandoverPage`,
  `AcademicCalendarPage`), and `ProfilePage`.
- **`NotificationCenter`** — the topbar bell. Polls
  `GET /api/notifications?limit=30` every 15 s, shows the unread count, marks a
  notification read with `POST /api/notifications/:id/read`, and on click
  navigates to `notification.module_key` and focuses `entity_id`
  (`WorkspacePage` opens that row). Legacy notifications without a module are
  mapped by type to the closest page for the signed-in role.

### 4.6 Backend structure (`server/index.js`, ~7,900 lines)

- **Setup:** helmet, cors, `express.json({ limit: '8mb' })`, login rate limiting
  (10 attempts per 15 minutes), account lockout after 5 failed attempts.
- **Helpers:** `asyncRoute` (async error forwarding), `fail(status, message)`,
  `authenticate`, `allow(...roles)`, `requireAdmin`, `getStudentId`,
  `notifyUser`/`notifyStudent`/`notifyRole`, `allocateDormBed`,
  `releaseDormBed`, `weekdayName`, `mysqlDateTime`, `attendanceGraceEnd`,
  `finalizeAttendanceSession(s)`, `resolveScannedCard`, `photoUrl`,
  `decodePhoto`/`decodeDocument`, and the transcript/document builders.
- **Public routes:** `GET /api/health`, `POST /api/auth/login`,
  `POST /api/auth/forgot-password`, `GET /api/student-id/verify`,
  `GET /api/transcript/verify`, `GET /api/document/verify`.
- **Protected routes:** everything else, after `app.use('/api', authenticate)`.
- **Modules & routing:** imported from `shared/roles.js`
  (`moduleDefinitions`, `canReadModule`, `canCreateModule`, `canManageModule`,
  `requestCategoriesForModule`, `requestOwner`, `requestCategoryLabels`).
- **Error handler:** maps thrown errors (and MySQL `ER_DUP_ENTRY`) to status-coded
  JSON.

---

## 5. Project Structure

### 5.1 Directory tree

```
USMS/
├─ index.html              # Vite HTML entry (title, #root, loads src/main.jsx)
├─ vite.config.js          # Vite + React plugin; proxies /api → :4000
├─ package.json            # Scripts and dependencies
├─ .env.example            # Template for environment configuration
├─ README.md               # Quick-start and feature coverage
├─ DOCUMENTATION.md        # This document
├─ shared/
│  ├─ roles.js             # Single source of truth: roles, modules, routing
│  ├─ academic.js          # Registration rules (prerequisites, credit ceiling)
│  ├─ calendar.js          # Academic-year / term date validation
│  └─ onboarding.js        # Applicant lock (Admissions + My profile only)
├─ server/
│  ├─ index.js             # Express API (all routes + business logic)
│  └─ db.js                # MySQL pool, schema, migrations, seed data
├─ src/
│  ├─ main.jsx             # React root render
│  ├─ App.jsx              # App shell + all page components
│  ├─ UserManagement.jsx   # Account lifecycle (admin / HR)
│  ├─ api.js               # fetch wrapper (JWT header, 401 handling)
│  └─ styles.css           # All styling (theme tokens, layout, print rules)
└─ test/
   ├─ roles.test.js        # Node test-runner tests for roles/modules/routing
   └─ academic.test.js     # Prerequisite and credit-ceiling rule tests
```

### 5.2 File responsibilities

| File | Responsibility |
| --- | --- |
| `shared/roles.js` | Defines all **23 roles** (`roleDefinitions`), all **27 work-queue modules** (`moduleDefinitions`), permission helpers (`canReadModule`, `canCreateModule`, `canManageModule`, `getRoleModules`), and the student-request routing map (`requestRouting`, `requestOwner`, `requestCategoriesForModule`, `requestCategoryLabels`). Imported by **both** server and client, so role/module rules can never drift. |
| `shared/academic.js` | The database-free half of the registration rules: `MAX_SEMESTER_CREDITS`, `PASS_MARK`, `prerequisiteGaps()`, and `exceedsCreditLimit()`. Used by the register endpoint and covered by `test/academic.test.js`. |
| `shared/calendar.js` | `validateTermDates()` — checks date-only formats and enforces the ordering `registrationStart ≤ registrationEnd ≤ addDropEnd ≤ withdrawalEnd ≤ termEnd`, with all deadlines inside the academic year. Used by the calendar endpoints. |
| `shared/onboarding.js` | `isOnboardingLocked(role, status)` and `canUseBeforeAdmissionApproval()` — the single rule that keeps an unapproved applicant (and only an applicant) on Admissions + My profile. |
| `server/db.js` | Creates the MySQL pool; declares the 64-table schema; runs idempotent migrations (`ALTER`/`ADD COLUMN` only if missing); exposes `nextCardSequence`, `setCardSequence`, `formatCardId`, `ensureCampusCard`, `writeAudit`; seeds demo accounts and sample data in `initializeDatabase()`. |
| `server/index.js` | The entire REST API: middleware, auth, authorisation, 162 route registrations, attendance automation, bed allocation, notifications, transcript/document builders, and the error handler. |
| `src/api.js` | Tiny `fetch` wrapper that adds the `Authorization` header, parses JSON, and logs the user out on `401`. |
| `src/App.jsx` | The whole UI: navigation config, icon library, app shell, login, and every page component. |
| `src/styles.css` | Theme variables, responsive layout, sidebar/topbar, cards, tables, badges, the campus-ID card, the focused-row highlight used by notification deep links, and `@media print` rules for transcripts/letters. |
| `src/UserManagement.jsx` | `UserManagementPage` — admin/HR account lifecycle: search, create, edit role/identity, reset password, disable/enable, plus onboarding status. |
| `src/main.jsx` | Mounts `<App/>` into `#root` under `React.StrictMode`. |
| `test/roles.test.js` | Verifies role/module integrity: 23 unique accounts, every module has valid categories and explicit owner permissions, routing targets valid modules, and the registrar has its own student-request queue. |
| `test/academic.test.js` | Verifies the registration rules: prerequisites are met only by a completed 60+ attempt, and the credit ceiling blocks over-limit registration unless an overload is approved. |

### 5.3 Code statistics

| File | Lines |
| --- | ---: |
| `src/App.jsx` | 6,688 |
| `server/index.js` | 7,887 |
| `server/db.js` | 1,329 |
| `src/styles.css` | 1,167 |
| `shared/roles.js` | 548 |
| `src/UserManagement.jsx` | 202 |
| `test/roles.test.js` | 133 |
| `shared/academic.js` | 91 |
| `shared/calendar.js` | 71 |
| `test/academic.test.js` | 63 |
| `src/api.js` | 27 |
| `shared/onboarding.js` | 17 |
| `index.html` | 14 |
| `src/main.jsx` | 10 |
| `vite.config.js` | 9 |

**System totals:** 23 roles · 27 work-queue modules · 64 database tables ·
162 API route registrations · ~18,300 lines of source (19 automated tests).

---

## 6. Database Design

### 6.1 Overview

The database is MySQL, created and migrated lazily by `server/db.js` at API
startup. The schema uses `CREATE TABLE IF NOT EXISTS`, so starting the API
against an existing database is safe. A small set of `ALTER TABLE` statements
adds columns that were introduced after the initial schema (e.g. attendance
`source`, profile `photo_data`), and drops obsolete ones (the old `username`).
All foreign keys declare explicit `ON DELETE` behaviour.

### 6.2 Entity list (64 tables)

**Identity and accounts**

`users`, `user_profile_ext`, `students`, `guardian_links`, `guardian_consents`,
`schools`, `departments`, `school_dean_appointments`, `advisor_assignments`,
`alumni_profiles`, `id_counters`, `campus_id_cards`, `id_scan_logs`

**Academic structure and delivery**

`courses`, `prerequisites`, `sections`, `degree_requirements`, `enrollments`,
`academic_years`, `academic_terms`, `course_materials`, `course_announcements`,
`course_evaluations`, `faculty_syllabi`, `office_hour_slots`,
`office_hour_bookings`, `faculty_supervisions`, `faculty_supervision_meetings`,
`faculty_advising_notes`, `faculty_portfolio`, `faculty_requests`,
`faculty_grade_submissions`, `faculty_workflow_reviews`, `grade_change_audit`,
`student_status_history`

**Attendance, exams and results**

`attendance`, `attendance_sessions`, `attendance_scan_logs`, `exams`,
`exam_invigilators`, `exam_seats`

**Admissions and workflow**

`admission_applications`, `campus_workflows`, `notifications`,
`registration_holds`, `clearances`

**Finance**

`invoices`, `invoice_items`, `payments`, `fee_structures`,
`discounts_scholarships`, `refunds`

**Housing**

`dorm_blocks`, `dorm_rooms`, `dorm_beds`, `dorm_allocations`,
`housing_policies`, `housing_applications`, `housing_charges`,
`housing_residence_events`, `housing_inspections`, `housing_inspection_items`,
`housing_keys`, `housing_work_orders`, `housing_visitors`, `housing_incidents`,
`housing_safety_checks`, `housing_offline_events`

**Registrar records and governance**

`registrar_documents`, `registrar_record_corrections`,
`registrar_archive_records`, `registrar_archive_access`,
`registrar_handovers`, `registrar_handover_items`, `audit_logs`,
`schema_migrations`

### 6.3 Table reference

#### `users` — every account (all roles)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | INT UNSIGNED PK AI | |
| `name` | VARCHAR(120) | |
| `email` | VARCHAR(190) UNIQUE | Login identifier. |
| `password_hash` | VARCHAR(255) | bcrypt hash. |
| `role` | VARCHAR(40) | One of the 23 role keys. |
| `onboarding_status` | ENUM('complete','incomplete') default 'complete' | Added by migration. |
| `photo_data` | LONGBLOB NULL | Added by migration; profile picture. |
| `photo_type` | VARCHAR(80) NULL | MIME type of the picture. |
| `created_at` | TIMESTAMP | |

#### `students` — student-specific record

`id` PK; `user_id` FK → `users(id)` (UNIQUE, CASCADE); `student_number`
VARCHAR(32) UNIQUE (canonical campus ID, e.g. `MTU-STU-0001`); `program` VARCHAR(120);
`year_level` VARCHAR(20) default `'1'` (holds `1`–`4` **or** the label
`Remedial`).

#### `courses` — course catalogue

`id` PK; `course_code` VARCHAR(24) UNIQUE (e.g. `IS202`); `title` VARCHAR(160);
`credits` TINYINT UNSIGNED.

#### `prerequisites` — which courses a course needs first

`course_id` FK → `courses` (CASCADE) and `required_course_id` FK → `courses`
(CASCADE), together the composite PRIMARY KEY. A row means "to register for
`course_id` you must already have passed `required_course_id` (completed with a
score of 60 or more)". Enforced by `POST /api/courses/:sectionId/register` and
surfaced as a `prerequisites` column by `GET /api/courses`.

#### `sections` — a scheduled offering of a course

`id` PK; `course_id` FK → `courses`; `section_code` VARCHAR(24); `semester`
VARCHAR(40); `instructor_id` FK → `users` (SET NULL); `day_of_week` ENUM;
`start_time`/`end_time` TIME; `room` VARCHAR(50); `capacity` SMALLINT default 40.
Unique: `(course_id, section_code, semester)`.

#### `enrollments` — a student in a section

`id` PK; `student_id` FK → `students` (CASCADE); `section_id` FK → `sections`;
`status` ENUM('enrolled','dropped','completed') default 'enrolled';
`grade_score` DECIMAL(5,2) NULL; `registered_at`. Unique: `(student_id, section_id)`.

#### `attendance` — one mark per student per class date

`id` PK; `enrollment_id` FK → `enrollments` (CASCADE); `class_date` DATE;
`status` ENUM('present','absent','late','excused'); `source`
ENUM('manual','scan','auto') default 'manual'; `scanned_at` DATETIME NULL.
Unique: `(enrollment_id, class_date)`.

#### `attendance_sessions` — one live session per class meeting

`id` PK; `section_id` FK → `sections` (CASCADE); `session_date` DATE;
`started_at` DATETIME; `started_by` FK → `users`; `late_after_minutes` SMALLINT
default 10; `auto_close_at` DATETIME; `closed_at` DATETIME NULL; `status`
ENUM('open','closed') default 'open'. Unique: `(section_id, session_date)`.

#### `attendance_scan_logs` — every wall scan, even before a session opens

`id` PK; `section_id` FK → `sections` (CASCADE); `student_id` FK → `students`
(CASCADE); `enrollment_id` FK → `enrollments` (SET NULL); `session_id` FK →
`attendance_sessions` (SET NULL); `scanned_at` DATETIME; `scanned_date` DATE;
`scanned_by` FK → `users` (SET NULL); `source` ENUM('scan','manual'); `ip`.
Unique: `(section_id, student_id, scanned_date)`.

#### `invoices` / `payments` — fees

`invoices`: `id` PK; `student_id` FK → `students` (CASCADE); `description`;
`amount` DECIMAL(10,2); `balance` DECIMAL(10,2); `due_date` DATE; `created_at`.
`payments`: `id` PK; `invoice_id` FK → `invoices`; `amount` DECIMAL(10,2);
`reference_code` VARCHAR(40) UNIQUE; `paid_at`.

#### `clearances` — office clearance rows

`id` PK; `student_id` FK → `students` (CASCADE); `office`
ENUM('library','finance','dormitory','laboratory','department'); `status`
ENUM('pending','cleared','hold') default 'pending'; `note` VARCHAR(255);
`updated_at`. Unique: `(student_id, office)`.

#### `audit_logs` — sensitive-action trail

`id` BIGINT PK; `actor_id` FK → `users` (SET NULL); `action` VARCHAR(80);
`entity` VARCHAR(80); `entity_id` VARCHAR(80); `details` JSON; `created_at`.

#### `campus_workflows` — the shared office/request queues

`id` BIGINT PK; `module_key` VARCHAR(64); `category` VARCHAR(64); `title`
VARCHAR(160); `details` VARCHAR(1200); `status`
ENUM('open','in_review','approved','rejected','completed','on_hold') default
'open'; `priority` ENUM('low','normal','high','urgent') default 'normal';
`created_by`/`updated_by` FK → `users` (SET NULL); `student_id` FK → `students`
(SET NULL); `created_at`/`updated_at`. Indexes on `(module_key, created_at)` and
`(module_key, student_id)`.

> **Key design note:** student requests are stored with
> `module_key = 'student-requests'`. The **owning office is derived at read time**
> from `category` via `requestRouting`, so no schema change is needed to route a
> request — the same row simply becomes visible to the owning office's queue.

#### `guardian_links`, `degree_requirements`, `registration_holds`, `course_evaluations`, `prerequisites`

- `guardian_links`: links a `parent_guardian` user to a `student_id` with a
  `relationship`; unique per pair.
- `degree_requirements`: `program` + `course_id` in a `requirement_group`
  (e.g. `Core`); unique per pair. Drives the degree audit.
- `registration_holds`: `hold_type` ENUM('financial','library','disciplinary',
  'academic','housing'); `reason`; `active` TINYINT default 1; `placed_by`;
  `cleared_at`. Active holds block course registration.
- `course_evaluations`: one per `enrollment_id` (UNIQUE); `rating` 1–5;
  `comment`; `submitted_at`.
- `prerequisites`: `course_id` + `required_course_id` composite PK, both FKs to
  `courses`. A row means the required course must be passed (completed, 60+)
  before registering. Enforced at registration.

#### `id_scan_logs`, `campus_id_cards`, `admission_applications`, `id_counters`

- `id_scan_logs`: a QR-ID verification log, `location` ENUM('campus-entry',
  'library','cafeteria','exam','other').
- `campus_id_cards`: `user_id` PK; `card_id` (e.g. `MTU-STU-0001` / `MTU-STF-0007`);
  `status` ENUM('active','lost','reissued'); `printed_at`; `lost_reported_at`;
  `reissued_at`; `approved_by`.
- `admission_applications`: `user_id` PK; identity fields; `grade12_score`;
  `document_name/type/size/data` (LONGBLOB); `photo_data/type`; `status`
  ENUM('draft','submitted','approved','rejected'); `student_number`;
  `review_note`; `reviewed_by`; timestamps.
- `id_counters`: `prefix` PK (`STU`/`STF`) + `next_value` — an atomic card-number
  sequence.

### 6.4 Entity relationships

```
users 1──────1 students 1──────* enrollments *──────1 sections *──────1 courses
  │                │                                     │
  │                │                                     └── * degree_requirements ──1 courses
  │                │                                     └── * prerequisites ──1 courses (required)
  │                ├──────* attendance *──1 enrollments
  │                ├──────* attendance_scan_logs
  │                ├──────* invoices ──* payments
  │                ├──────* clearances
  │                ├──────* registration_holds
  │                ├──────* campus_workflows (student_id, nullable)
  │                └──────* guardian_links *──────1 users (guardian)
  ├──────1 campus_id_cards
  ├──────1 admission_applications (user_id)
  └──────* audit_logs (actor_id)
sections 1──────* attendance_sessions 1──────* attendance_scan_logs
enrollments 1──────1 course_evaluations
users 1──────* id_scan_logs (scanned_by)
```

### 6.5 Seeding and migrations

On API startup, `initializeDatabase()`:

1. Runs every `CREATE TABLE IF NOT EXISTS`.
2. Runs guarded `ALTER` migrations (add `onboarding_status`, `photo_data`,
   `attendance.source`, etc.; drop `username`).
3. Creates **one demo account per role** (if a role has no user yet), all with
   the `DEMO_PASSWORD` (`Campus123!` by default).
4. Creates the demo student record (`MTU-STU-0001`, BSc Information Systems,
   year 2) if missing, plus the guardian link for the Parent/Guardian account.
5. Keeps the seeded demo accounts usable: every role is set to
   `onboarding_status = 'complete'` **unless** that user has an application that
   is not yet approved (a draft, a submitted application, or a rejected one).
   Accounts created through the admission form therefore stay locked to the
   Admissions page until the Admissions Office approves them, while the demo
   office accounts can sign in and work immediately.
6. Ensures one campus ID card per role and self-heals the `STU`/`STF`
   counters so a card number can never be duplicated.
7. Seeds 6 courses, 6 sections, 2 enrollments, an invoice, 5 clearance rows
   (library `cleared`, rest `pending`), degree requirements, and a financial
   hold for the demo student.
8. Seeds **prerequisites** and two extra demonstration offerings: `CS201 Data
   Structures` (requires `CS101`) and `IS301 Advanced Database Systems`
   (requires `IS202`), both with a Fall 2026 section.
9. Writes a `seed_demo_accounts` audit row.

### 6.6 Card-ID sequencing

`id_counters` stores the **last number handed out** per prefix.
`nextCardSequence(prefix)` runs inside a transaction, atomically increments the
counter, and returns it, so numbers are gap-free. `ensureCampusCard(userId,
prefix)` uses a MySQL **named lock** (`GET_LOCK`) keyed on the user, so two
simultaneous requests (e.g. React StrictMode double-mount, or two browser tabs)
cannot both reserve a number. This is why card numbers never skip or collide.

---

## 7. Roles & Access Control

Access control has three layers, and they all derive from one file
(`shared/roles.js`):

1. **Page visibility** (client) — `getNavigation()` shows only the role's base
   pages plus its assigned modules.
2. **Queue visibility** (server) — `canReadModule(role, module)` guards
   `GET /api/workspace/:moduleKey`.
3. **Route authorisation** (server) — every endpoint is wrapped in
   `allow(...roles)` and/or checked against module permissions. The front end is
   never trusted.

### 7.1 The 23 roles

| Role key | Label | Fixed demo email | Assigned modules |
| --- | --- | --- | --- |
| `student` | Student | `student@campus.test` | `student-requests`, `medical-leave` |
| `instructor` | Faculty / Instructor | `instructor@campus.test` | `teaching-services` |
| `department_head` | Department Head | `head@campus.test` | `department-planning` |
| `dean` | School / College Head (Dean) | `dean@campus.test` | `school-approvals` |
| `registrar` | Registrar | `registrar@campus.test` | `registrar-services`, `audit-review`, `student-requests` |
| `admissions_officer` | Admissions Officer | `admissions@campus.test` | `admissions` |
| `academic_advisor` | Academic Advisor / Counselor | `advisor@campus.test` | `advising`, `student-requests` |
| `finance` | Finance Office / Bursar | `finance@campus.test` | `finance-operations` |
| `examination_office` | Examination Office | `exams@campus.test` | `examinations` |
| `library` | Library | `library@campus.test` | `library-services` |
| `dormitory` | Dormitory / Housing Office | `housing@campus.test` | `housing` |
| `student_affairs` | Student Affairs / Discipline | `affairs@campus.test` | `student-affairs` |
| `campus_security` | Campus Security | `security@campus.test` | `campus-security` |
| `health_clinic` | Health Clinic | `clinic@campus.test` | `medical-leave`, `clinic-operations` |
| `cafeteria_services` | Cafeteria / Services | `cafeteria@campus.test` | `cafeteria` |
| `laboratory_property` | Laboratory / Property Office | `laboratory@campus.test` | `laboratory-property` |
| `it_administrator` | IT Administrator | `it@campus.test` | `it-services`, `audit-review`, `user-management` |
| `hr_office` | HR Office | `hr@campus.test` | `human-resources`, `user-management` |
| `research_postgraduate` | Research / Postgraduate Office | `research@campus.test` | `research` |
| `career_alumni` | Career Services / Alumni Office | `careers@campus.test` | `career-alumni` |
| `quality_assurance` | Quality Assurance Office | `quality@campus.test` | `quality-assurance` |
| `university_executive` | University President / VP Academic | `executive@campus.test` | `executive-governance`, `audit-review` |
| `parent_guardian` | Parent / Guardian | `guardian@campus.test` | `guardian-summary` |

### 7.2 The 27 work-queue modules

`moduleDefinitions` each declare a `label`, a `description`, a list of
**categories** (the request/work-item types), `managerRoles` (the offices that
own it), `readerRoles`, `creatorRoles`, and flags (`restricted`,
`studentScoped`, `noDetails`).

| Module key | Label | Manager role(s) | Flags |
| --- | --- | --- | --- |
| `student-requests` | Student requests | registrar, academic_advisor | studentScoped, restricted |
| `medical-leave` | Medical leave workflow | health_clinic | studentScoped, restricted, noDetails |
| `teaching-services` | Teaching services | instructor | restricted |
| `department-planning` | Department planning | department_head | restricted |
| `school-approvals` | School approvals | dean | restricted |
| `registrar-services` | Registrar services | registrar | — |
| `campus-holds` | Registration & document holds | registrar, finance, library, student_affairs | restricted, studentScoped |
| `audit-review` | Audit & compliance log | registrar, it_administrator, university_executive | restricted |
| `admissions` | Admissions operations | admissions_officer | restricted |
| `advising` | Advising & counseling | academic_advisor | restricted, studentScoped |
| `finance-operations` | Finance operations | finance | restricted |
| `examinations` | Examination operations | examination_office | restricted, studentScoped |
| `library-services` | Library services | library | restricted, studentScoped |
| `housing` | Housing operations | dormitory | studentScoped, restricted |
| `student-affairs` | Student affairs | student_affairs | restricted, studentScoped |
| `campus-security` | Campus security | campus_security | restricted |
| `clinic-operations` | Clinic operations | health_clinic | restricted, noDetails |
| `cafeteria` | Cafeteria services | cafeteria_services | restricted |
| `laboratory-property` | Laboratory & property | laboratory_property | — |
| `it-services` | IT services | it_administrator | restricted |
| `human-resources` | Human resources | hr_office | restricted |
| `user-management` | User & account management | hr_office, it_administrator | restricted |
| `research` | Research & postgraduate | research_postgraduate | restricted, studentScoped |
| `career-alumni` | Career & alumni services | career_alumni | studentScoped, restricted |
| `quality-assurance` | Quality assurance | quality_assurance | restricted |
| `executive-governance` | Executive governance | university_executive | restricted |
| `guardian-summary` | Linked student summary | *(none — read-only)* | restricted |

**Flags explained**

- `restricted` — the module is **not** automatically readable by the Dean /
  University Executive (leaders are added to `readerRoles` only for
  non-restricted modules).
- `studentScoped` — items can be linked to a `student_id`; a student sees only
  their own rows.
- `noDetails` — the module stores status only (no free-text details), used for
  medical/privacy-sensitive queues.

### 7.3 How a work-queue module works (mechanics)

A module is **not** hand-written code — it is a *configuration object* produced
by the `office()` factory in `shared/roles.js`. All 26 modules share the same
shape and the same runtime behaviour; only their labels, categories, and role
lists differ.

**Definition anatomy:**

```js
office(key, label, description, categories[], managerRoles, options)
  → {
      key,                 // 'housing', 'student-requests', …
      label,               // display name
      description,         // what the queue is for
      categories[],        // the request/work-item types inside the queue
      managerRoles[],      // offices that own and update the queue
      readerRoles[],       // managerRoles ∪ explicit readers ∪ (dean, executive) unless restricted
      creatorRoles[],      // who may create items (defaults to managerRoles)
      studentScoped?,      // items can be tied to a student_id
      restricted?,         // exclude the Dean/Executive as default readers
      noDetails?           // status-only queue (no free-text details)
    }
```

**Storage — one table for all queues.** Every module's items are rows in the
single `campus_workflows` table, grouped by `module_key` (and typed by
`category`). There is no per-module table, so adding a module never changes the
schema.

```
campus_workflows
  id | module_key | category | title | details | status | priority
     | created_by | updated_by | student_id | created_at | updated_at
```

**The same three endpoints drive every module:**

| Verb | Route | Guard | Effect |
| --- | --- | --- | --- |
| GET | `/api/workspace/:moduleKey` | `canReadModule` | List the queue (+ routed student requests), with `category_label` and `routed`. |
| POST | `/api/workspace/:moduleKey` | `canCreateModule` | Create an item; validates the category and records a receipt for linked students. |
| PATCH | `/api/workspace/:moduleKey/:id` | `canManageModule` + row ownership | Update status and record the public response; a response is required for every status change. |
| GET | `/api/dashboard` | Student | Includes all of the student's requests, statuses, and office responses. |
| GET | `/api/housing/me` | Student | Current housing application/allocation, work orders, inspections, keys, policies, and housing invoices. |
| POST | `/api/housing/applications` | Student | Submit an eligible term application with room type and housing-rule acceptance. |
| POST | `/api/housing/applications/:id/decision` | Dormitory | Review, waitlist, reject, or approve; approval allocates a matching free room and bills configured initial fees. |
| POST | `/api/housing/me/work-orders` | Student | Report a maintenance, damage, cleaning, safety, accessibility, or other issue. |
| POST | `/api/housing/me/inspections` | Student | Submit a move-in or move-out condition inspection for an active allocation. |
| POST | `/api/housing/me/residence-events` | Student | Request checkout for an active allocation. |
| GET | `/api/housing/workbench` | Dormitory | Applications, residence events, work orders, visitors, inspections, keys, incidents, safety checks, policies, and charges. |
| POST/PATCH | `/api/housing/residence-events` and `/:id/complete` | Dormitory | Record residence events and complete checkout after required inspection and key return. |
| POST/PATCH | `/api/housing/keys` and `/:id` | Dormitory | Issue or return keys; lost keys can generate finance invoices. |
| POST/PATCH | `/api/housing/visitors` and `/:id/checkout` | Dormitory | Register visitors and record exit. |
| POST/PATCH | `/api/housing/incidents` and `/:id` | Student / Dormitory | Submit and review housing incident reports. |
| POST/PATCH | `/api/housing/safety-checks` and `/:id` | Dormitory | Schedule and update building safety checks. |
| PUT | `/api/housing/policies/:roomType` | Dormitory | Configure room eligibility, priority weights, fees, curfew, visitor hours, and stay/cancellation rules. |
| POST | `/api/housing/device-events/sync` | Dormitory | Idempotently sync a bounded batch of gate-reader events; physical device authentication/transport is deployment-specific. |
| GET | `/api/housing/overview` | Dormitory | Occupancy summary, dorm blocks, rooms, beds, and active occupants. |
| POST | `/api/housing/blocks` | Dormitory | Add a dorm block. |
| POST | `/api/housing/blocks/:blockId/rooms` | Dormitory | Add a room and create its available bed spaces. |
| PATCH | `/api/housing/beds/:bedId` | Dormitory | Mark an unoccupied bed available or under maintenance. |
| PATCH | `/api/housing/allocations/:studentId` | Dormitory | Reassign a student to an available bed and notify them. |

**Lifecycle:** every item moves through
`open → in_review → approved / rejected / completed / on_hold`, with a priority
of `low / normal / high / urgent`. Status changes require a response of up to
1,000 characters. The response is visible in the request queue and student's
dashboard; submissions show an initial receipt until the office replies.
Queues order by priority, then newest first.

**Client rendering.** Student navigation includes the dedicated
`StudentHousingPage`; selecting Housing Office renders `HousingOfficePage`,
which combines the routed work queue with application, lifecycle, facilities,
policy, finance, and inventory controls. Other workspaces render the generic
`WorkspacePage`, which reads the endpoint above, shows the module's categories,
and lets authorised users create items and change status/priority.

**Special ("virtual") modules** deviate from the generic path:

| Module | Behaviour |
| --- | --- |
| `guardian-summary` | Rendered by `GuardianPage`, **not** `WorkspacePage`. The workspace GET/POST routes explicitly reject it; its data comes from `/api/guardian/student`. |
| `housing` | Rendered by `HousingOfficePage`; includes term application review, residence lifecycle, facilities/visitor/safety records, fees/policies, routed work items, and dorm inventory. `StudentHousingPage` provides student-facing applications and residence self-service. |
| `audit-review` | A queue whose real data lives in `audit_logs` (populated by `writeAudit` from every module), surfaced to Registrar / IT / Executive. |
| `campus-holds` | Defined and API-accessible to its managers, but **not assigned to any role's navigation**. The user-facing holds screen uses the separate `registration_holds` table via `/api/holds`. |

### 7.4 How the modules relate to each other

The 26 modules form one connected graph through **three kinds of relationship**.

**(a) Structural relationships (definition-level)**

- **Module ↔ Role — many-to-many.** A role lists module keys
  (`roleDefinitions[role].modules`); a module lists roles
  (`managerRoles` / `readerRoles` / `creatorRoles`). This is the primary edge
  type and the reason both `Roles` and `modules` appear on each side.
- **Module ↔ Category — one-to-many.** Each module owns a set of categories
  (the request/work-item types). `requestCategoryLabels` maps any category back
  to a readable label.
- **Module ↔ Data — one-to-many.** `campus_workflows.module_key` groups rows
  into a queue; a module is essentially a *view over a filtered slice* of that
  table.

**(b) Routing relationships (the hub-and-spoke graph)**

`student-requests` is the **hub**. A student submits once there, and
`requestRouting` forwards the item to the owning office's queue. The owning
office sees the row (`routed: true`) and is the only one allowed to update it.

```
                         ┌─────────────────────┐
    student ──submit──▶  │   student-requests  │◀── managed by Registrar + Advisor
                         └──────────┬──────────┘
          ┌───────────────┬─────────┼──────────┬───────────────┐
          ▼               ▼         ▼          ▼               ▼
   school-approvals    housing  student-     career-        research
      (Dean)          (Dorm)    affairs      alumni        (R & P)
    grade-appeal    housing,   club-event   internship     thesis
                    roommate
   ── every other category stays in student-requests ──
```

**(c) Domain relationships (thematic pipelines)**

Beyond routing, modules cluster into functional pipelines where work flows
between offices:

| Pipeline | Modules (in order) |
| --- | --- |
| Student lifecycle | `admissions` → `registrar-services` → `examinations` → `career-alumni` |
| Academic delivery | `teaching-services` → `department-planning` → `school-approvals` |
| Governance & assurance | `school-approvals` / `executive-governance` → `quality-assurance` → `audit-review` |
| Facilities & services | `housing`, `cafeteria`, `laboratory-property`, `library-services`, `campus-security` |
| Student life & welfare | `student-affairs`, `medical-leave` / `clinic-operations` |
| Research | `research` ↔ `teaching-services` (thesis advising) ↔ `library-services` (thesis repository) ↔ `school-approvals` (grants) |
| Finance | `finance-operations` ↔ the `clearances` table ↔ the three clearance offices |

**(d) Overlapping categories = explicit hand-off signals**

Some category keys appear in more than one module; these pairs are where one
office hands work to another:

| Category | Appears in | Meaning |
| --- | --- | --- |
| `curriculum` | department-planning, school-approvals | Department proposes → Dean approves. |
| `grade-change` | school-approvals, audit-review | Approved change is later audited. |
| `graduation` | student-requests, school-approvals, registrar-services | Student applies → Dean lists candidates → Registrar checklists. |
| `accreditation` | school-approvals, quality-assurance | School evidence feeds QA. |
| `recruitment` / `staffing` | department-planning, school-approvals, human-resources | Request → approve → HR acts. |
| `leave` | teaching-services, human-resources | Instructor leave routed to HR. |
| `clearance` | finance-operations, library-services, laboratory-property | Each office clears its own `clearances` row. |
| `club-event` | student-requests, student-affairs | Routed from the hub. |
| `roommate` | student-requests, housing | Routed from the hub. |
| `thesis` | student-requests, research, teaching-services | Routed + advised + registered. |
| `internship` | student-requests, career-alumni | Routed from the hub. |

**(e) Shared ownership & leadership visibility**

- **Shared modules** (more than one role involved): `student-requests`
  (student creates; Registrar + Advisor manage), `medical-leave`
  (student ↔ clinic), `campus-holds` (Registrar/Finance/Library/Affairs),
  `audit-review` (Registrar/IT/Executive), and `guardian-summary` (guardian
  read-only).
- **Leadership edge:** the Dean and University Executive are auto-added to
  `readerRoles` of every **non-restricted** module. This gives them a read-only
  view across the institution without becoming owners — and it is deliberately
  **cut** for `restricted` modules (medical, advising, disciplinary, ID, etc.).

**(f) The clearance chain and the audit spine**

- **Clearance chain:** `student-requests` (`clearance-apply`) upserts five
  `clearances` rows → the Library, Finance, Dormitory, Laboratory and Department
  offices each update their own row via `PUT /api/clearance/:id`. This links the
  student hub to five office modules plus the `clearances` table.
- **Audit spine:** every module's create/update (and dozens of other actions)
  calls `writeAudit`, writing to a single `audit_logs` table. The `audit-review`
  module and the Audit-log page read that spine, so all modules are implicitly
  connected to the audit trail.

### 7.5 Permission helpers

```js
canReadModule(role, module)    // role ∈ module.readerRoles
canCreateModule(role, module)  // role ∈ module.creatorRoles
canManageModule(role, module)  // role ∈ module.managerRoles
getRoleModules(role)           // roleDefinitions[role].modules → module objects
```

`office()` builds each module's `readerRoles` as
`managerRoles ∪ explicit readers ∪ (leaders unless restricted)`, where
`leaders = ['dean', 'university_executive']`. **Only `registrar-services` and
`laboratory-property` are non-restricted**, so the leadership edge adds the Dean
and University Executive to just those two modules; every other module is
`restricted` and limits readers to its managers plus any explicit readers (for
example the student on `student-requests` and `medical-leave`).

### 7.6 Student-request routing

Every student request is submitted **once** through the central
`student-requests` queue. `requestRouting` then forwards specific categories to
the office that owns the work:

| Category | Routed to (owner) |
| --- | --- |
| `grade-appeal` | `school-approvals` — Dean |
| `housing` | `housing` — Dormitory |
| `roommate` | `housing` — Dormitory |
| `club-event` | `student-affairs` — Student Affairs |
| `internship` | `career-alumni` — Career & Alumni |
| `thesis` | `research` — Research & Postgraduate |
| *(all others)* | `student-requests` — Registrar & Academic Advisor |

The "all others" default covers `transcript`, `enrollment-letter`,
`certificate`, `overload`, `withdrawal`, `substitution`, `volunteer-hours`,
`graduation`, and `clearance-apply`.

Helpers: `requestOwner(category)` returns the owning module key;
`requestCategoriesForModule(key)` returns all categories routed to a module;
`requestCategoryLabels` maps category → human label so a routed item still shows
a readable name inside another office's queue.

### 7.7 How routing is enforced (server)

- **Read** — `GET /api/workspace/:moduleKey` adds routed student requests to an
  office's query when `requestCategoriesForModule(moduleKey)` is non-empty, and
  marks each item `routed: item.module_key !== module.key`.
- **Create** — `POST /api/workspace/:moduleKey` computes `ownerKey` from the
  category and returns a `message` naming the destination office.
- **Update** — `PATCH /api/workspace/:moduleKey/:id` allows an office to update
  a row it owns **or** a student request whose
  `requestOwner(category) === module.key`. Otherwise the row is treated as not
  found (`404`), so a non-owning office cannot even see it exists.

### 7.8 The onboarding gate

`shared/onboarding.js` exports `isOnboardingLocked(role, status)`, which is true
when `status !== 'complete'` **and** the role is not `admissions_officer`. A
locked account can reach only **Admissions** and **My profile** — the client
(`getNavigation`, `renderPage`) hides everything else, and `canUseBeforeAdmissionApproval()`
lists the API paths that remain reachable (auth, own profile, own admission
application, notifications). The Admissions Officer is never locked because it
must review the applications that unlock everyone else.

Two different populations meet this gate:

- **Self-registered accounts** (`POST /api/auth/register`) are always inserted
  with `onboarding_status = 'incomplete'`, so a new applicant really does see
  only Admissions + My profile until an admissions officer approves the
  application (which also creates the student record and student number).
- **Seeded demo accounts** are already appointed. `initializeDatabase()` marks
  the 22 staff demo accounts `complete` on every startup, so the Registrar,
  Deans, Department Heads, Finance, Housing, etc. are usable immediately. The
  seeded `student@campus.test` account is the one exception: it stays an
  applicant (`incomplete`) until its application is approved, which is what
  keeps the strict applicant demo intact.

Approval is what flips the flag, and a JWT carries the role of the session in
which it was issued; the user signs in again to receive the full menu. There is
no auto-heal on refresh.

---

## 8. Feature Walkthrough

This section describes each feature as implemented, organised by role. Page keys
refer to the `page` state / navigation keys in `src/App.jsx`.

### 8.1 Authentication, onboarding & profile

**Sign in** (`POST /api/auth/login`) — email + password. The demo student login
is `student@campus.test` / `Campus123!`; every fixed `@campus.test` account uses
the same demo password. Tokens last 8 hours.

**Admission / onboarding form** (`admissions`, page `AdmissionPage`) — this is how
a **new** applicant joins. Any signed-in user can open **Apply for admission**
(the nav entry is shown to the student role, and `renderPage` serves the form to
every non-Admissions role). The form captures identity details, a **profile
picture** (live camera capture via
`CameraCapture`, or upload), and a supporting document, then saves a draft
(`POST /api/admissions/application`) and submits
(`POST /api/admissions/application/submit`). Submitting **creates the
applicant's own account** with the email and password they chose, and moves the
application to that account; the shared demo login remains a clean applicant
form.

- **Student form:** Program, Year level, Previous school, Grade 12 score (%),
  Grade 12 document.
- **Staff form:** Qualification, Experience, Graduated campus, CGPA, Degree
  document.

**Admissions review** (`admissions`, page `AdmissionsOfficePage`) — the
Admissions Officer sees all applications, can open/download the uploaded
document (`GET /api/admissions/applications/:userId/document`) and see the
captured photo, then **approve** or **reject** with a note. Approval
(`POST .../approve`) creates/updates the student record (with the next
`MTU-STU-####` campus/student ID) or, for staff, just activates the account and issues the
digital ID, and sets `onboarding_status = 'complete'`.

**My profile** (`profile`) — shows identity, role, and photo. The picture editor
uses the same camera/upload path (`POST /api/profile/photo`), and a
**Change password** panel (`POST /api/profile/password`) verifies the current
password and requires ≥ 8 characters — except for the fixed demo accounts.
Saving a photo refreshes the sidebar, topbar, dashboard, digital ID, directory,
and review lists immediately (`refreshUser`).

### 8.2 Student features

| Page | Key | What it does |
| --- | --- | --- |
| Overview | `home` | Counts for enrolled courses, outstanding fees, attendance. |
| Digital student ID | `student-id` | ATM-style printable campus card with a QR credential (details in §8.8). |
| Course registration | `courses` | Browse sections, register/drop with rule checks (details in §10.2). |
| Timetable | `timetable` | Weekly schedule from active enrollments. |
| Degree audit | `degree-audit` | Credit progress against `degree_requirements` for the program. |
| Grades & GPA | `grades` | Grade per course, letter grade, and cumulative GPA. |
| Transcript | `transcript` | Printable, QR-verifiable transcript (§8.7). |
| Letters & certificates | `documents` | Enrollment letter & certificate of enrollment (§8.7). |
| Course evaluations | `evaluations` | Anonymous 1–5 rating before grades are released. |
| Fees & payments | `fees` | Invoices, balances, and simulated payments. |
| Attendance | `attendance` | Recent attendance records. |
| Class entry scanner | `attendance-kiosk` | Wall scanner (also usable by students) (§8.3). |
| Holds | `holds` | Active registration holds that block enrollment. |
| Clearance tracker | `clearance` | Library/finance/dorm/lab/department clearance rows (§10.5). |
| Student requests | `student-requests` | Submit & track requests, routed to owner offices (§10.6). |
| Medical leave | `medical-leave` | Status-only medical-leave certificate request. |

### 8.3 Instructor features

- **My classes** (`classes`, `InstructorPage`) — the instructor's sections with
  enrolled counts, a per-date roster, manual attendance entry, grade entry, and
  the **Start attendance / End attendance** controls.
- **Automatic attendance** — see §10.3 for the full lifecycle. In short: the
  instructor starts a session, students scan their digital ID at the wall, and
  the roster fills itself in (present / late / absent) using the *scheduled*
  class start time and a grace window (`late_after_minutes`, default 10). The
  roster auto-refreshes while a session is open and shows how each mark was made
  (`scanned <time>`, `auto absent`, or `manual`).
- **Class entry scanner** (`attendance-kiosk`) — the wall device view; always
  active, lists classes taking attendance plus classes currently in session.
- **At-risk students** (`at-risk`) — students with attendance < 75% or a score
  < 60, with reasons.
- **Teaching services** (`teaching-services`) — a work queue covering syllabus,
  materials, messaging, office hours, at-risk alerts, thesis advising, workload,
  leave/substitute, grade reminders, research profile, question bank,
  invigilation, and assessments.
- **My timetable** (`timetable`) — the instructor's teaching schedule.

**Grade entry** — `PUT /api/instructor/enrollments/:enrollmentId/grade` accepts
0–100, only for the instructor's own sections, and sets the enrollment to
`completed`. Grade letters are derived (A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60, else F).

### 8.4 Registrar, Department Head, Dean & Advisor

- **Student directory** (`students`) — searchable list (Registrar / Department
  Head). Opening a student (`GET /api/students/:id`) shows identity and photo,
  outstanding fees, attendance rate, active holds, course history with grades,
  and office clearance on one screen.
- **Course offerings** (`courses`) — create a catalogue course
  (`POST /api/courses`, code like `BIO101`) and schedule a section
  (`POST /api/sections`: semester, section code, day, start/end, room,
  capacity, instructor). Duplicate sections, room double-bookings, instructor
  clashes, and bad times are rejected with clear messages and are audit-logged.
  New offerings appear immediately for students and for the assigned instructor.
- **Transcripts** (`transcript`) and **Letters & certificates** (`documents`) —
  the Registrar / Department Head / Advisor can open any student's document by
  student number (§8.7).
- **Clearance** (`clearance`), **Fee records** (`fees`), **Holds** (`holds`).
- **Registrar services** (`registrar-services`) — queue for admissions records,
  enrollment processing, official transcript issuance, academic calendar,
  promotion, registration windows, document QR verification, credit transfer,
  duplicate merge, withdrawal/readmission, graduation checklist, diploma log,
  grade-change audit, and alumni handover.

#### Registration rules enforced by `POST /api/courses/:sectionId/register`

A registration attempt is checked in this order, and the first failure stops it:

1. **Registration hold** — an active row in `registration_holds` (financial,
   library, disciplinary, academic, housing) blocks registration with the hold's
   own message. Holds are cleared by the office that placed them
   (`POST /api/holds/:id/clear`).
2. **Prerequisites** — every course that `prerequisites` lists for the target
   course must already be **completed with a score of 60 or more**. Failing this
   returns `409 Prerequisite not met — you must pass CS101 first.`
3. **Credit ceiling** — the student's credits for the same semester, plus the
   new course, may not exceed `MAX_SEMESTER_CREDITS` (24 by default, overridable
   with the `MAX_SEMESTER_CREDITS` environment variable). Exceeding it returns
   `409` naming the projected total and the limit. **An approved
   `overload` request lifts the ceiling** — the student files it in
   `student-requests`, the Registrar or Advisor approves it, and the same
   registration then succeeds.
4. **Capacity** — the section must have a free seat.
5. **Schedule conflict** — two enrolled sections may not overlap on the same day
   of the same semester.

The decision logic for rules 2 and 3 lives in `shared/academic.js`
(`prerequisiteGaps`, `exceedsCreditLimit`), so it is unit-tested in
`test/academic.test.js` and can be reused outside the HTTP layer.

- **Student requests** (`student-requests`) — the central queue the Registrar and
  Advisor manage (§10.6).
- **Audit log** (`audit-logs`) — the most recent 150 sensitive actions
  (Registrar, IT, Executive).
- **Department planning** (`department-planning`) — offerings, workload balance,
  grade moderation, curriculum, student approvals, budget, staff review,
  recruitment, thesis assignment (Department Head).
- **School approvals** (`school-approvals`) — programs, curriculum, cross-dept
  timetable, grade-change approval, dismissal, readmission, graduation lists,
  KPIs, accreditation, staffing, grants, and disciplinary appeals, **plus
  routed grade appeals** (Dean).
- **Advising & counseling** (`advising`) — advisee meetings, course plans,
  probation referrals, welfare referrals (Advisor).

### 8.5 Office work queues

Administrative roles get dedicated queues rendered by the generic
`WorkspacePage`, except the Housing Office, which has a dedicated dashboard for
applications, requests, and dorm inventory. Staff can create items from their
module's categories and move them through
`open → in_review → approved / rejected / completed / on_hold`, and set priority.
Examples:

| Office | Module | Sample categories |
| --- | --- | --- |
| Finance | `finance-operations` | scholarship/waiver, installment, loan, refund, penalty, reconciliation, clearance, cashier close |
| Library | `library-services` | catalog, circulation, fine, reservation, digital access, thesis repository, clearance |
| Dormitory | `housing` | dorm applications, routed roommate requests, room/bed inventory and allocation, swaps, check-in/out, inventory, maintenance, visitor/curfew, dorm fee |
| Student Affairs | `student-affairs` | club/event approval, discipline, hearing, counselling referral, special-needs, complaint, lost & found |
| Security | `campus-security` | zone-based campus ID checks, visitors, vehicle passes, patrols, incidents/referrals, emergencies, maintenance, lost & found, handovers, event safety reviews |
| Clinic | `clinic-operations` | appointment, prescription, medical leave status, vaccination (**status only**) |
| Cafeteria | `cafeteria` | meal plan, sponsored meals, meal count |
| Lab/Property | `laboratory-property` | lab booking, equipment checkout, asset inventory, maintenance, safety training, lab clearance |
| IT | `it-services` | routed student account/password/Wi-Fi/technical support, account/role request, backup/restore test, system incident, integration failure, change/release request, access review, handover |
| HR | `human-resources` | staff-record workflow, contract/renewal, leave, attendance, recruitment/onboarding, job changes, probation, payroll-input tracking, training, performance, promotion, grievance/discipline, exit clearance, retention, handover |
| Research/PG | `research` | candidature/registration, supervision, proposal, ethics/permit status, progress/milestones, thesis/examination, defense/corrections, repository, grants, outputs, integrity status, handover |
| Career/Alumni | `career-alumni` | career guidance, employer verification, job posting, internship, placement reports, career events, graduate transition/tracer, alumni records/consent/events, mentoring, volunteering, giving, verification referrals, reporting, handover |
| Quality Assurance | `quality-assurance` | aggregate published-grade/evaluation indicators, quality framework, program review, audits, accreditation, compliance, improvement actions, risk, reporting, handover |
| Executive | `executive-governance` | MFA-protected university-wide aggregate overview; strategic goals, policy, budget priorities, academic decisions, risk, reporting and handover workflow |
| Registrar / IT / Executive | `audit-review` | grade-change, payment, clearance, hold, account, policy |

### 8.6 Parent / Guardian

Page `guardian-summary` (`GuardianPage`) supports multiple existing guardian
links. It shows basic student identity and only those attendance, published
grade, fee-balance, and clearance summaries the student has explicitly shared.
Each category defaults to private. Students manage per-guardian sharing from
**My profile**; a change is audited and the guardian receives a generic access
change notice. Draft grades and sensitive clinical, counseling, advising, and
disciplinary details are never returned by this summary. The page is read-only;
guardian links must currently be created outside the portal.
The portal does not yet implement guardian invitations/identity verification,
Registrar link approval or custody restrictions, age-of-majority/legal override
rules, payment-only sponsor accounts, payment processing, consent forms,
parent messaging/appointments, emergency notifications, or account/device
management. Student sharing settings currently apply to all linked students
without age-specific policy evaluation; institutions must not treat them as a
replacement for legal guardian rules.

### 8.7 Documents: transcript, enrollment letter, certificate

Three printable, QR-verifiable documents share one design:

- **Transcript** — `buildTranscript()` groups the student's graded enrollments by
  semester, computes per-semester GPA and a cumulative GPA, and derives standing
  (Distinction ≥ 3.5, Good standing ≥ 2.0, else Academic warning).
- **Enrollment Letter** and **Certificate of Enrollment** — `buildDocument()`
  reuses `buildTranscript()` for identity, then writes type-specific paragraphs
  using the latest semester's registration (course count, credit hours, GPA).
  A `studentYearLabel()`/`levelPhrase` pair renders `Year N` or `Remedial`
  correctly.

**Official gating.** A transcript/letter/certificate is stamped **official**
when the matching request (`category` = `transcript`, `enrollment-letter`, or
`certificate`) is `approved` or `completed` — **or** whenever a staff member
(Registrar / Department Head / Advisor) generates it, who always see the
official version. A student's own copy is "unofficial" until their request is
completed.

**Verification.** Each generated document embeds a JWT (`typ: 'transcript'` or
`'document'`) as a QR payload. Public endpoints
(`GET /api/transcript/verify`, `GET /api/document/verify`) validate it and
return the holder's name, number, program, and (for transcripts) GPA and
credits.

**Download / print.** "Download" calls `POST /api/transcript/download` (or
`/api/document/download`, which audit-logs the action) and the page prints via
the browser's print dialog, whose **Save as PDF** produces the file. Print CSS
in `styles.css` renders a university header, an identity block, the QR code, and
the official/unofficial stamp.

### 8.8 Digital student ID

`StudentIdPage` renders an ATM-style card using `GET /api/student-id`:

- **Campus ID** — students get `MTU-STU-####` and staff get `MTU-STF-####`; each person's card ID is their student or staff identifier (`cardPrefix`).
- **QR credential** — a 12-hour `campus_id` JWT. Anyone can verify it at
  `GET /api/student-id/verify`, which also logs the scan
  (`id_scan_logs`) with a `location`.
- **One-time print** — `POST /api/student-id/print` marks `printed_at`; a card
  can be printed once, after which reissue is required.
- **Lost & reissue** — a holder reports a lost card
  (`POST /api/student-id/report-lost`); the Registrar / IT see lost reports
  (`GET /api/student-id/lost-reports`) and enable a replacement
  (`POST /api/student-id/reissue`), which clears `printed_at`/`lost_reported_at`
  and sets the card active again. A lost card is rejected at the scanner.
- **Uses** — students: campus entry, library, cafeteria, exams; staff: campus
  entry.

### 8.9 Fees, holds & clearance

- **Fees** (`fees`) — invoices with amount/balance/due date and a derived status
  (paid / partial / due). `POST /api/fees/:invoiceId/pay` records a **simulated**
  payment in a transaction, cannot exceed the balance, and audit-logs the
  transaction.
- **Holds** (`holds`) — active registration holds (financial, library,
  disciplinary, academic, housing). Registrar / Finance / Library / Student
  Affairs can place (`POST /api/holds`) and clear
  (`PATCH /api/holds/:id/clear`) them. Students see their own. Active holds
  block course registration.
- **Clearance** (`clearance`) — five office rows per student. Offices with the
  matching permission can update the status of **their own** office's rows only
  (`PUT /api/clearance/:id`); a finance user cannot clear a library row.

### 8.10 Cross-cutting features

- **Clearance chaining** library → finance → dormitory → laboratory →
  department.
- **Student-request routing** (§7.6, §10.6).
- **Clearance applications create real rows** — submitting `clearance-apply`
  upserts five `pending` clearance rows (preserving any existing `cleared`).
- **QR ID verification & scan logging.**
- **One-time-print campus IDs** with a lost/reissue workflow for every role.
- **Approval-oriented queues** for sensitive academic/administrative actions.
- **Holds that block registration.**
- **Audit log** for Registrar, IT, and Executive.
- **Role-restricted queues** — medical, advising, discipline, and similar data
  are not broadly visible.

### 8.11 Student Affairs: confidential cases, student life & safety

- Students may submit non-anonymous or anonymous concerns, request separate
  welfare support, respond to delivered allegation notices before the deadline,
  review decisions, appeal eligible decisions, acknowledge the conduct code,
  join active clubs, request events, and view programs.
- Reports expose limited metadata before claim. Case details are available to
  the assigned investigator and non-conflicted hearing members; case access is
  logged. Welfare referrals use separate tables and assigned-staff access.
- The case workflow records allegations, investigation summaries, notice
  delivery and response deadlines, hearing membership and conflict declarations,
  findings, decisions, independent confirmation for dismissal, and independent
  appeal outcomes. Appeals suspend sanctions until disposition. Once final, fines
  and compensation create Finance invoices; suspension/dismissal sanctions can
  place disciplinary registration holds. Time-bounded holds are cleared by the
  server's periodic sanction processor.
- Student Affairs staff accounts require MFA. Handover acceptance reassigns the
  linked cases and rejects recipients previously involved as investigators,
  case-note authors, or hearing members. Campus Security has a separate event
  safety-review page and can decide only events in the security-review stage.
- Health Clinic accounts require MFA. Student health profiles, triage, encounter
  notes, prescriptions, lab requests, and referrals are encrypted with an
  application-managed AES-256-GCM key. Clinic access requires a treatment
  reason and is audited; clinical encounters are limited to the assigned
  clinician, while students can access only their own records. Academic offices
  receive only minimal certificate dates/adjustment when the patient consents.
- IT Administrator accounts require MFA, including existing accounts after the
  one-time enrollment migration. The IT services queue tracks account support,
  incidents, integrations, backup/restore checks, access reviews, changes, and
  handovers; its dashboard counts are based only on work items stored in this
  portal. It does not report live infrastructure health or execute backups,
  restores, configuration changes, deployments, or incident containment.
- Student account-access, password-reset, Wi-Fi/portal, and technical-support
  requests route from Student requests to the restricted IT queue. Students see
  their own request status; they are warned not to submit passwords, MFA codes,
  API keys, or protected academic, financial, or clinical details.
- IT remains a single application role in this MVP. Separate support, systems,
  database, and security duties; distinct privileged accounts; second-person
  approvals; production session recording; secret-vault integration; and
  tamper-resistant centralized logs are not implemented. Technical access does
  not grant access to academic, financial, or clinical records.
- HR Office accounts require MFA, including existing accounts after the
  one-time enrollment migration. HR's dashboard reports generic work-queue
  counts only. The queue is restricted to the shared HR role and must not store
  salary/bank data, medical details, confidential grievance or discipline
  evidence, applicant documents, or other sensitive personnel records.
- The HR queue is not an authoritative personnel system: staff profiles,
  contracts, leave balances, recruitment scoring, approvals, payroll/benefits,
  performance files, grievances, exit clearance, retention/destruction, and
  handover reassignment are not implemented as structured or integrated
  records. It does not automate role/access changes or contract/probation
  reminders, and it has no HR sub-role separation or employee self-service.
- Research / Postgraduate Office accounts require MFA, including existing
  accounts after the one-time enrollment migration. The dashboard summarizes
  at most 200 returned queue items; it is not a complete candidature pipeline.
  Students can route thesis and postgraduate research-support requests to the
  restricted office and see their own submitted requests.
- The Research queue tracks non-confidential workflow status only. Do not put
  thesis files, participant data, ethics protocols, examiner identities or
  reports, misconduct evidence, credentials, or confidential grant documents
  in work-item titles, details, or responses. A single Research Office role
  does not implement separate postgraduate, ethics, grants, supervisor, or
  examiner access. Admissions, program rules, supervisor assignment,
  ethics/permit decisions and gates, progress milestones, examination,
  repository deposit, grants, research-integrity case management, and
  candidate/office handover are not implemented as structured systems.
- Career Services / Alumni staff accounts require MFA, including existing
  accounts after the one-time enrollment migration. Its dashboard counts the
  latest 200 queue items only. Students can route internship, career-advising,
  career-support, and alumni-support requests to the restricted office; student
  requests remain visible to the student who submitted them.
- Career/Alumni queue entries are workflow references, not profiles or case
  records. Do not enter CVs, personal contact data, grades/transcripts,
  consent evidence, donor/payment details, or sensitive employer/placement
  information. Employer verification and postings, internships and agreements,
  career appointments, alumni conversion/privacy controls, mentoring, events,
  fundraising, verification, tracer surveys, automated communications, and
  reporting are not implemented as structured records or integrated services.
  The single office role has no separate advisor, employer, alumni-data, or
  fundraising permissions; student consent-based data sharing and alumni
  communication opt-out are not implemented.
- This is an in-app workflow; emergency response, external counseling, evidence
  uploads, witness/interview management, student elections, aid disbursement,
  ID/access deactivation, and controlled case exports need institution-approved
  integrations and policies before production use. Clinic pharmacy stock and
  dispensing, lab result management, interaction checking, external referrals,
  emergency dispatch, records retention/export, and receptionist/pharmacist/
  laboratory/clinician role separation are not implemented.

---

## 9. API Reference

Base URL: `http://localhost:4000` (the browser reaches it through the Vite
`/api` proxy). All routes are prefixed `/api`. Except for the public routes,
every request must send `Authorization: Bearer <jwt>`. "Allow" lists the roles
permitted by the route's `allow(...)` guard; routes without a listed allow are
available to any authenticated user (with additional in-handler checks).

### 9.1 System & authentication

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Liveness check → `{ status: 'ok' }`. |
| POST | `/api/auth/login` | public (rate-limited) | Email + password → `{ token, user }`. |
| POST | `/api/auth/mfa/setup` | public, setup-ticket required | Start enrollment after password login for an MFA-required role. |
| POST | `/api/auth/mfa/confirm` | public, setup-ticket required | Verify authenticator code, enable MFA, and issue a session token. |
| POST | `/api/auth/mfa/verify` | public, MFA-ticket required | Complete sign-in for an enrolled MFA-required role. |
| GET | `/api/auth/me` | any signed-in | Returns the current user + photo. |
| GET | `/api/dashboard` | any signed-in | Role-aware summary counts. |
| GET | `/api/roles` | public (after auth) | Lists all roles, labels, and demo emails. |

### 9.2 Profile

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/profile` | any signed-in | Full profile for the current user. |
| POST | `/api/profile/photo` | any signed-in | Set/replace the profile picture (base64, ≤ 900 KB). |
| POST | `/api/profile/password` | any signed-in | Change password (current password required; ≥ 8 chars). |

### 9.3 Work queues (modules)

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/workspace/:moduleKey` | module readers | List a queue's items **plus routed student requests**; adds `category_label` and `routed`. |
| POST | `/api/workspace/:moduleKey` | module creators | Create a work item; for `student-requests` it computes the owner office and runs the clearance hook. |
| PATCH | `/api/workspace/:moduleKey/:id` | module managers | Update `status`/`priority`; only the owning office may update a routed student request. |
| GET | `/api/quality/overview` | `quality_assurance` | Return institution-wide published-grade and evaluation aggregates only; evaluation metrics are suppressed below the minimum group size. |
| GET | `/api/executive/overview` | `university_executive` | Return institution-wide student/staff-account/admissions/current-term counts; counts below 10 are suppressed. |

### 9.4 Students & catalogue

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/students` | registrar, department_head | Searchable student directory. |
| GET | `/api/students/:id` | registrar, department_head | Full academic record for one student. |
| GET | `/api/courses` | any signed-in | Course offerings (with the student's enrollment flags). |
| GET | `/api/instructors` | registrar, department_head | Instructors available for assignment. |
| POST | `/api/courses` | registrar, department_head | Add a catalogue course. |
| POST | `/api/sections` | registrar, department_head | Create a course offering (section) + assign instructor. |
| POST | `/api/courses/:sectionId/register` | student | Register for a section (holds → prerequisites → credit ceiling → capacity → conflict). |
| DELETE | `/api/enrollments/:id` | student | Drop an active enrollment. |
| GET | `/api/timetable` | student, instructor | Weekly schedule. |
| GET | `/api/grades` | student | Grades, letter grades, GPA, credits. |
| GET | `/api/degree-audit` | student, academic_advisor, registrar | Credit progress vs. `degree_requirements`. |
| GET | `/api/attendance` | student | Recent attendance records. |

### 9.5 Instructor

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/instructor/sections` | instructor | The instructor's sections + enrolled counts. |
| GET | `/api/instructor/sections/:sectionId/roster` | instructor | Roster for a date, with attendance status/source + scan times + session. |
| POST | `/api/instructor/sections/:sectionId/attendance` | instructor | Manual attendance for records. |
| POST | `/api/instructor/sections/:sectionId/attendance-session` | instructor | **Start automatic attendance** (backfills any pre-session scans). |
| POST | `/api/instructor/attendance-sessions/:sessionId/close` | instructor | **End attendance** → absent sweep, returns counts. |
| PUT | `/api/instructor/enrollments/:enrollmentId/grade` | instructor | Save a 0–100 grade (marks enrollment completed). |
| GET | `/api/instructor/at-risk` | instructor | Students with low attendance or failing scores. |

### 9.6 Attendance scanner (kiosk)

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/attendance/kiosk` | any signed-in | Open sessions + classes currently in session (always-active wall). |
| POST | `/api/attendance/kiosk/scan` | any signed-in | Record a scan (QR token, card number, or student number) → status. |

### 9.7 Fees, clearance & holds

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/fees` | student, finance, registrar | Invoices with derived status. |
| POST | `/api/fees/:invoiceId/pay` | student, finance | Record a simulated payment (≤ balance). |
| GET | `/api/clearance` | student, registrar, finance, department_head, library, dormitory, laboratory_property | Clearance rows (own, or by `studentId`). |
| PUT | `/api/clearance/:id` | same set | Update status/note — **own office only**. |
| GET | `/api/holds` | student, registrar, finance, library, student_affairs | Registration holds (own; offices may filter `active=1`). |
| POST | `/api/holds` | registrar, finance, library, student_affairs | Place a hold. |
| PATCH | `/api/holds/:id/clear` | registrar, finance, library, student_affairs | Clear an active hold. |

### 9.8 Campus ID

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/student-id` | any signed-in | Card data, QR payload, and `verifyPath`. |
| POST | `/api/student-id/print` | any signed-in | Mark the card printed (once). |
| POST | `/api/student-id/report-lost` | any signed-in | Report the card lost. |
| GET | `/api/student-id/lost-reports` | registrar, it_administrator, university_executive | List lost cards. |
| POST | `/api/student-id/reissue` | registrar, it_administrator | Enable a replacement (re-activate). |
| GET | `/api/student-id/verify` | public | Verify a QR ID token; logs a scan. |

### 9.9 Admissions / onboarding

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/admissions/application` | onboarding roles | The current user's application (or null). |
| POST | `/api/admissions/application` | onboarding roles | Save/update the draft application. |
| POST | `/api/admissions/application/submit` | onboarding roles | Submit; creates the applicant's own account. |
| GET | `/api/admissions/applications` | admissions_officer | All applications (ordered submitted first). |
| GET | `/api/admissions/applications/:userId/document` | admissions_officer | Download the uploaded supporting document. |
| POST | `/api/admissions/applications/:userId/approve` | admissions_officer | Approve → create student record / activate staff + ID. |
| POST | `/api/admissions/applications/:userId/reject` | admissions_officer | Reject with a note. |

### 9.10 Transcripts & documents

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/transcript` | student, registrar, academic_advisor, department_head | Transcript data + `official` flag + QR token. |
| GET | `/api/transcript/verify` | public | Verify a transcript QR token. |
| POST | `/api/transcript/download` | same set | Audit-log a download; print via browser. |
| GET | `/api/document` | same set | Enrollment letter / certificate (`?type=`). |
| GET | `/api/document/verify` | public | Verify a document QR token. |
| POST | `/api/document/download` | same set | Audit-log a document download. |

### 9.11 Evaluations, guardian & audit

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/evaluations` | student | Courses with evaluation eligibility. |
| POST | `/api/evaluations` | student | Submit an anonymous 1–5 rating (only before grades release). |
| GET | `/api/guardian/student` | parent_guardian | List linked students with basic identity and only consented attendance, published-grade, fee-balance, and clearance summaries. |
| GET | `/api/guardian/sharing` | student | List linked guardian accounts and current summary-sharing settings. |
| PUT | `/api/guardian/sharing/:id` | linked student | Set per-guardian sharing for attendance, published grades, fees, and clearance; changes are audited. |
| GET | `/api/audit-logs` | registrar, it_administrator, university_executive | Most recent 150 audit rows. |

### 9.12 Student Affairs

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/student-affairs/me` | student | Own non-anonymous reports, delivered notices/responses, published policy, welfare, and code acknowledgements. |
| POST | `/api/student-affairs/reports` | student | Submit an incident/complaint; anonymous submissions omit reporter account/student references. |
| POST | `/api/student-affairs/me/notices/:id/responses` | student | Submit or update a response to an open delivered allegation notice. |
| POST | `/api/student-affairs/me/appeals` | student | Submit an appeal within the decision's appeal deadline; updates decision state transactionally. |
| GET | `/api/student-affairs/overview`, `/reports`, `/cases` | student_affairs | Staff queues; report details are restricted until claim and case details are assignment/panel scoped. |
| POST | `/api/student-affairs/reports/:id/claim` | student_affairs | Claim an unassigned report to access its details. |
| GET | `/api/student-affairs/cases/:id` | student_affairs | Assigned/non-conflicted member case record; access is logged. |
| POST | `/api/student-affairs/cases/:id/notice`, `/allegations`, `/hearings`, `/decisions` | student_affairs | Investigation and due-process workflow; decision requires a held hearing, findings, and a non-conflicted chair distinct from the investigator. |
| POST | `/api/student-affairs/decisions/:id/confirm` | student_affairs | Independently confirm a dismissal decision. |
| GET, PATCH | `/api/student-affairs/appeals` and `/appeals/:id` | student_affairs | Independent appeal queue and review; revised sanctions are validated against offence policy. |
| GET, PATCH | `/api/student-affairs/sanctions`, `/sanctions/:id/progress` | student_affairs | Assigned sanction queue and recorded community-service hour progress. |
| POST, PATCH | `/api/student-affairs/handovers`, `/handover/:id` | student_affairs | Create/accept/cancel/complete handovers; linked ownership transfers only on acceptance and to an uninvolved recipient. |
| GET, PATCH | `/api/student-affairs/events`, `/events/:id` | student, student_affairs, campus_security | Student event requests, office approval steps, and the separate Campus Security review stage. |
| POST, GET | `/api/student-affairs/welfare` | student, student_affairs | Separate private welfare referral and assigned-staff workflow. |

Student Affairs office and case routes require the `student_affairs` role and
MFA enrollment. Students see only their own record data. Case access is not
inherited by all Student Affairs users: assigned ownership or non-conflicted
hearing membership is required for case detail routes. The sanction processor
runs periodically in the application process; production deployments with
multiple server instances should replace it with a single durable job scheduler
to avoid relying on process-local timers.

### 9.13 Health Clinic

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/clinic/me`, `/me/profile` | student | Own appointments, certificates, and optionally completed encrypted health profile. |
| POST, PUT | `/api/clinic/appointments`, `/me/profile` | student | Request appointment after treatment consent; store optional profile fields encrypted. |
| POST | `/api/clinic/me/consent` | student | Set or withdraw treatment consent. |
| PATCH | `/api/clinic/me/appointments/:id/cancel` | student | Cancel the student's own appointment while it is requested/scheduled. |
| GET | `/api/clinic/overview`, `/patients?search=&reason=` | health_clinic | Assigned/unassigned operational queue and constrained student-number prefix search; lookups require a logged reason. Sensitive service labels are hidden on unassigned appointments. |
| POST | `/api/clinic/walk-ins` | health_clinic | Register and assign a student walk-in with a recorded care reason. |
| PATCH | `/api/clinic/appointments/:id` | health_clinic | Claim an unassigned appointment, record encrypted triage, or advance appointment status. |
| GET | `/api/clinic/appointments/:id/triage`, `/patient-profile?reason=` | health_clinic | Assigned clinician only; access is recorded in the Clinic audit table. |
| POST | `/api/clinic/appointments/:id/encounters` | health_clinic | Create an encrypted encounter for an assigned, checked-in patient. |
| GET | `/api/clinic/encounters`, `/encounters/:id?reason=` | student, health_clinic | List own encounters or, with a reason, assigned clinician's encounters; detailed record reads require authorization and are audited. |
| POST | `/api/clinic/encounters/:id/orders` | health_clinic | Store encrypted prescription, lab, or referral order for an assigned encounter. |
| POST | `/api/clinic/encounters/:id/certificates` | student | Request date/adjustment certificate based on the student's own treated encounter. |
| GET, PATCH | `/api/clinic/certificates`, `/certificates/:id` | student, health_clinic | List own certificates or assigned clinician requests; clinician issues/rejects/revokes. |
| GET | `/api/clinic/certificates/verify/:certificateNumber` | public | Verify an issued certificate and return only validity, issuer, and dates. |
| GET | `/api/clinic/access-audit` | health_clinic | The signed-in clinic user's recent record-access audit events. |

Clinic workflows require `CLINIC_ENCRYPTION_KEY`, a base64-encoded random
32-byte key. Generate it with
`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`,
store it in a secrets manager, and back it up separately. Never rotate or
discard it without a tested re-encryption migration: encrypted clinical
records cannot be recovered with a different key. Current clinic roles are
not divided into receptionist, clinician, pharmacy, laboratory, and director
permissions; a health-clinic account should therefore be treated as clinical
staff and not used for reception-only work.

### Cafeteria API routes

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/cafeteria/me`, `/menu`, `/plans` | student | Own enrollment and recent meals; published menus and active plan choices. |
| POST | `/api/cafeteria/me/enrollment` | student | Request an active meal plan for review. |
| POST | `/api/cafeteria/feedback` | student, cafeteria_services | Submit feedback; urgent food-safety categories trigger staff alerts. |
| PATCH | `/api/cafeteria/feedback/:id` | cafeteria_services | Investigate and resolve feedback with a recorded response. |
| GET | `/api/cafeteria/overview`, `/plans`, `/inventory`, `/feedback`, `/audit` | cafeteria_services | Dashboard, plan setup, stock and feedback queues, and action history. |
| POST, PATCH | `/api/cafeteria/plans`, `/enrollments/:id` | cafeteria_services | Create plans and approve/reject student enrollment requests. |
| PUT | `/api/cafeteria/menu` | cafeteria_services | Publish or replace a menu for a meal period and date. |
| POST | `/api/cafeteria/scan` | cafeteria_services | Verify active student/card status and record a meal or simulated sale. |
| POST | `/api/cafeteria/inventory`, `/inventory/:id/movements` | cafeteria_services | Create stock items and record transactional, reasoned stock movements. |
| POST | `/api/cafeteria/safety-checks` | cafeteria_services | Record inspection readings and required corrective actions. |
| GET, PATCH | `/api/cafeteria/sponsorships`, `/sponsorships/:id` | finance | Review sponsorships for active enrollments with an approval reason and reference. |

Cafeteria management requires MFA. The current model does not distinguish
cooks, cashiers, storekeepers, safety officers, and managers; the shared role
must not be treated as production separation of duties. Meal charges are not
posted to Finance, payment methods are receipt records only, meal-plan requests
do not automatically use Housing or Registrar data, and there is no offline
scan adapter, supplier procurement, cold-chain sensor, formal recall workflow,
health-certificate check, or retention/year-end close process.

### 9.14 Laboratory / Property

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/laboratory/me`, `/labs`, `/assets` | student, instructor (labs/assets); student (me) | Own training, booking, and loan records; registered labs and available equipment. |
| GET | `/api/laboratory/overview`, `/clearance`, `/audit` | laboratory_property | Operations dashboard, Laboratory clearance queue, and recent action audit. |
| POST | `/api/laboratory/labs`, `/assets` | laboratory_property | Register a room/workshop and a tagged asset with custodian, location, condition, and calibration date. |
| POST | `/api/laboratory/assets/:id/transfer` | laboratory_property | Transfer an available asset and record its location/custody history and reason. |
| PATCH | `/api/laboratory/assets/:id/calibration` | laboratory_property | Record calibration due date, certificate reference, and reason. |
| POST | `/api/laboratory/training` | laboratory_property | Record completed, lab-specific safety training and its expiry for an active user. |
| POST | `/api/laboratory/bookings` | student, instructor | Request a booking only with current lab training; overlapping requests/approved sessions are blocked. |
| PATCH | `/api/laboratory/bookings/:id` | laboratory_property | Approve/reject a request or record completion/no-show/cancellation; approval rechecks training and schedule conflict. |
| POST | `/api/laboratory/loans` | student, instructor | Request an available, in-calibration asset; lab-specific training is checked where required. |
| PATCH | `/api/laboratory/loans/:id` | laboratory_property | Issue or return equipment with condition; unsafe return marks it out of service. |
| POST, PATCH | `/api/laboratory/reports`, `/reports/:id` | student, instructor, laboratory_property (create); laboratory_property (review) | Report faults, maintenance, calibration, incidents, damage, or loss; staff record corrective actions and safe return to service. |
| PATCH | `/api/laboratory/clearance/:id` | laboratory_property | Clear or hold a student’s Laboratory clearance; active loans and assigned assets block clearance. |

Laboratory / Property staff require MFA. The single role does not distinguish
technicians, property officers, lab managers, safety officers, or auditors.
Procurement, course-based student eligibility, physical door access, chemical
and hazardous-material controls, offline device support, disposal-committee
approval, depreciation/accounting, and approved staff-role separation are not
implemented. Audit entries are stored in the Laboratory access-audit table and
the general audit log for write operations.

### 9.15 Campus Security

| Method | Path | Allow | Purpose |
| --- | --- | --- | --- |
| GET | `/api/security/overview` | campus_security | Dashboard aggregates, operational records and upcoming event safety reviews; no individual scan-history browsing. |
| POST | `/api/security/access-check` | campus_security | Check QR/card/student number at a zone; enforce account/card/student status and configured zone policy; append an allowed/denied access audit record. |
| POST | `/api/security/records` | campus_security | Create a validated incident, visitor/vehicle pass, patrol, emergency, lost-and-found, zone/device, maintenance, exception, after-hours or handover record. |
| PATCH | `/api/security/records/:id` | campus_security | Update record details and advance through type-specific status transitions. |

These are logged operational workflows, not hardware integrations. An
Campus Security login requires MFA. Active disciplinary holds deny campus
access; dormitory access is limited to students with a current Housing
allocation. Zone operating hours, when set, use the local-time `HH:MM-HH:MM`
format and can span midnight. An access/after-hours exception must be approved
by a different Campus Security account from its creator. The app cannot assign
separate gate, supervisor, and control-room permissions within the Security
role. Expired visitor, vehicle, and temporary access records are marked expired
when the Security dashboard is loaded. Production use requires institutional
rules for retention, emergency contacts, evidence, footage access/export, gate
devices, and external notifications.

### 9.16 Error format

Any thrown error is returned as JSON with an HTTP status and an `error` string:

```json
{ "error": "Email or password is incorrect." }
```

Status meanings: `400` validation, `401` unauthenticated/invalid token, `403`
not permitted, `404` not found (also used to hide rows from non-owners), `409`
conflict (duplicate / already done), `429` rate-limited, `500` unexpected. MySQL
duplicate-key errors are mapped to `409` with a friendly message, and `5xx`
messages are generic (details are logged server-side).

---

## 10. Key Workflows

### 10.1 Onboarding → approval → digital ID

```
Applicant (any role except Admissions Officer)
  │ sign in with the fixed demo email / password
  ▼
Admissions form (locked navigation: Admissions + My profile only)
  │ fill details + capture/upload a photo + attach a document
  │ POST /api/admissions/application            (save draft)
  │ POST /api/admissions/application/submit     (submit)
  ▼
Server: creates the applicant's OWN account (email + chosen password),
        moves the application onto it, status = 'submitted'
  │
  ▼
Admissions Officer
  │ GET  /api/admissions/applications
  │ GET  .../:userId/document   (review the actual upload)
  │ POST .../:userId/approve    (or /reject)
  ▼
Server: student → create students row + canonical MTU-STU-#### number
        staff   → activate the account
        ensure the campus ID card, set onboarding_status = 'complete'
  │
  ▼
Applicant signs in with their own email → full role navigation unlocked
```

### 10.2 Course registration

```
Student → Course registration (GET /api/courses)
  │ choose a section → POST /api/courses/:sectionId/register
  ▼
Server (single transaction):
  1. reject if any ACTIVE registration_hold exists
  2. lock the section FOR UPDATE
  3. reject if already enrolled / already completed
  4. reject if enrolled in another section of the SAME course+semester
  5. reject if the section is at capacity
  6. reject on a schedule (day + overlapping time) conflict
  7. insert (or re-activate) the enrollment
  8. audit-log "register_course"
  ▼
Enrollment appears in Timetable, Grades, Degree audit, and the roster
Dropping: DELETE /api/enrollments/:id (only while enrolled and ungraded)
```

### 10.3 Automatic attendance (digital-ID wall scanner)

```
Instructor → My classes → pick section + date → Start attendance
  POST /api/instructor/sections/:sectionId/attendance-session
      · closes any due sessions lazily
      · creates/opens a session with a grace window (default 10 min)
      · close time = scheduled class end (else now + 3h)
      · BACKFILLS scans taken earlier that day
  ▼
Student walks in → Class entry scanner → scan digital ID (QR / card no. / student no.)
  POST /api/attendance/kiosk/scan
      · resolves the code to a user (QR token → card_id → student_number)
      · rejects a card reported lost
      · if a session is open:  status = present (inside grace) | late (after)
      · if no session yet:     records the entry time in attendance_scan_logs
  ▼
Roster auto-refreshes; each mark shows its source (scan / auto / manual)
  ▼
Instructor → End attendance   (or the session auto-closes at class end)
  POST /api/instructor/attendance-sessions/:sessionId/close
      · INSERT IGNORE 'absent' for every enrolled student who never scanned
      · returns present / late / absent / excused counts
```

Key rules: uses the **scheduled** start time (not the moment Start was pressed)
to judge lateness; a re-scan never overwrites a recorded status; the earliest
entry time is kept; closing is triggered explicitly **and** lazily on the next
roster/scanner read, so no cron job is needed.

### 10.4 Transcript / certificate official unlock

```
Student → Transcript or Letters & certificates
  GET /api/transcript   or   GET /api/document?type=enrollment-letter|certificate
  ▼
Server: buildTranscript() groups graded enrollments by semester,
        computes per-term + cumulative GPA and standing;
        buildDocument() reuses it and writes letter/certificate paragraphs.
  · looks up the matching student-requests item
    (category transcript / enrollment-letter / certificate)
  · official = staff user  OR  request status ∈ {approved, completed}
  · signs a 30-day QR token (typ transcript | document)
  ▼
Page renders the printable document (header, identity, QR, stamp)
  → Download → POST /api/transcript|document/download (audit-logged)
  → browser Print → "Save as PDF"
Third party scans the QR → GET /api/transcript/verify | /api/document/verify
```

### 10.5 Clearance

```
Student → Clearance tracker  (GET /api/clearance)
  five rows: library, finance, dormitory, laboratory, department
  ▼
Each office updates ONLY its own rows:
  PUT /api/clearance/:id   → pending | cleared | hold  (+ note)
  a finance user changing a library row → 403
  ▼
All five cleared → the student is fully cleared
(Submitting "Apply for clearance" opens/reopens the five rows as pending.)
```

### 10.6 Student-request routing

```
Student → Student requests → choose a category + title/details
  POST /api/workspace/student-requests
  ▼
Server: stores the row (module_key = 'student-requests') and computes
        ownerKey = requestOwner(category)
        · transcript / enrollment-letter / certificate / overload /
          withdrawal / substitution / graduation / volunteer-hours /
          clearance-apply  →  ownerKey = 'student-requests' (Registrar/Advisor)
        · grade-appeal → school-approvals ;  housing/roommate → housing ;
          club-event → student-affairs ;  internship → career-alumni ;
          thesis → research
        · "clearance-apply" also upserts the five clearance rows
        response names the destination office (shown in the toast)
  ▼
Owning office opens its queue:
  GET /api/workspace/<ownerModule>   → includes the routed row
                                       (category_label + routed: true)
  PATCH /api/workspace/<ownerModule>/:id   → update status/priority
  · only the owning office passes the ownership check; others get 404
  ▼
Completing a transcript / enrolment-letter / certificate request unlocks the
student's OFFICIAL document (see §10.4)
```

---

## 11. Security

### 11.1 Authentication

- Passwords are hashed with **bcrypt** (cost 12) — never stored in plain text.
- Sessions are **stateless JWTs** signed with `JWT_SECRET`; tokens expire in
  8 hours. In production the secret is mandatory
  (`throw new Error('JWT_SECRET must be set in production.')`).
- The login route is **rate-limited** (`express-rate-limit`, 1000 attempts per
  15-minute window per client) to blunt brute-force attempts.
- Content tokens (ID 12 h, transcript/document 30 d) are separate from session
  tokens and are only accepted by the matching `/verify` endpoint (the token
  `typ` is checked).

### 11.2 Authorisation

- Every non-public route sits behind `app.use('/api', authenticate)`.
- Endpoints are additionally guarded by `allow(...roles)`.
- Work-queue access is checked with `canReadModule` / `canCreateModule` /
  `canManageModule`, and updates re-check **ownership** of the specific row.
- Student-scoped queues only return the caller's own rows.
- Non-owners receive `404` (not `403`) for rows they cannot see, so existence is
  not leaked.

### 11.3 Input handling & data integrity

- All SQL uses **parameterised queries** (`?` placeholders) via `mysql2`, so
  user input cannot inject SQL.
- Every input is validated (types, lengths, regexes, enums) before use.
- Multi-step writes run in **transactions** with `rollback` on error.
- Profile and admission document uploads are capped at **900 KB** (`MAX_BLOB_BYTES`).
- Course materials support documents (900 KB), MP4/WebM/MOV short videos (5 MB),
  and recommended references with optional HTTP(S) links. Set MySQL
  `max_allowed_packet` to at least **6 MB** to accept the maximum video upload.
- Concurrency-sensitive card issuance uses a **named lock**.

### 11.4 Transport & headers

- **helmet** sets sensible security headers.
- **CORS** is restricted to `CLIENT_ORIGIN`.
- JSON body size is limited to 8 MB.

### 11.5 Auditing & privacy

- Sensitive actions write to `audit_logs` (login, grade changes, payments,
  clearance, holds, document downloads, ID print/lost/reissue, admissions
  decisions, work-item create/update).
- Privacy-sensitive queues are `restricted` and/or `noDetails` (medical,
  counselling, discipline, guardian) — they store **status only**, deliberately
  excluding diagnoses and clinical/case detail.

### 11.6 Known security limitations (see §14)

HTTP-only local development, no refresh-token rotation, no server-side session
revocation, secrets in `.env`, and simulated payments are all appropriate for an
evaluation MVP but must be hardened before production.

---

## 12. Testing & Verification

### 12.1 Automated tests (`test/`, Node test runner)

Run with `npm test` (`node --test`) — **11 tests across two files**.

`test/roles.test.js` validates configuration integrity:

1. **`every requested campus role has a unique account and a real workspace`** —
   asserts exactly **23** roles, unique demo emails matching
   `^[^@]+@campus\.test$`, a display label for each, and at least one assigned
   page per role.
2. **`every workflow module has valid categories and explicit owner permissions`** —
   every module has a label, non-empty categories and reader/manager roles, and
   consistent permission arrays.
3. **`student requests route to real owner offices`** — every value in
   `requestRouting` is a real module key, and `requestOwner` defaults to
   `student-requests`.
4. **`the registrar can open its own student-request queue`** — the Registrar has
   read and manage access to `student-requests`.

`test/academic.test.js` validates the registration rules:

5. **`prerequisites are met only when the student has passed every required course`** —
   an *enrolled* (not completed) attempt never satisfies a prerequisite, and
   matching is case-insensitive.
6. **`the credit ceiling blocks over-limit registrations unless an overload is approved`** —
   boundaries at exactly the limit pass, one credit over fails, and an approved
   overload lifts the ceiling.
7. **`the pass mark is the threshold used to satisfy prerequisites`** — pins
   `PASS_MARK` to 60 and sanity-checks `MAX_SEMESTER_CREDITS`.

**Result: 11/11 tests pass.**

### 12.2 Static checks

- `npm run check` — `node --check` over `server/index.js`, `server/db.js`,
  `shared/roles.js`, and `shared/academic.js` (syntax validity).
- `npm run build` — a full Vite production build (catches import/JSX errors).

### 12.3 Manual / functional verification

The application was exercised end to end in a browser, including:

- Routing destinations and owner/non-owner update behaviour (owner `200`,
  non-owner `404`).
- The Registrar's student-request queue listing routed items.
- The Dean's School approvals queue showing a routed grade appeal.
- The Clearance tracker showing five pending rows after a clearance application.
- Certificate rendering and the routing toast naming the destination office.
- Transcript and letter generation, official gating, and QR verification.
- **Registration rules, verified live against the running API:** `CS201`
  (requires `CS101`, which the demo student holds but has not passed) returned
  `409 Prerequisite not met — you must pass CS101 first.`; `IS301` (requires
  `IS202`, passed with 87) returned `201 Course registered successfully.`
- **Credit ceiling, verified live:** with `MAX_SEMESTER_CREDITS=8` and 6 credits
  held, registering a 4-credit course returned `409` naming the projection; the
  student then filed an `overload` request (routed to the Registrar and Academic
  Advisor), the Registrar approved it, and the same registration returned `201`.
- **Onboarding:** all 23 seeded demo accounts sign in as `complete`; the 18
  pre-existing approved applications were left untouched by the seed.
- **Static checks:** `node --check` over the server and shared modules, plus a
  full `npm run build`.

---

## 13. Setup, Configuration & Deployment

### 13.1 Requirements

- **Node.js 20+** and npm
- **MySQL 8.0+**

### 13.2 Environment variables (`.env`, copied from `.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API port. |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin. |
| `JWT_SECRET` | *(required in production)* | Signs session and content tokens. |
| `DB_HOST` | `localhost` | MySQL host. |
| `DB_PORT` | `3306` | MySQL port. |
| `DB_USER` | `root` | MySQL user. |
| `DB_PASSWORD` | *(empty)* | MySQL password. |
| `DB_NAME` | `campus_portal` | Database name. |
| `DEMO_PASSWORD` | `Campus123!` | Password for the fixed demo accounts. |

### 13.3 Running locally

```sql
-- 1. Create the database
CREATE DATABASE campus_portal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

```sh
# 2. Configure
cp .env.example .env        # then edit credentials + JWT_SECRET

# 3. Install and run
npm install
npm run dev                 # API (:4000) + Vite (:5173) together
```

The first API start creates all tables and seeds the demo data. Open
<http://localhost:5173> and sign in with `student@campus.test` / `Campus123!`
(or any role's demo email).

### 13.4 Production build

```sh
npm run build               # outputs the front-end bundle to dist/
npm start                   # runs the API (serve dist/ behind a web server)
```

In production, set a strong `JWT_SECRET`, serve over HTTPS, lock down
`CLIENT_ORIGIN`, and serve the built `dist/` from a static host or reverse proxy
that also forwards `/api` to the API process.

---

## 14. Limitations & Future Work

### 14.1 Deliberate limitations of this MVP

- **Simulated payments** — invoices and payments are recorded, but no payment
  provider is integrated.
- **Print-to-PDF documents** — Generation uses the browser print dialog; there is
  no server-side, cryptographically signed PDF pipeline.
- **Content tokens are JWTs**, not public-key–signed credentials.
- **Sensitive data boundaries** — discipline case records now use assigned/
  non-conflicted panel access and access logging, and welfare data is separate;
  medical and guardian modules remain limited and are not clinical systems.
- **Student Affairs scope** — no evidence-file or witness/interview management,
  student election/representation, emergency-aid disbursement, ID/access
  deactivation, or approved case export workflow is included. MFA is required
  for Student Affairs staff, but the institution must configure recovery and
  account-support procedures.
- **No offline sync** for the attendance scanner or cashier.
- **Development defaults** — `.env` secrets and HTTP are for local evaluation.
- **Registration rules cover progression, not the calendar** — prerequisites
  (`prerequisites`), a per-term credit ceiling (24, overridable with
  `MAX_SEMESTER_CREDITS`) with an approved-overload override, capacity and
  clash checks are all enforced. There is still no academic-calendar entity, so
  the **add/drop window and registration dates are not enforced** (the Registrar
  records them as `registrar-services` work items instead).

### 14.2 Recommended future work

- Institutional **identity management / SSO** and refresh-token rotation with
  server-side revocation.
- **Server-side PDF generation** and digitally signed documents.
- Real **payment-gateway** integration and settlement/reconciliation.
- **Offline-first** attendance and cashier clients with sync.
- **End-to-end and integration tests** over the HTTP API (beyond the current
  configuration and academic-rule unit tests).
- Formal **migrations/backups**, data-retention and privacy controls, and an
  approval/signature policy for academic decisions.
- A dedicated, approved **clinical/case-management** design for medical,
  counselling, guardian, and disciplinary workflows.
- Per-office navigation polish and richer dashboards.

---

## 15. Conclusion

The Mizan-Tepi University Campus Portal is a working, full-stack campus-services
application covering **23 roles** and **26 office work queues** over **22
database tables** and **62 API endpoints**. It demonstrates the complete life
cycle of a university's routine academic and administrative interactions:

- **Onboarding and admissions** that end with real, activated accounts and
  digital IDs.
- **Core academics** — registration with rule enforcement, timetable, grading,
  degree audit, and automatic scanner-based attendance.
- **Tangible outcomes** — printable, QR-verifiable transcripts, enrollment
  letters, and certificates whose **Official** stamp unlocks when the matching
  request is completed.
- **Real routing** — every student request reaches the office that owns it, and
  only that office can action it.
- **Oversight** — holds, clearance, and a sensitive-action audit log.

The design keeps role and permission rules in a single shared file
(`shared/roles.js`) used by both tiers, validates and parameterises all input,
and isolates multi-step writes in transactions. It is a coherent, demonstrable
foundation that a team could extend into a production system by following the
hardening steps in §14.

---

## Appendix A — Demo Accounts

Every account's initial password is `Campus123!` (or `DEMO_PASSWORD`). The
student login used throughout this document is `student@campus.test` /
`Campus123!`.

All 23 seeded accounts start **`onboarding_status = 'complete'`**, so any of them
can sign in and use their office immediately. To demonstrate the applicant
journey, sign in and open **Apply for admission** (or submit the form as a new
user) — the resulting account stays locked to Admissions until the Admissions
Officer approves it.

| Role | Email |
| --- | --- |
| Student | `student@campus.test` |
| Faculty / Instructor | `instructor@campus.test` |
| Department Head | `head@campus.test` |
| School / College Head (Dean) | `dean@campus.test` |
| Registrar | `registrar@campus.test` |
| Admissions Officer | `admissions@campus.test` |
| Academic Advisor / Counselor | `advisor@campus.test` |
| Finance Office / Bursar | `finance@campus.test` |
| Examination Office | `exams@campus.test` |
| Library | `library@campus.test` |
| Dormitory / Housing Office | `housing@campus.test` |
| Student Affairs / Discipline Office | `affairs@campus.test` |
| Campus Security | `security@campus.test` |
| Health Clinic | `clinic@campus.test` |
| Cafeteria / Services | `cafeteria@campus.test` |
| Laboratory / Property Office | `laboratory@campus.test` |
| IT Administrator | `it@campus.test` |
| HR Office | `hr@campus.test` |
| Research / Postgraduate Office | `research@campus.test` |
| Career Services / Alumni Office | `careers@campus.test` |
| Quality Assurance Office | `quality@campus.test` |
| University President / VP Academic | `executive@campus.test` |
| Parent / Guardian | `guardian@campus.test` |

> All seeded accounts start **complete**, so every office is usable immediately.
> To walk the onboarding journey, open **Apply for admission**, complete and
> submit the form (which creates the applicant's own account), then sign in as
> `admissions@campus.test` and approve it to unlock the full role navigation.

---

## Appendix B — File Inventory

| Path | Lines | Role in the system |
| --- | ---: | --- |
| `shared/roles.js` | ~518 | Roles, modules, permissions, request routing. |
| `shared/academic.js` | ~41 | Registration rules: prerequisites, credit ceiling, pass mark. |
| `server/db.js` | ~563 | Pool, 22-table schema, migrations, seed data, card sequencing. |
| `server/index.js` | ~2,465 | Express API: all 62 endpoints and business logic. |
| `src/App.jsx` | ~3,227 | App shell + all page components. |
| `src/styles.css` | ~908 | Theme, layout, components, print rules. |
| `src/api.js` | ~25 | `fetch` wrapper with JWT + 401 handling. |
| `src/main.jsx` | ~9 | React root mount. |
| `test/roles.test.js` | ~103 | Role/module/routing tests. |
| `test/academic.test.js` | ~32 | Prerequisite and credit-ceiling rule tests. |
| `index.html` | ~14 | Vite HTML entry. |
| `vite.config.js` | ~8 | React plugin + `/api` proxy. |
| `package.json` | ~35 | Scripts, dependencies. |
| `.env.example` | ~9 | Environment template. |
| `README.md` | ~166 | Quick-start and feature coverage. |

> `dist/` (Vite build output) and `node_modules/` are generated and not part of
> the source.

---

## Appendix C — Glossary

| Term | Meaning |
| --- | --- |
| **Role** | One of 23 campus identities; drives pages and permissions. |
| **Module** | A named work queue owned by one or more roles. |
| **Category** | A request/work-item type inside a module. |
| **Work item** | A row in `campus_workflows` (a request with a status). |
| **Routed request** | A student request forwarded to its owning office. |
| **Owning office** | The module a request category is routed to. |
| **Official document** | A transcript/letter/certificate stamped official. |
| **Grace window** | `late_after_minutes` after the scheduled start before a scan is *late*. |
| **Onboarding status** | `complete` / `incomplete`; gates non-Admissions roles. |
| **Campus ID** | `MTU-STU-####` (students) / `MTU-STF-####` (staff) card with a QR token. |
| **Hold** | A `registration_holds` row that blocks course registration while active. |
| **Clearance** | Per-office (library/finance/dorm/lab/department) sign-off rows. |
| **SPA** | Single-page application (the React front end). |
| **JWT** | JSON Web Token used for sessions and QR verification. |

---

## Appendix D — Full Request Routing Map

This appendix shows **every request/work-item type, in the hub-and-spoke form,
for every role**.

### D.1 How to read a hub

```
  spoke IN  (creators) ──create──▶ ┌───────────────┐ ──read──▶ spoke OUT (readers)
                                   │  HUB = module │
                                   │ (owner roles) │
                                   └───────┬───────┘
                                           │ TYPES (categories)
                                           ▼
                                   hand-offs → other hubs
```

Every hub is a partition of the `campus_workflows` table:
**Owner** = `managerRoles` (can update) · **Creates** = `creatorRoles`
(can add items) · **Reads** = `readerRoles` (can list).

> **Important:** only **`student-requests`** uses the automatic routing engine
> (`requestRouting`). Every other hub is a **direct queue**: its items are
> created in place by its own creator roles, and it "receives" work when another
> hub references the same *category* (see D.5).

### D.2 The one real routing hub — `student-requests`

```
                              ┌──────────────────────────┐
   student ──submit──▶        │     student-requests     │   owner:
   (only creator)             │  Registrar + Advisor     │   registrar,
                              └────────────┬─────────────┘   academic_advisor
        ┌───────────────┬─────────────────┼───────────────┬──────────────┐
        ▼               ▼                 ▼               ▼              ▼
 school-approvals    housing        student-affairs   career-alumni   research
    (Dean)          (Dormitory)     (St. Affairs)    (Career/Alumni)  (R&P)
  grade-appeal    housing, roommate  club-event       internship      thesis
        └───── every other category stays in student-requests ─────────┘
```

| # | Request type | Submitted by | Routed to (owner hub) |
| --- | --- | --- | --- |
| 1 | `transcript` | student | `student-requests` (Registrar + Advisor) |
| 2 | `enrollment-letter` | student | `student-requests` |
| 3 | `certificate` | student | `student-requests` |
| 4 | `grade-appeal` | student | **`school-approvals`** (Dean) |
| 5 | `overload` | student | `student-requests` |
| 6 | `withdrawal` | student | `student-requests` |
| 7 | `substitution` | student | `student-requests` |
| 8 | `housing` | student | **`housing`** (Dormitory) |
| 9 | `roommate` | student | **`housing`** (Dormitory) |
| 10 | `club-event` | student | **`student-affairs`** |
| 11 | `volunteer-hours` | student | `student-requests` |
| 12 | `internship` | student | **`career-alumni`** |
| 13 | `thesis` | student | **`research`** |
| 14 | `graduation` | student | `student-requests` |
| 15 | `clearance-apply` | student | `student-requests` **+ writes 5 `clearances` rows** |

### D.3 Hub directory — all 26 hubs

#### Academic core

**1. `teaching-services`** — *Teaching services*
- **Owner/Creates:** instructor · **Reads:** instructor *(restricted)*
- **Types (14):** syllabus · course-material · messaging · office-hours ·
  at-risk · thesis-advising · workload · leave · substitute · grade-reminder ·
  research-profile · question-bank · invigilation · assessments
- **Hand-offs:** `workload`→department-planning; `leave`→human-resources;
  `invigilation`/`grade-reminder`/`assessments`→examinations;
  `thesis-advising`→research; `research-profile`→research.

**2. `department-planning`** — *Department planning*
- **Owner/Creates:** department_head · **Reads:** department_head *(restricted)*
- **Types (9):** course-offering · workload · grade-moderation · curriculum ·
  student-approval · budget · staff-review · recruitment · thesis-assignment
- **Hand-offs:** `curriculum`→school-approvals; `recruitment`/`staff-review`→human-resources + school-approvals.

**3. `school-approvals`** — *School approvals*
- **Owner/Creates:** dean · **Reads:** dean *(restricted)*
- **Types (12):** program · curriculum · timetable · grade-change · dismissal ·
  readmission · graduation · school-kpi · accreditation · staffing · grant ·
  disciplinary-appeal
- **Receives:** student `grade-appeal` (routed from the student hub).
- **Hand-offs:** `grade-change`→audit-review; `accreditation`→quality-assurance;
  `graduation`→registrar-services + student-requests; `staffing`→human-resources;
  `disciplinary-appeal`→student-affairs.

**4. `registrar-services`** — *Registrar services*
- **Owner/Creates:** registrar · **Reads:** registrar, **dean, university_executive** *(not restricted)*
- **Types (14):** admissions-record · enrollment · transcript-issue ·
  academic-calendar · promotion · registration-window · document-qr ·
  credit-transfer · duplicate-review · withdrawal-readmission ·
  graduation-checklist · diploma · grade-audit · alumni-handover
- **Hand-offs:** `admissions-record`←admissions; `graduation-checklist`←school-approvals;
  `transcript-issue`/`document-qr`←student-requests.

**5. `examinations`** — *Examination operations*
- **Owner/Creates:** examination_office · **Reads:** examination_office *(restricted)*
- **Types (7):** exam-timetable · rooms-seating · invigilation · eligibility ·
  result-publication · resit · malpractice
- **Hand-offs:** `invigilation`←teaching-services; `timetable`←school-approvals; `result-publication`→registrar-services.

**6. `advising`** — *Advising & counseling*
- **Owner/Creates:** academic_advisor · **Reads:** academic_advisor *(restricted)*
- **Types (4):** meeting · course-plan · probation · welfare-referral
- **Hand-offs:** `welfare-referral`→student-affairs (`counseling-referral`); `probation`↔academic records.

#### Admissions & the student hub

**7. `admissions`** — *Admissions operations*
- **Owner/Creates:** admissions_officer · **Reads:** admissions_officer *(restricted)*
- **Types (8):** application · documents · entrance-exam · merit · offer ·
  waitlist · scholarship-quota · orientation
- **Hand-offs:** approved `application` → creates the account, ID, and
  `registrar-services` `admissions-record`; `scholarship-quota`→finance-operations.

**8. `student-requests`** — *Student requests* (the routing hub, see D.2)
- **Owner:** registrar, academic_advisor · **Creates:** student · **Reads:** student, registrar, academic_advisor *(restricted)*
- **Types (15):** transcript · enrollment-letter · certificate · grade-appeal ·
  overload · withdrawal · substitution · housing · roommate · club-event ·
  volunteer-hours · internship · thesis · graduation · clearance-apply

**9. `medical-leave`** — *Medical leave workflow*
- **Owner:** health_clinic · **Creates:** student · **Reads:** student, health_clinic *(restricted, noDetails)*
- **Types (1):** leave-certificate
- **Hand-offs:** `leave-certificate`↔clinic-operations (`medical-leave`).

#### Student life & welfare

**10. `student-affairs`** — *Student affairs*
- **Owner/Creates:** student_affairs · **Reads:** student_affairs *(restricted)*
- **Types (7):** club-event · discipline · hearing · counseling-referral ·
  special-needs · complaint · lost-found
- **Receives:** student `club-event` (routed). **Hand-offs:** `counseling-referral`←advising; `discipline`↔school-approvals (`disciplinary-appeal`).

**11. `clinic-operations`** — *Clinic operations*
- **Owner/Creates:** health_clinic · **Reads:** health_clinic *(restricted, noDetails)*
- **Types (4):** appointment · prescription · medical-leave · vaccination
- **Hand-offs:** `medical-leave`↔medical-leave hub.

**12. `cafeteria`** — *Cafeteria services*
- **Owner/Creates:** cafeteria_services · **Reads:** cafeteria_services *(restricted)*
- **Types (3):** meal-plan · sponsored-meals · meal-count
- Dedicated workspaces support menu publishing, student meal-plan requests,
  staff review, one scan per student per meal period, daily plan limits, stock
  movement history, safety checks, urgent feedback alerts, and audit review.
- **Hand-offs:** Finance approves sponsorship references; possible food-related
  illness reports notify the Clinic. Billing settlement and automatic Housing /
  Registrar eligibility remain external integrations.

**13. `campus-security`** — *Campus security*
- **Owner/Creates:** campus_security · **Reads:** campus_security *(restricted)*
- **Types (5):** entry-log · visitor · vehicle-pass · incident · exam-access
- **Hand-offs:** `exam-access`↔examinations; `entry-log` from QR ID scans.

**14. `housing`** — *Housing operations*
- **Owner/Creates:** dormitory · **Reads:** dormitory *(restricted, studentScoped)*
- **Types (8):** room-allocation · roommate · swap · check-in-out · inventory ·
  maintenance · visitor-curfew · dorm-fee
- **Receives:** student `housing` + `roommate` (routed). **Hand-offs:** `dorm-fee`→finance-operations.

#### Facilities & resources

**15. `library-services`** — *Library services*
- **Owner/Creates:** library · **Reads:** library *(restricted, studentScoped)*
- **Types (7):** catalog · circulation · fine · reservation · digital-access ·
  thesis-repository · clearance
- **Hand-offs:** `clearance`↔`clearances` table (library row); `fine`→finance-operations; `thesis-repository`←research.

**16. `laboratory-property`** — *Laboratory & property*
- **Owner/Creates:** laboratory_property · **Reads:** laboratory_property, **dean, university_executive** *(not restricted)*
- **Types (6):** lab-booking · equipment-checkout · asset-inventory ·
  maintenance · safety-training · lab-clearance
- **Hand-offs:** `lab-clearance`↔`clearances` table (laboratory row).

#### Finance

**17. `finance-operations`** — *Finance operations*
- **Owner/Creates:** finance · **Reads:** finance *(restricted)*
- **Types (8):** scholarship · installment · loan · refund · penalty ·
  reconciliation · clearance · cashier-close
- **Hand-offs:** `clearance`↔`clearances` table (finance row); `scholarship`←admissions; `fine`/`dorm-fee`←library/housing.

**18. `campus-holds`** — *Registration & document holds*  ⚠️ *API-only (not in any nav)*
- **Owner/Creates:** registrar, finance, library, student_affairs · **Reads:** same *(restricted, studentScoped)*
- **Types (5):** financial · library · disciplinary · academic · housing
- **Relationship to `registration_holds`:** the user-facing Holds page
  (`/api/holds`) uses the `registration_holds` table; this module is the
  queue-shaped counterpart.

#### People & IT

**19. `human-resources`** — *Human resources*
- **Owner/Creates:** hr_office · **Reads:** hr_office *(restricted)*
- **Types (18):** staff-record · contract · leave · attendance · recruitment ·
  offer-onboarding · job-change · probation · payroll-input · training ·
  performance · promotion · grievance · discipline · exit-clearance ·
  workforce-report · records-retention · staff-handover
- **Hand-offs:** `leave`←teaching-services; `recruitment`←school-approvals + department-planning.
- HR accounts require MFA. The dashboard summarizes work items only; this is
  not a personnel record, payroll, recruitment, case-management, or records
  retention system. Sensitive employee/applicant details must not be put in
  queue titles, details, or office responses.

**20. `it-services`** — *IT services*
- **Owner/Creates:** it_administrator · **Reads:** it_administrator *(restricted)*
- **Types (12):** account · password-reset · wifi-access · backup ·
  system-health · email-lms · integration-failure · change-release ·
  access-review · restore-test · incident-response · service-handover
- **Receives:** student `account-access`, `password-reset`, `wifi-access`, and
  `technical-support` requests (routed).
- The queue and its dashboard are workflow tracking only; infrastructure
  monitoring, backup/restore execution, deployment, and incident containment
  require separate integrations and controls.
- The `account` category records internal account/role work but does not enforce
  the required authority approval or temporary-role expiry.

#### Research & careers

**21. `research`** — *Research & postgraduate*
- **Owner/Creates:** research_postgraduate · **Reads:** research_postgraduate *(restricted, studentScoped)*
- **Types (17):** application-review · registration · supervisor · agreement · proposal · ethics-status · progress-report · candidate-leave · thesis-submission · defense · corrections · repository · funding · publication · research-event · integrity-status · research-handover
- **Receives:** student `thesis` and `research-support` (routed). **Hand-offs:** supervisor/defense-related teaching records and research-profile publication entries remain separate workflows; funding references may be coordinated with school approvals.
- Research staff require MFA. The dashboard is based on the latest 200 queue items and does not provide complete pipeline metrics. This queue is not a candidate, ethics, examiner, grants, or integrity case-management system; record non-confidential references only.

**22. `career-alumni`** — *Career & alumni services*
- **Owner/Creates:** career_alumni · **Reads:** career_alumni *(restricted, studentScoped)*
- **Types (18):** career-profile · appointment · workshop · employer · job-posting · internship · placement-report · career-event · graduate-transition · alumni-record · alumni-consent · alumni-event · mentoring · alumni-volunteer · donation · verification · career-report · career-handover
- **Receives:** student `internship`, `career-support`, `career-advising`, and `alumni-support` (routed). Graduation handover and official degree verification remain with the Registrar.
- Career/Alumni staff require MFA. The dashboard counts the latest 200 queue items only; this is not a structured career, employer, alumni, donation, or tracer-survey system. Store non-confidential workflow references only.

#### Quality & governance

**23. `quality-assurance`** — *Quality assurance*
- **Owner/Creates:** quality_assurance · **Reads:** quality_assurance *(restricted)*
- **Types (14):** quality-framework · indicator-definition · evaluation-cycle · program-review · internal-audit · accreditation · compliance · stakeholder-feedback · improvement-action · data-quality · quality-risk · management-review · quality-report · qa-handover
- **Hand-offs:** `accreditation`←school-approvals; institution-wide aggregates from published grades/evaluations are available at `GET /api/quality/overview`.
- QA staff require MFA. The overview exposes no comments or student, instructor, course, or enrollment-level data. Evaluation metrics require at least 10 eligible evaluations and 10 responses; published-score averages require at least 10 published scores. It does not expose source-office records or support edits.

**24. `executive-governance`** — *Executive governance*
- **Owner/Creates:** university_executive · **Reads:** university_executive *(restricted)*
- **Types (27):** strategic-goal · university-kpi · policy · budget-priority · enrollment-target · academic-calendar · delegation · governance-structure · program-approval · admissions-oversight · senate-decision · committee-minutes · results-oversight · executive-escalation · leadership-meeting · executive-communication · staffing-plan · student-welfare · research-partnership · risk-review · crisis-response · business-continuity · compliance-return · audit-follow-up · council-report · executive-decision · executive-handover
- **Hand-offs:** receives escalated items from school-approvals / quality-assurance.
- Executives require MFA. `GET /api/executive/overview` returns portal-wide student, staff-account, admissions, and current-term counts only; any count below 10 is suppressed. It does not expose person-, course-, school-, or department-level drill-down, financial/budget indicators, or sensitive clinic, counseling, discipline, or personnel records. Queue entries track work but do not grant delegated approval or source-record editing authority. Formal delegations, policy versioning, council/senate meeting records, risk/crisis management, regulator reporting, conflict checks, and handover of credentials are not implemented.

**25. `audit-review`** — *Audit & compliance log*
- **Owner/Creates:** registrar, it_administrator, university_executive · **Reads:** same *(restricted)*
- **Types (6):** grade-change · payment · clearance · hold · account · policy
- **Relationship to `audit_logs`:** backed by the audit spine (every module's
  `writeAudit` calls); the Audit-log page reads `GET /api/audit-logs`.

#### Guardian

**26. `guardian-summary`** — *Linked student summary*  ⚠️ *Virtual (dedicated page)*
- **Owner/Creates:** *(none)* · **Reads:** parent_guardian *(restricted)*
- **Types (3):** consent-event · consent-medical · discipline-notice
- **Relationship:** rendered by `GuardianPage` (`/api/guardian/student`), not by
  the generic workspace; the workspace routes reject it.

### D.4 Role → hub map (all 23 roles)

| Role | Owns (hub) | Contributes to (spoke-in) | Can read (spoke-out) |
| --- | --- | --- | --- |
| student | — | student-requests, medical-leave | student-requests, medical-leave |
| instructor | teaching-services | teaching-services | teaching-services |
| department_head | department-planning | department-planning | department-planning |
| dean | school-approvals | school-approvals | school-approvals, **registrar-services**, **laboratory-property** |
| registrar | registrar-services, audit-review, student-requests, campus-holds | registrar-services, audit-review, campus-holds | registrar-services, audit-review, student-requests, campus-holds |
| admissions_officer | admissions | admissions | admissions |
| academic_advisor | advising, student-requests | advising | advising, student-requests |
| finance | finance-operations, campus-holds | finance-operations, campus-holds | finance-operations, campus-holds |
| examination_office | examinations | examinations | examinations |
| library | library-services, campus-holds | library-services, campus-holds | library-services, campus-holds |
| dormitory | housing | housing | housing |
| student_affairs | student-affairs, campus-holds | student-affairs, campus-holds | student-affairs, campus-holds |
| campus_security | campus-security | campus-security | campus-security |
| health_clinic | medical-leave, clinic-operations | clinic-operations | medical-leave, clinic-operations |
| cafeteria_services | cafeteria | cafeteria | cafeteria |
| laboratory_property | laboratory-property | laboratory-property | laboratory-property |
| it_administrator | it-services, audit-review | it-services, audit-review | it-services, audit-review |
| hr_office | human-resources | human-resources | human-resources |
| research_postgraduate | research | research | research |
| career_alumni | career-alumni | career-alumni | career-alumni |
| quality_assurance | quality-assurance | quality-assurance | quality-assurance |
| university_executive | executive-governance, audit-review | executive-governance, audit-review | executive-governance, audit-review, **registrar-services**, **laboratory-property** |
| parent_guardian | — | — | guardian-summary |

*(Bold = access granted by the leadership edge on non-restricted modules, not by
ownership.)*

### D.5 Cross-hub hand-off index (shared category keys)

| Shared category | Hubs that share it |
| --- | --- |
| `curriculum` | department-planning → school-approvals |
| `grade-change` | school-approvals → audit-review |
| `graduation` | student-requests · school-approvals · registrar-services |
| `accreditation` | school-approvals · quality-assurance |
| `recruitment` / `staffing` / `staff-review` | department-planning · school-approvals · human-resources |
| `leave` | teaching-services · human-resources |
| `clearance` | finance-operations · library-services · laboratory-property · the `clearances` table |
| `club-event` | student-requests → student-affairs |
| `roommate` | student-requests → housing |
| `housing` | student-requests → housing |
| `thesis` | student-requests → research · teaching-services (thesis-advising) · library-services (thesis-repository) |
| `internship` | student-requests → career-alumni |
| `workload` | teaching-services · department-planning |
| `invigilation` | teaching-services · examinations |
| `research-profile` / `publication` | teaching-services · research |
| `medical-leave` | medical-leave hub · clinic-operations |
| `counseling-referral` / `welfare-referral` | advising · student-affairs |
| `discipline` / `disciplinary-appeal` | student-affairs · school-approvals |
| `scholarship` / `scholarship-quota` | finance-operations · admissions |
| `dorm-fee` / `fine` | housing · library-services → finance-operations |
| `account` | it-services · audit-review |
| `policy` | executive-governance · audit-review |
| `course-evaluation` | quality-assurance · (student evaluations) |

### D.6 The three special-case hubs (recap)

| Hub | Why it is special |
| --- | --- |
| `student-requests` | The only **automatic routing** hub (categories forwarded to owners). |
| `guardian-summary` | **Virtual** — rendered by a dedicated page; workspace routes reject it. |
| `campus-holds` | **Unassigned** — defined and API-accessible, but no role's navigation links to it. |
| `audit-review` | Backed by the **audit spine** (`audit_logs`), not by queue action forms. |

---

## Appendix E — Arrow Flows: Submit → Queue → Receiver

Every one of the 26 office work-queues, drawn as arrows:
**who submits ──(request types)──▶ [queue] ──▶ who handles · who can see · where it hands off.**

Legend: `──▶` submit/create · `[ ]` the queue (table partition) ·
`handles:` = owner roles (can update) · `sees:` = reader roles (can list) ·
`↳` = cross-queue hand-off.

### Academic core

**1) `teaching-services`**
```text
instructor ──( syllabus · course-material · messaging · office-hours · at-risk ·
               thesis-advising · workload · leave · substitute · grade-reminder ·
               research-profile · question-bank · invigilation · assessments )──▶
     ┌───────────────────────┐
     │   teaching-services   │   handles: instructor    sees: instructor
     └───────────────────────┘
↳ workload→department-planning · leave→human-resources ·
  invigilation/grade-reminder/assessments→examinations · thesis-advising→research
```

**2) `department-planning`**
```text
department_head ──( course-offering · workload · grade-moderation · curriculum ·
                    student-approval · budget · staff-review · recruitment ·
                    thesis-assignment )──▶
     ┌───────────────────────┐
     │  department-planning  │   handles: department_head    sees: department_head
     └───────────────────────┘
↳ curriculum→school-approvals · recruitment/staff-review→human-resources + school-approvals
```

**3) `school-approvals`**
```text
dean       ──( program · curriculum · timetable · grade-change · dismissal · readmission ·
                graduation · school-kpi · accreditation · staffing · grant ·
                disciplinary-appeal )──▶
student ─────( grade-appeal )─────────────▶   (ROUTED from student-requests)
     ┌───────────────────────┐
     │    school-approvals   │   handles: dean    sees: dean
     └───────────────────────┘
↳ grade-change→audit-review · accreditation→quality-assurance ·
  graduation→registrar-services + student-requests · staffing→human-resources ·
  disciplinary-appeal→student-affairs
```

**4) `registrar-services`**
```text
registrar  ──( admissions-record · enrollment · transcript-issue · academic-calendar ·
                promotion · registration-window · document-qr · credit-transfer ·
                duplicate-review · withdrawal-readmission · graduation-checklist ·
                diploma · grade-audit · alumni-handover )──▶
     ┌───────────────────────┐
     │   registrar-services  │   handles: registrar
     └───────────────────────┘   sees: registrar, dean, university_executive  (NOT restricted)
↳ receives: transcript-issue/document-qr (student-requests) ·
  admissions-record (admissions) · graduation-checklist (school-approvals)
```

**5) `examinations`**
```text
examination_office ──( exam-timetable · rooms-seating · invigilation · eligibility ·
                        result-publication · resit · malpractice )──▶
     ┌───────────────────────┐
     │     examinations      │   handles: examination_office    sees: examination_office
     └───────────────────────┘
↳ receives: invigilation (teaching-services) · timetable (school-approvals)
```

**6) `advising`**
```text
academic_advisor ──( meeting · course-plan · probation · welfare-referral )──▶
     ┌───────────────────────┐
     │        advising       │   handles: academic_advisor    sees: academic_advisor
     └───────────────────────┘
↳ welfare-referral→student-affairs (counseling-referral)
```

### Admissions & the student hub

**7) `admissions`**
```text
admissions_officer ──( application · documents · entrance-exam · merit · offer ·
                        waitlist · scholarship-quota · orientation )──▶
     ┌───────────────────────┐
     │       admissions      │   handles: admissions_officer    sees: admissions_officer
     └───────────────────────┘
↳ approved application ──▶ creates login + student ID ──▶ registrar-services (admissions-record)
  scholarship-quota→finance-operations
```

**8) `student-requests`**  (the ONLY routing hub)
```text
student ──( transcript · enrollment-letter · certificate · overload · withdrawal ·
            substitution · volunteer-hours · graduation · clearance-apply )──▶
     ┌────────────────────────────┐
     │      student-requests      │   handles: registrar, academic_advisor
     └──────────────┬─────────────┘   sees: student, registrar, academic_advisor
                    │  category routed by requestRouting
   ┌────────────────┼────────────────┬──────────────┬─────────────┐
   ▼                ▼                ▼              ▼             ▼
grade-appeal    housing /        club-event    internship     thesis
   │            roommate            │              │             │
   ▼                ▼                ▼              ▼             ▼
school-approvals  housing      student-affairs  career-alumni  research
 (Dean)         (Dormitory)     (St. Affairs)  (Career/Alumni) (R&P)

clearance-apply ──▶ writes 5 rows into `clearances` (library · finance · dormitory ·
                    laboratory · department), each cleared by that office
```

**9) `medical-leave`**
```text
student ──( leave-certificate )──▶
     ┌───────────────────────┐
     │     medical-leave     │   handles: health_clinic    sees: student, health_clinic
     └───────────────────────┘
↳ mirrors clinic-operations `medical-leave`
```

### Student life & welfare

**10) `student-affairs`**
```text
student_affairs ──( discipline · hearing · counseling-referral · special-needs ·
                     complaint · lost-found )──▶
student ─────────( club-event )───────────────▶  (ROUTED)
advising ────────( welfare-referral )─────────▶  (hand-off)
     ┌───────────────────────┐
     │    student-affairs    │   handles: student_affairs    sees: student_affairs
     └───────────────────────┘
↳ discipline ↔ school-approvals (disciplinary-appeal)
```

**11) `clinic-operations`**
```text
health_clinic ──( appointment · prescription · medical-leave · vaccination )──▶
     ┌───────────────────────┐
     │   clinic-operations   │   handles: health_clinic    sees: health_clinic
     └───────────────────────┘
```

**12) `cafeteria`**
```text
cafeteria_services ──( meal-plan · sponsored-meals · meal-count )──▶
     ┌───────────────────────┐
     │       cafeteria       │   handles: cafeteria_services    sees: cafeteria_services
     └───────────────────────┘
↳ meal-plan/sponsored-meals fees ↔ finance-operations
```

**13) `campus-security`**
```text
campus_security ──( entry-log · visitor · vehicle-pass · incident · exam-access )──▶
     ┌───────────────────────┐
     │    campus-security    │   handles: campus_security    sees: campus_security
     └───────────────────────┘
↳ exam-access ↔ examinations · entry-log populated by QR ID scans
```

**14) `housing`**
```text
dormitory ──( room-allocation · swap · check-in-out · inventory · maintenance ·
               visitor-curfew · dorm-fee )──▶
student ───( housing · roommate )───────────▶  (ROUTED)
     ┌───────────────────────┐
     │        housing        │   handles: dormitory    sees: dormitory
     └───────────────────────┘
↳ dorm-fee→finance-operations
```

### Facilities & resources

**15) `library-services`**
```text
library ──( catalog · circulation · fine · reservation · digital-access ·
             thesis-repository · clearance )──▶
     ┌───────────────────────┐
     │   library-services    │   handles: library    sees: library
     └───────────────────────┘
↳ clearance↔`clearances` (library row) · fine→finance-operations
```

**16) `laboratory-property`**
```text
laboratory_property ──( lab-booking · equipment-checkout · asset-inventory ·
                         maintenance · safety-training · lab-clearance )──▶
     ┌───────────────────────┐
     │  laboratory-property  │   handles: laboratory_property
     └───────────────────────┘   sees: laboratory_property, dean, university_executive  (NOT restricted)
↳ lab-clearance ↔ `clearances` (laboratory row)
```
The dedicated Laboratory workspace additionally implements lab and asset
registration, custodian/location transfers, lab-specific training records,
training-gated bookings, calibration-blocked loans, issue/return condition
records, service/incident reports, urgent unsafe-asset quarantine, and clearance
checks for active loans and assigned assets. The workspace requires MFA.

### Finance

**17) `finance-operations`**
```text
finance ──( scholarship · installment · loan · refund · penalty · reconciliation ·
             clearance · cashier-close )──▶
     ┌───────────────────────┐
     │  finance-operations   │   handles: finance    sees: finance
     └───────────────────────┘
↳ clearance↔`clearances` (finance row) · scholarship←admissions ·
  fine←library-services · dorm-fee←housing
```

**18) `campus-holds`**  ⚠️ defined but linked to no role navigation
```text
registrar ────────┐
finance ──────────┤──( financial · library · disciplinary · academic · housing )──▶
library ──────────┤
student_affairs ──┘
     ┌───────────────────────┐
     │     campus-holds      │   handles: registrar, finance, library, student_affairs
     └───────────────────────┘   sees: same  (API-only; user Holds page uses `registration_holds`)
```

### People & IT

**19) `human-resources`**
```text
hr_office ──( staff-record · contract · leave · attendance · recruitment ·
               offer-onboarding · job-change · probation · payroll-input ·
               training · performance · promotion · grievance · discipline ·
               exit-clearance · workforce-report · records-retention ·
               staff-handover )──▶
     ┌───────────────────────┐
     │    human-resources    │   handles: hr_office    sees: hr_office
     └───────────────────────┘
↳ leave←teaching-services · recruitment←school-approvals + department-planning
```

**20) `it-services`**
```text
it_administrator ──( account · password-reset · wifi-access · backup ·
                      system-health · email-lms · integration-failure ·
                      change-release · access-review · restore-test ·
                      incident-response · service-handover )──▶
     ┌───────────────────────┐
     │      it-services      │   handles: it_administrator    sees: it_administrator
     └───────────────────────┘
```

### Research & careers

**21) `research`**
```text
research_postgraduate ──( application · registration · supervisor · agreement ·
                           proposal · ethics-status · progress · thesis · defense ·
                           corrections · repository · funding · publication ·
                           research-event · integrity-status · handover )──▶
student ───────────────( thesis · research-support )──▶  (ROUTED)
     ┌───────────────────────┐
     │        research       │   handles: research_postgraduate    sees: research_postgraduate
     └───────────────────────┘
↳ supervisor/defense←teaching-services + department-planning · funding↔school-approvals
```

**22) `career-alumni`**
```text
career_alumni ──( career-profile · advising · employer · job-posting · internship ·
                   placement-report · career-event · graduate-transition · alumni-record ·
                   consent · alumni-event · mentoring · volunteering · donation ·
                   verification · reporting · handover )──▶
student ───────( internship · career-support · career-advising · alumni-support )──▶  (ROUTED)
     ┌───────────────────────┐
     │     career-alumni     │   handles: career_alumni    sees: career_alumni
     └───────────────────────┘
↳ tracer-survey←registrar-services (alumni-handover)
```

### Quality & governance

**23) `quality-assurance`**
```text
quality_assurance ──( quality-framework · indicator · evaluation · program-review · audit ·
                      accreditation · compliance · improvement · risk · report · handover )──▶
     ┌───────────────────────┐
     │   quality-assurance   │   handles: quality_assurance    sees: quality_assurance
     └───────────────────────┘
↳ accreditation←school-approvals · read-only institution aggregates←published grades/evaluations
```

**24) `executive-governance`**
```text
university_executive ──(strategic-goal · KPI · policy · budget-priority · enrollment-target ·
                          calendar · delegation · program/admissions/results oversight · senate ·
                          escalation · meeting · staffing · welfare · partnership · risk · crisis ·
                          compliance · audit-follow-up · reporting · decision · handover )──▶
     ┌───────────────────────┐
     │  executive-governance │   handles: university_executive    sees: university_executive
     └───────────────────────┘
↳ read-only, small-group-suppressed totals←/api/executive/overview · receives work escalations←school-approvals / quality-assurance
```

The executive role requires MFA. The overview returns institution-wide portal counts only and suppresses each count below 10. It does not provide sensitive-record access or the executive journey's requested budget/financial, risk, operational, and comparative drill-downs. Queue records are not a formal delegation-of-authority engine or approval of source-office transactions. Council/senate records, policy versioning, conflict-of-interest controls, crisis coordination, regulator submissions, and effective-dated executive handover are not implemented.

**25) `audit-review`**
```text
registrar ────────────┐
it_administrator ─────┤──( grade-change · payment · clearance · hold · account · policy )──▶
university_executive ─┘
     ┌───────────────────────┐
     │      audit-review     │   handles: registrar, it_administrator, university_executive
     └───────────────────────┘   sees: same — backed by the `audit_logs` spine
```

### Guardian

**26) `guardian-summary`**  ⚠️ virtual (dedicated page; workspace rejects it)
```text
parent_guardian ◀──( consent-event · consent-medical · discipline-notice )── GuardianPage
     ┌───────────────────────┐
     │    guardian-summary   │   handles: (none — read-only)
     └───────────────────────┘   sees: parent_guardian
```

> **Reading the whole picture:** 24 of the 26 queues are *direct* — the office that
> handles the work is the same office (or role set) that creates it. Only
> **`student-requests`** forwards automatically, and **`guardian-summary`** has no
> write side at all. Cross-queue traffic is carried by *shared category keys*
> (Appendix D.5), not by the router.

---

## Appendix F — Mermaid Flowcharts (24 Direct Queues)

One **separate** Mermaid flowchart per direct queue — the 24 queues that are not
the `student-requests` router and not the virtual `guardian-summary`.

**Legend:** `──▶` create/submit · `-.->` routed / hand-off / cross-link ·
bold box = the work queue · `handles:` = owner roles · `sees:` = reader roles.

### 1. `teaching-services`
```mermaid
flowchart LR
  IN["instructor"] -->|"syllabus · course-material · messaging · office-hours · at-risk ·<br/>thesis-advising · workload · leave · substitute · grade-reminder ·<br/>research-profile · question-bank · invigilation · assessments"| Q["teaching-services<br/>work queue"]
  Q --> OWN["handles: instructor"]
  Q --> SEE["sees: instructor"]
  Q -.->|workload| DP["department-planning"]
  Q -.->|leave| HR["human-resources"]
  Q -.->|"invigilation / grade-reminder / assessments"| EX["examinations"]
  Q -.->|thesis-advising| RE["research"]
```

### 2. `department-planning`
```mermaid
flowchart LR
  DH["department_head"] -->|"course-offering · workload · grade-moderation · curriculum ·<br/>student-approval · budget · staff-review · recruitment · thesis-assignment"| Q["department-planning<br/>work queue"]
  Q --> OWN["handles: department_head"]
  Q --> SEE["sees: department_head"]
  Q -.->|curriculum| SA["school-approvals"]
  Q -.->|"recruitment / staff-review"| HR["human-resources"]
  Q -.->|"recruitment / staff-review"| SA
```

### 3. `school-approvals`
```mermaid
flowchart LR
  DEAN["dean"] -->|"program · curriculum · timetable · grade-change · dismissal ·<br/>readmission · graduation · school-kpi · accreditation · staffing ·<br/>grant · disciplinary-appeal"| Q["school-approvals<br/>work queue"]
  STU["student"] -.->|"grade-appeal (routed)"| Q
  Q --> OWN["handles: dean"]
  Q --> SEE["sees: dean"]
  Q -.->|grade-change| AR["audit-review"]
  Q -.->|accreditation| QA["quality-assurance"]
  Q -.->|graduation| RS["registrar-services"]
  Q -.->|graduation| SR["student-requests (router)"]
  Q -.->|staffing| HR["human-resources"]
  Q -.->|disciplinary-appeal| SAf["student-affairs"]
```

### 4. `registrar-services`
```mermaid
flowchart LR
  REG["registrar"] -->|"admissions-record · enrollment · transcript-issue ·<br/>academic-calendar · promotion · registration-window · document-qr ·<br/>credit-transfer · duplicate-review · withdrawal-readmission ·<br/>graduation-checklist · diploma · grade-audit · alumni-handover"| Q["registrar-services<br/>work queue"]
  SR["student-requests (router)"] -.->|"transcript-issue / document-qr"| Q
  AD["admissions"] -.->|admissions-record| Q
  SA["school-approvals"] -.->|graduation-checklist| Q
  Q --> OWN["handles: registrar"]
  Q --> SEE["sees: registrar · dean · university_executive<br/>(NOT restricted)"]
```

### 5. `examinations`
```mermaid
flowchart LR
  EO["examination_office"] -->|"exam-timetable · rooms-seating · invigilation · eligibility ·<br/>result-publication · resit · malpractice"| Q["examinations<br/>work queue"]
  TS["teaching-services"] -.->|invigilation| Q
  SA["school-approvals"] -.->|timetable| Q
  Q --> OWN["handles: examination_office"]
  Q --> SEE["sees: examination_office"]
```

### 6. `advising`
```mermaid
flowchart LR
  AA["academic_advisor"] -->|"meeting · course-plan · probation · welfare-referral"| Q["advising<br/>work queue"]
  Q --> OWN["handles: academic_advisor"]
  Q --> SEE["sees: academic_advisor"]
  Q -.->|welfare-referral| SAf["student-affairs"]
```

### 7. `admissions`
```mermaid
flowchart LR
  AO["admissions_officer"] -->|"application · documents · entrance-exam · merit · offer ·<br/>waitlist · scholarship-quota · orientation"| Q["admissions<br/>work queue"]
  Q --> OWN["handles: admissions_officer"]
  Q --> SEE["sees: admissions_officer"]
  Q -.->|"approved application"| ID["create login + student ID"]
  ID -.->|admissions-record| RS["registrar-services"]
  Q -.->|scholarship-quota| FO["finance-operations"]
```

### 8. `medical-leave`
```mermaid
flowchart LR
  STU["student"] -->|"leave-certificate"| Q["medical-leave<br/>work queue"]
  Q --> OWN["handles: health_clinic"]
  Q --> SEE["sees: student · health_clinic"]
  Q -.->|"medical-leave"| CO["clinic-operations"]
```

### 9. `student-affairs`
```mermaid
flowchart LR
  SAf["student_affairs"] -->|"discipline · hearing · counseling-referral ·<br/>special-needs · complaint · lost-found"| Q["student-affairs<br/>work queue"]
  STU["student"] -.->|"club-event (routed)"| Q
  ADV["advising"] -.->|welfare-referral| Q
  Q --> OWN["handles: student_affairs"]
  Q --> SEE["sees: student_affairs"]
  Q -.->|discipline| SA["school-approvals"]
```

### 10. `clinic-operations`
```mermaid
flowchart LR
  HC["health_clinic"] -->|"appointment · prescription · medical-leave · vaccination"| Q["clinic-operations<br/>work queue"]
  Q --> OWN["handles: health_clinic"]
  Q --> SEE["sees: health_clinic"]
  Q -.->|"medical-leave"| ML["medical-leave"]
```

### 11. `cafeteria`
```mermaid
flowchart LR
  CS["cafeteria_services"] -->|"meal-plan · sponsored-meals · meal-count"| Q["cafeteria<br/>work queue"]
  Q --> OWN["handles: cafeteria_services"]
  Q --> SEE["sees: cafeteria_services"]
  Q -.->|"meal-plan fees"| FO["finance-operations"]
```

### 12. `campus-security`
```mermaid
flowchart LR
  SEC["campus_security"] -->|"entry-log · visitor · vehicle-pass · incident · exam-access"| Q["campus-security<br/>work queue"]
  Q --> OWN["handles: campus_security"]
  Q --> SEE["sees: campus_security"]
  Q -.->|exam-access| EX["examinations"]
```

### 13. `housing`
```mermaid
flowchart LR
  DORM["dormitory"] -->|"room-allocation · swap · check-in-out · inventory ·<br/>maintenance · visitor-curfew · dorm-fee"| Q["housing<br/>work queue"]
  STU["student"] -.->|"housing / roommate (routed)"| Q
  Q --> OWN["handles: dormitory"]
  Q --> SEE["sees: dormitory"]
  Q -.->|dorm-fee| FO["finance-operations"]
```

### 14. `library-services`
```mermaid
flowchart LR
  LIB["library"] -->|"catalog · circulation · fine · reservation ·<br/>digital-access · thesis-repository · clearance"| Q["library-services<br/>work queue"]
  Q --> OWN["handles: library"]
  Q --> SEE["sees: library"]
  Q -.->|clearance| CL["clearances table<br/>(library row)"]
  Q -.->|fine| FO["finance-operations"]
```

### 15. `laboratory-property`
```mermaid
flowchart LR
  LP["laboratory_property"] -->|"lab-booking · equipment-checkout · asset-inventory ·<br/>maintenance · safety-training · lab-clearance"| Q["laboratory-property<br/>work queue"]
  Q --> OWN["handles: laboratory_property"]
  Q --> SEE["sees: laboratory_property · dean · university_executive<br/>(NOT restricted)"]
  Q -.->|lab-clearance| CL["clearances table<br/>(laboratory row)"]
```

### 16. `finance-operations`
```mermaid
flowchart LR
  FIN["finance"] -->|"scholarship · installment · loan · refund · penalty ·<br/>reconciliation · clearance · cashier-close"| Q["finance-operations<br/>work queue"]
  AD["admissions"] -.->|scholarship| Q
  LIB["library-services"] -.->|fine| Q
  DORM["housing"] -.->|dorm-fee| Q
  Q --> OWN["handles: finance"]
  Q --> SEE["sees: finance"]
  Q -.->|clearance| CL["clearances table<br/>(finance row)"]
```

### 17. `campus-holds`
```mermaid
flowchart LR
  REG["registrar"] -->|"financial · library · disciplinary · academic · housing"| Q["campus-holds<br/>work queue"]
  FIN["finance"] -->|"same types"| Q
  LIB["library"] -->|"same types"| Q
  SAf["student_affairs"] -->|"same types"| Q
  Q --> OWN["handles: registrar · finance · library · student_affairs"]
  Q --> SEE["sees: same"]
  Q -.->|"user Holds page"| RH["registration_holds table"]
```

### 18. `human-resources`
```mermaid
flowchart LR
  HR["hr_office"] -->|"staff-record · contract · leave · attendance · recruitment ·<br/>job-change · payroll-input · training · performance · grievance · exit · retention · handover"| Q["human-resources<br/>work queue"]
  TS["teaching-services"] -.->|leave| Q
  SA["school-approvals"] -.->|recruitment| Q
  DP["department-planning"] -.->|recruitment| Q
  Q --> OWN["handles: hr_office"]
  Q --> SEE["sees: hr_office"]
```

### 19. `it-services`
```mermaid
flowchart LR
  IT["it_administrator"] -->|"account · password-reset · wifi-access · backup ·<br/>system-health · email-lms · change/release · access review · restore test · incident · handover"| Q["it-services<br/>work queue"]
  Q --> OWN["handles: it_administrator"]
  Q --> SEE["sees: it_administrator"]
```

### 20. `research`
```mermaid
flowchart LR
  RP["research_postgraduate"] -->|"candidature · supervision · proposal · ethics-status · progress ·<br/>thesis · defense · corrections · repository · funding · outputs · handover"| Q["research<br/>work queue"]
  STU["student"] -.->|"thesis / research-support (routed)"| Q
  TS["teaching-services"] -.->|"supervisor / defense"| Q
  DP["department-planning"] -.->|thesis-assignment| Q
  Q --> OWN["handles: research_postgraduate"]
  Q --> SEE["sees: research_postgraduate"]
  Q -.->|funding| SA["school-approvals"]
```

### 21. `career-alumni`
```mermaid
flowchart LR
  CA["career_alumni"] -->|"career guidance · employer · job · internship · events ·<br/>graduate transition · alumni · mentoring · giving · verification · handover"| Q["career-alumni<br/>work queue"]
  STU["student"] -.->|"internship / career / alumni support (routed)"| Q
  RS["registrar-services"] -.->|alumni-handover| Q
  Q --> OWN["handles: career_alumni"]
  Q --> SEE["sees: career_alumni"]
```

### 22. `quality-assurance`
```mermaid
flowchart LR
  QA["quality_assurance"] -->|"quality-framework · indicator · evaluation · program-review · audit · accreditation · compliance · improvement · risk · report · handover"| Q["quality-assurance<br/>work queue"]
  SA["school-approvals"] -.->|accreditation| Q
  QA -->|"read-only, published institutional aggregates"| KPI["/api/quality/overview"]
  Q --> OWN["handles: quality_assurance"]
  Q --> SEE["sees: quality_assurance"]
```

Quality Assurance requires MFA. The overview exposes institution-wide aggregates from published grades and course evaluations only; evaluation counts and averages are suppressed unless at least 10 eligible evaluations and 10 responses exist. It never returns evaluation comments, student/instructor identities, or course/enrollment-level metrics. The role does not provide direct access to source-office records or authority to update them. Framework configuration, audit/review execution, action verification, broad institutional data access, and QA sub-role separation remain outside the implementation.

### 23. `executive-governance`
```mermaid
flowchart LR
  UE["university_executive"] -->|"university-kpi · policy · senate-decision ·<br/>committee-minutes · university-approval"| Q["executive-governance<br/>work queue"]
  SA["school-approvals"] -.->|escalation| Q
  QA["quality-assurance"] -.->|escalation| Q
  Q --> OWN["handles: university_executive"]
  Q --> SEE["sees: university_executive"]
```

### 24. `audit-review`
```mermaid
flowchart LR
  REG["registrar"] -->|"grade-change · payment · clearance · hold · account · policy"| Q["audit-review<br/>work queue"]
  IT["it_administrator"] -->|"same types"| Q
  UE["university_executive"] -->|"same types"| Q
  Q --> OWN["handles: registrar · it_administrator · university_executive"]
  Q --> SEE["sees: same"]
  Q -.->|"audit spine"| AL["audit_logs table"]
```

> The two queues **not** diagrammed here are `student-requests` (the router — see
> D.2/E-8) and `guardian-summary` (virtual, read-only — see E-26).

---

## Appendix G — Mermaid: The Two Non-Direct Queues

Completing the set of 26 with the two that are **not** direct queues: the
`student-requests` **router** and the virtual `guardian-summary`.

### 25. `student-requests` — the router hub
```mermaid
flowchart LR
  STU["student<br/>(only creator)"] -->|"all 15 request types:<br/>transcript · enrollment-letter · certificate · grade-appeal ·<br/>overload · withdrawal · substitution · housing · roommate ·<br/>club-event · volunteer-hours · internship · thesis ·<br/>graduation · clearance-apply"| Q["student-requests<br/>ROUTER hub"]
  Q --> OWN["handles: registrar · academic_advisor"]
  Q --> SEE["sees: student · registrar · academic_advisor"]
  Q -.->|"grade-appeal"| SA["school-approvals (Dean)"]
  Q -.->|"housing · roommate"| HO["housing (Dormitory)"]
  Q -.->|"club-event"| SAf["student-affairs"]
  Q -.->|"internship"| CA["career-alumni"]
  Q -.->|"thesis"| RE["research"]
  Q -.->|"clearance-apply"| CL["clearances table<br/>5 rows: library · finance ·<br/>dormitory · laboratory · department"]
  Q -.->|"every other category<br/>stays here"| STAY["registrar / advisor<br/>handle in place"]
```

### 26. `guardian-summary` — virtual, read-only
```mermaid
flowchart LR
  WS["any workspace request<br/>/api/workspace/guardian-summary"] -.->|"rejected"| GS["guardian-summary<br/>virtual queue<br/>(defined in config)"]
  GS -->|"rendered by the dedicated page,<br/>NOT the generic workspace"| GP["GuardianPage<br/>(/api/guardian/student)"]
  GP -->|"consent-event · consent-medical · discipline-notice"| PG["parent_guardian"]
  PG --> SEE["sees: parent_guardian<br/>(read-only viewer)"]
  PG -.->|"any write attempt"| NO["handles: none"]
  GP -.->|"data comes from linked student's<br/>registrations, holds, clinic, discipline"| DATA["student records"]
```

> That completes all 26 queues: **24 direct** (Appendix F) + the **router**
> `student-requests` + the **virtual** `guardian-summary` (this appendix).

---

*End of documentation.*

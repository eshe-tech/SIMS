<<<<<<< HEAD
# Mizan-Tepi University Campus Portal

A runnable campus-services MVP built with React, CSS, JavaScript, Node.js, Express, and MySQL. It covers **23 campus roles** with core academic flows plus office work queues for every major feature area in the campus requirements list.

This is a starter application for local evaluation, not a complete university ERP. Payment recording is simulated. Do not use it for real payments or production medical/disciplinary records.

> 📘 **Full project documentation:** see [`DOCUMENTATION.md`](./DOCUMENTATION.md) for the complete, source-code-based write-up — architecture, database design, roles & access control, every feature, the full API reference, key workflows, security, and testing.
>
> The same document is also available as ready-to-read files: [`DOCUMENTATION.pdf`](./DOCUMENTATION.pdf) (64 pages, diagrams rendered), [`DOCUMENTATION.docx`](./DOCUMENTATION.docx) (Microsoft Word, diagrams embedded as images), and [`DOCUMENTATION.html`](./DOCUMENTATION.html) (open in a browser and print to PDF).

## Requirements

- Node.js 20 or newer and npm
- MySQL 8.0 or newer

## Run locally

1. Create an empty MySQL database:

   ```sql
   CREATE DATABASE campus_portal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

2. Copy `.env.example` to `.env` and set the MySQL credentials and a long random `JWT_SECRET`.
3. Install packages and start the app:

   ```sh
   npm install
   npm run dev
   ```

   The first API start creates the tables and sample data. Vite serves the React app at <http://localhost:5173>; the API listens at <http://localhost:4000>.

4. Sign in with one of the 23 sample accounts. Every initial demo account uses `Campus123!` (or the `DEMO_PASSWORD` value in `.env` when the account is first created).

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

Demo accounts (except the Admissions Officer) start in applicant mode. After sign-in they can access only **Admissions** and **My profile** until an Admissions Officer approves an application. Submit the form using a new personal email and password; approval creates and activates that person's own account with the selected role. The Admissions Officer demo account stays available to review applications.

### Example workflow: student attendance and grades

Follow this example to start the app, submit and approve a student application, then use the approved student account to check campus services.

1. **Start the app.** From the project folder, run `npm run dev` and open <http://localhost:5173>. Make sure MySQL is running and `.env` has the correct database settings.
2. **Submit as a student applicant.** Choose **Student · student@campus.test** from **Demo accounts** and sign in using `Campus123!`. Only **Admissions** and **My profile** are available before approval. Complete the Admissions form with a new personal email/password and the required student details, then submit.
3. **Approve the application.** Sign out, choose **Admissions Officer · admissions@campus.test**, and open **Admissions**. Review and approve the submitted application.
4. **Use the approved account.** Sign out and sign in with the personal email/password used on the application. Student services are now available. The original shared demo login remains restricted for future applicant demonstrations.
5. **Continue the academic workflow.** Use the approved student account to review courses. To test teaching, sign in with the instructor demo login, submit a staff application using a new email, and have the Admissions Officer approve it before opening instructor services.

Changes made in this workflow are saved to the local database. Students provide a program, year level, previous school, Grade 12 score, and score document; staff applicants provide a qualification, experience, graduated campus, CGPA, and degree document. Sign in as `admissions@campus.test` to review and approve submitted applications.

You can submit either by completing every field or by uploading the document (the fields fill automatically). Program/qualification and year/experience are only shown after admission is complete.

### Create and activate a semester

1. Sign in as the Registrar (`registrar@campus.test` / `Campus123!`) and open **Academic calendar**.
2. Create an academic year, for example `2026/2027`, and enter its start and end dates.
3. Create a term in that year. For the seeded Fall sections, use the name `Fall 2026` and term code `Fall`. Enter the term dates and the registration, add/drop, withdrawal, and grade-submission deadlines that apply. Registration can open before the term begins, and grade submission can be due after it ends; add/drop and withdrawal deadlines must fall during the term.
4. Select **Activate this term when created** before saving, or select **Activate** beside an existing term. The active term appears in the portal header and dashboard.
5. Create course offerings using the same term name. Students can register only for sections matching the active term and within its registration dates; existing holds, prerequisites, capacity, schedule, and credit-limit rules still apply.

To correct a calendar entry, select **Edit** next to the academic year or term, change its fields in the form, then choose **Save academic year** or **Save term**. Use **Cancel edit** to discard unsaved changes. An academic-year range cannot be shortened past an existing term. Term names and codes cannot be changed while course sections use them, but dates and deadlines can still be corrected.

If no term is active, course registration is blocked until the Registrar activates one.

Uploads are capped at **900 KB** per picture or document (the database packet limit) — the browser shrinks photos automatically, so a normal phone picture works without any manual resizing.

## Useful commands

- `npm run dev` — run the API and Vite development server together.
- `npm run build` — create the production frontend bundle in `dist/`.
- `npm start` — start the API server.
- `npm run check` — basic Node.js syntax checks.
- `npm test` — role/workspace permission and configuration tests.

## In-app notifications

Signed-in users can open the bell in the top bar to view recent notifications, unread counts, and mark one or all as read. The list refreshes automatically while the portal is open. Notifications are stored in the database and scoped to the recipient; attendance and academic-calendar alerts can also be delivered to linked guardians. Calendar creation, activation, and edits notify instructors assigned to sections and students enrolled in the affected term, rather than unrelated campus users. Other important events include submitted requests and their status changes, admission decisions, account changes, course registration, absences, grade updates, invoice/payment/discount/refund changes, and clearance updates. These are in-app notifications only; email, SMS, browser push, and delivery while signed out are not configured.

## Campus identification numbers

Each person has one canonical campus ID. A student's `MTU-STU-####` campus card ID is also their student number; a staff member's `MTU-STF-####` campus card ID is also their staff ID. The ID is the same on the profile, printed card, staff user directory, admissions record, transcript, attendance, and other student records. Existing records are synchronized to their campus card ID when the server starts.

## Feature coverage

### Student (core + extras)

- Profile, course add/drop, timetable, grades & GPA, fees & demo payments, attendance
- Clearance tracker across library, finance, dorm, lab, and department
- Document and academic requests (transcript, letters, grade appeal, overload, withdrawal, substitution)
- **Official document downloads** — Transcript, Enrollment letter, and Certificate of Enrollment are printable, QR-verifiable documents. The **Official** stamp is unlocked once the matching request is completed; a student opens their own document, and the Registrar / Department Head / Academic Advisor can open any student's by student number.
- Digital student ID with a scannable QR credential for campus entry, library, cafeteria, and exams (ATM-style card, printable once; lost IDs are reported and reissued by the Registrar/IT Office). The QR encodes the card ID, so scans continue to work after the on-screen credential refreshes; scan endpoints check the card's current status. The Class entry scanner can read the QR with a phone camera or use a keyboard scanner/manual ID; phone camera access requires HTTPS.
- Degree audit (credits completed, remaining courses, graduation progress)
- Anonymous course evaluations before grades are released
- **Exam timetable:** published exam schedules show the venue, duration, assigned seat, attendance percentage, and eligibility reasons. Active registration holds, outstanding balances, and attendance below 75% block exam-hall check-in.
- **Alumni portal:** after an approved graduation application, configured degree requirements, all five clearance offices, zero fee balance, no active holds, and a minimum 2.00 cumulative GPA are verified, the Registrar can approve graduation and hand the record over. This changes the student status, writes status/audit history, and creates a unique alumni number. Graduates can update their employment profile and tracer survey; contact information is visible to Alumni Services only when the graduate consents.
- Dorm / roommate, clubs & events, volunteer hours, internship and thesis tracking requests
- **Legacy Dorm application requests:** submitting a dorm application through the generic Student requests queue assigns the next available bed immediately. The dedicated Housing services page instead uses term-based applications with Housing Office review before allocation. A fresh demo database is seeded with Demo Block A (two rooms, four beds each); on a configured campus database, the Housing Office must add available inventory.
- **Request responses:** every student work request receives an immediate receipt and appears on the student dashboard with its latest status and office response. Offices must include a response whenever they change a request's status.
- Graduation and clearance applications
- Status-only medical-leave requests
- Registration holds view (blocks enrollment while active)

### IT Administrator

- MFA-protected IT services work queue for account support, access reviews, incidents, integration failures, backup/restore checks, change/release tracking, and handovers
- Dashboard counts reflect tracked work items only; infrastructure monitoring, backup/restore execution, deployments, secrets management, and incident containment are not connected
- The MVP has one IT role and does not enforce separate privileged accounts or second-person approval for high-risk actions

### HR Office

- MFA-protected restricted workflow queue for tracking recruitment/onboarding, contracts, leave, staff changes, payroll-input tasks, training, performance, employee relations, exit, retention, and handover
- Dashboard counts reflect HR queue items only. Authoritative personnel files, payroll, applicant scoring/documents, leave balances, confidential grievance/discipline case management, employee self-service, automated reminders/access changes, retention execution, and separate HR job roles are not implemented
- Do not enter salary/bank data, medical details, confidential employee-relations evidence, or applicant documents in queue text

### Faculty / Instructor

- Faculty dashboard: current-term teaching sections and student counts, today's classes, attendance tasks, at-risk alerts, and grade-submission deadline
- Class lists, attendance, assessments and grade entry, teaching timetable
- **Faculty workflows:** instructors accept or request changes to course assignments, submit syllabi for department approval, publish course announcements, request leave or teaching support, offer office-hour slots, and manage research/service portfolio records.
- **Final-grade approval:** grade submissions require every active enrollment to have a final score and follow Department Head → Dean → Registrar review. Returned submissions unlock instructor corrections; released submissions are immutable through the instructor grade editor and are audited. A term's student-visible grades are released only after all assigned sections with active enrollments receive Registrar approval.
- **Department and staff queues:** Department Heads assign/reassign instructors within their department, review syllabi and moderate grades, and assign thesis supervisors. Department-approved faculty leave requests move to HR for final review. The Examination Office can assign invigilators; overlapping duties are rejected and assignments notify instructors.
- **Advising and supervision:** instructors can record confidential notes for explicitly assigned advisees, manage thesis/project milestones, schedule defenses, enter defense marks, and keep dated supervision meeting logs. Department Heads can create supervision assignments for students and faculty in their department.
- **Office hours:** instructors publish future slots with capacity; students can book or cancel an appointment, and instructors see the roster.
- Student-at-risk alerts (low attendance or failing score)
- **Automatic attendance:** the instructor opens **My classes**, picks a section and a date, and presses **Start attendance**. Students scan their digital ID at the **Class entry scanner** on the way into class, and the roster fills itself in — no roll-call typing. Students who never scan are marked absent automatically when the class ends.
- Teaching services queue: syllabus, materials, messaging, office hours, thesis advising, workload, leave/substitute, grade reminders, research profile, question bank, invigilation

### Department Head / Dean

- Student directory, **create course offerings**, clearance oversight
- **Department dashboard and planning:** the Head’s home shows their department’s student/faculty totals, current-term sections and seat use, pending syllabus/grade/faculty/student approvals, teaching workload, course attendance/pass rates, and at-risk students. Department planning also assigns advisors within the department and exports an auditable semester CSV report.
- **Department request scope:** student overload, withdrawal, and substitution requests are routed to the Department Head; only the head for the student’s department can see or update them. Advisor assignment and the Department Head’s full student-record view are likewise restricted to that department.
- Department planning: offerings, workload balance, grade moderation, curriculum, student approvals, budget, staff review, thesis assignment
- School approvals: programs, curriculum, timetable, grade changes, dismissals/readmissions, graduation lists, KPIs, accreditation, staffing, grants, disciplinary appeals
- **Dean school dashboard:** each Dean is assigned to one school and sees its departments, students by year, staff, term sections, pending grade sign-offs, student escalations, unstaffed sections, department attendance/pass-rate comparisons, and probation/suspension cases. School CSV exports are audit-logged.
- **Dean appointments:** IT, HR, or University Executive can record a school appointment. Replacing a Dean ends the prior appointment, restores the prior account role, and transfers the school approval scope to the successor.
- Student grade appeals, dismissal/readmission appeals, and disciplinary appeals route to the School approvals queue. Dean grade review is restricted to departments in the Dean’s assigned school; Registrar approval remains the final grade publication step.
- **Department offering-plan chain:** Department Heads submit course-offering plans through Department planning. The Dean sees only plans from departments in their school and approves, returns, rejects, or holds them; approved plans move to the Registrar queue for publication tracking.

### Registrar / Admissions / Advisor

- Registrar: admissions records, enrollment, transcripts, calendar, promotion, registration windows, document QR verification, credit transfer, duplicate merge, withdrawal/readmission, graduation checklist, diploma log, grade-change audit, alumni handover, the central **Student requests** queue, and official Letters & certificates
- **Registrar overview:** a live registry dashboard summarizes active students, submitted applications, final grades awaiting Registrar release, graduation requests, the active term's key deadlines, and counts for document, hold, and clearance queues. Queue links open their existing review workspaces.
- **Student directory with full records** (Registrar / Department Head): open any student straight from the directory to see their identity and photo, outstanding fees, attendance rate, active holds, course history with grades, and office clearance — all on one screen.
- **Create course offerings** (Registrar / Department Head): add a catalogue course (e.g. `BIO101`) and schedule a section — semester, section code, class day, start/end time, room, capacity — then assign the instructor. Duplicate sections, room double-bookings, instructor clashes, and bad times are rejected with clear messages; every creation is audit-logged. New offerings appear immediately for students under **Course registration** and for the assigned instructor under **My classes**. Students self-register (holds, capacity, duplicate-course, and schedule-conflict rules apply).
- Holds system for financial, library, disciplinary, academic, and housing blocks
- Admissions: applications, document verification, entrance exams, merit ranking, offers, waitlist, scholarship/quota, orientation
- **Applicant document review:** the Admissions Officer or Registrar can open/download the exact document an applicant uploaded (Grade 12 score sheet for students, degree document for staff) directly from the review table, alongside their captured photo, before approving or rejecting.
- Student admissions onboarding: first-login application form for every role except the Admissions Officer (student: Program / Year level / Previous school / Grade 12 score / Grade 12 document; staff: Qualification / Experience / Graduated campus / CGPA / Degree document), document upload, built-in **camera to capture a profile picture** (or upload a photo), applicant review/approve/reject; approval fulfills the record and digital ID
- Captured profile picture flows to the account, then appears on **My profile** and on the **digital ID** card
- **My profile has its own picture editor** — any signed-in user (applicant or approved) can open the camera or upload a new photo, and remove it. Saving updates the picture immediately everywhere it is shown: My profile, the digital ID card, the dashboard greeting, the sidebar and top bar, the student directory, the applicant review list, and the lost-ID reports list.
- **Account security:** every signed-in user can change their own sign-in password from **My profile** using the **Change password** panel (current password verified, minimum 8 characters). The shared `@campus.test` demo accounts keep their fixed demo password and cannot change it.
- Uploaded pictures are center-cropped and downscaled (max 1024 px JPEG) in the browser, so phone photos stay small and save reliably.
- Advisor: advisee meetings, course plans, probation and welfare referrals (restricted)

### Campus offices

- **Finance:** invoices, payments, scholarships/waivers, installments, loans, refunds, penalties, reconciliation, financial clearance, cashier close, holds
- **Exams:** timetable, rooms/seating, invigilation, eligibility, results, resits, malpractice
- **Exam scheduling:** Examination Office / Registrar schedule or reschedule section exams. Room and enrolled-student time clashes are rejected, seats are assigned, and enrolled students receive notifications. Authorized staff can review eligibility and record ID-number check-in from 60 minutes before the exam through its end.
- **Library:** searchable bibliographic catalogue with item-level barcodes and locations; configurable loan limits, due dates, renewals, overdue/replacement/damage charges and waivers; member checkout, return, reservation queues, digital-resource access metadata, acquisition/donation/interlibrary/research/study-space/printing/repository requests, library clearance linked to student holds and finance invoices, stocktaking comparisons, usage reports, handover requests, and device-event synchronization. The circulation desk queues offline checkouts/returns locally with idempotent replay when the campus service reconnects. Physical gate/RFID hardware, campus-network access enforcement, and third-party finance/registrar connections still require deployment-specific adapters.
- **Housing services:** students submit term-based applications with room preferences, track allocation, file move-in/move-out inspections, request checkout, and report facility work orders or incidents. Housing staff review applications by eligibility and computed priority, allocate suitable single/accessibility-configured rooms, manage key issue/return and visitor registers, complete residence events, review inspections and incidents, schedule safety checks, maintain fees/policies, and synchronize housing invoices with dormitory clearance. Existing routed student requests and inventory management remain available. No gate, RFID, or third-party hardware connection is assumed; device integrations require deployment-specific adapters.
- **Student Affairs:** confidential incident/complaint intake with anonymous reports, assigned case access and access logging, delivered allegation notices with student responses, investigation/hearings, conflict declarations, independent appeal review, appeal-delayed sanctions, Finance invoices and time-limited disciplinary holds, private welfare referrals, clubs/events/programs, and accepted handovers that reassign cases only to an uninvolved officer. Student Affairs staff require MFA; Campus Security has a separate event-safety review queue.
- **Campus Security:** MFA-protected dashboard and aggregate in-app ID-check count; status/zone-aware campus-ID checks with logged denials; visitor and vehicle pass records; patrol checkpoints; incidents/referrals; emergency response; maintenance; lost-and-found custody; zone/device registers; and shift handovers. Active disciplinary holds deny campus access. Event safety reviews remain a separate queue. Physical readers, camera/alarm systems, SMS alerts, offline gate control, evidence uploads/footage release, and institution-specific retention rules require approved deployment integrations. The current app has one Campus Security role, so supervisor/gate/control-room separation of duties is not modeled.
- **Health Clinic:** MFA-protected clinic dashboard, student consent and appointment requests, private student health profiles, assigned staff triage and encounters, encrypted clinical notes/orders, referrals and student medical-certificate requests with privacy-minimal public verification. Medical information is not written to shared office workflows. This is a limited portal workflow, not an electronic health record: pharmacy inventory/dispensing, lab results, clinical decision support, external referrals, statutory reporting, and clinical sub-role separation still require approved systems and policy.
- **Cafeteria:** MFA-protected workspace for publishing menus, defining meal plans, reviewing student enrollment requests, scanning QR/student IDs with duplicate and plan-limit checks, recording pay-per-meal receipts, stock movements, food-safety checks, urgent feedback, and audit history. Finance separately approves sponsorship references. Billing settlement, automatic Housing/Registrar eligibility, supplier procurement, calibrated sensor integrations, offline scanning, and job-level Cafeteria roles are not connected.
- **Laboratory / Property:** MFA-protected staff workspace and student/instructor self-service for lab registration, asset custody and transfer history, lab-specific safety training, training-gated booking and equipment loans, calibration due dates, equipment returns, unsafe-asset quarantine, maintenance/incident reporting, and Laboratory clearance. Approved bookings and loans are auditable. Procurement, student course eligibility, physical door access, chemical/hazardous-material control, offline scanning, disposal committees, and distinct technician/property/safety roles are not integrated.
- **IT:** accounts/roles, password resets, Wi-Fi/portal access, backups, system health, email/LMS integration, audit review
- **HR:** staff records, contracts, leave, attendance, recruitment, promotion, training, performance
- **Research / PG:** MFA-protected restricted workflow queue for candidature, supervision, proposals, ethics status, progress, thesis/examination, defenses, repository, grants and outputs. Students can route thesis/research-support requests and see their own status. It is not a candidate or research-record system; do not store thesis/participant data, ethics protocols, examiner reports, integrity evidence, or confidential grant documents in queue text. Structured admissions, approvals, ethics gates, examinations, repository, grants and case-management integrations, and separate Research Office roles are not implemented.
- **Career / Alumni:** MFA-protected restricted workflow queue for career guidance, employer/job and internship tracking, career events, graduate transition, alumni records/consent/events, mentoring, volunteering, giving, verification referrals and handover. Students can route internship/career/alumni requests and see their own status. This is not a career/alumni record system; do not put CVs, contact data, grades/transcripts, consent evidence, donor/payment details or sensitive placement information in queue text. Structured employer verification, job/internship approvals, student-consent sharing, alumni conversion/opt-out, mentoring, donations, tracer surveys, communications, and separate office roles are not implemented.
- **Alumni handover:** Registrar reviews graduation candidates and readiness blockers before approval. Career / Alumni staff see graduate profiles and tracer responses; personal contact details are withheld unless the graduate opts in.
- **Quality Assurance:** MFA-protected restricted workflow queue plus institution-wide aggregate indicators from published grades and evaluations. Evaluation metrics are suppressed below 10 eligible evaluations or 10 responses; the score average is suppressed below 10 published scores. Comments and student, instructor, course, and enrollment-level data are not exposed. QA cannot edit source-office records. Framework configuration, audit/review execution, improvement-action verification, broad institutional data access, and QA sub-role separation are not implemented.
- **Executive:** MFA-protected restricted governance queue and portal-wide aggregate student, staff-account, admissions, and current-term counts (groups under 10 are suppressed). Executive queue entries track goals, policies, budget priorities, academic oversight, risk, reporting and handover; they do not grant source-office editing or delegated approval authority. Financial/budget indicators, comparative drill-downs, council/senate records, formal delegations, conflict controls, crisis management, regulator returns, and executive handover controls are not implemented. Sensitive clinical, counseling, discipline, and personnel files remain outside this overview.
- **Parent / Guardian:** read-only summaries for linked students. Attendance, published grades, fee balances, and clearance are hidden by default and can be shared per guardian by the student; multiple existing links are supported. Clinical, counseling, advising, and disciplinary records are excluded. Invitation/identity verification, registrar link approval, age/legal-policy rules, sponsor-specific payment access, payments/installment plans, messaging, consent documents, and guardian registration are not implemented.

### Cross-cutting campus features

- Clearance workflow chaining library → finance → dorm → lab → department
- **Student-request routing:** every request is submitted once from **Student requests** and forwarded to the office that owns the work — Dorm / roommate → **Housing**, clubs / events → **Student Affairs**, internship → **Career & Alumni**, thesis → **Research & Postgraduate**, grade appeal → **Dean (School approvals)**. Transcripts, enrollment letters, certificates, overload, withdrawal, substitution, graduation, and clearance stay in the central queue handled by the **Registrar** and **Academic Advisor**. Each office queue shows the requests routed to it (labelled "Club / event approval", "Roommate request", etc.), and only the owning office can update them.
- **Clearance applications create the real clearance records:** submitting "Apply for clearance" opens (or reopens) the Library, Finance, Dormitory, Laboratory and Department rows in the **Clearance tracker** so each office can clear the student.
- QR student ID verify endpoint and scan logging
- One-time-print campus ID for every role; lost-ID report and Registrar/IT reissue workflow
- Approval-oriented office queues for sensitive academic and administrative actions
- Holds that block registration until cleared
- Audit log visible to Registrar, IT, and University Executive
- Role-restricted queues (medical, advising, discipline, and related data are not broadly visible)

### Automatic attendance (digital-ID wall scanner)

- **The Class entry scanner is always active.** Students scan their digital ID (QR) — or the printed campus/student number such as `MTU-STU-0001` — at the classroom door.
- **Every scan is recorded with its exact entry time**, even before the instructor opens the class. If no attendance session is open yet, the scan is stored as an entry log and the student sees "recorded at the class entry".
- **The instructor activates attendance** from **My classes** (Start attendance). Any scans already taken for that class + date are matched automatically using the scheduled class start time:
  - scanned within the grace window (`late_after_minutes`, default 10) → **present**
  - scanned after the grace window → **late**
  - never scanned by the time the class ends → **absent** (applied automatically)
- The instructor's roster updates live while the session is open (auto-refresh) and shows how each mark was made — `scanned <time>`, `auto absent`, or `manual` — plus the recorded `entered <time>` for students who scanned before the session opened.
- Sessions **close themselves** at the scheduled end of the class, so the absent sweep happens even if the instructor forgets to press **End attendance**. Closing is triggered both explicitly and lazily on the next roster/scanner read (no cron required).
- A re-scan never overwrites a recorded status; the earliest entry time is kept.
- Instructors can still override any student's status manually and save grades from the same screen.

## Important production work still required

These office modules provide limited in-app workflows, not complete institutional systems. Student Affairs evidence-file and witness/interview management, elections/student representation, emergency-aid and ID-deactivation workflows, and controlled case exports are not included. Clinic workflows do not implement pharmacy stock/dispensing, lab result management, drug-interaction checks, external referrals, emergency dispatch, full consent-sharing policy, or clinic staff role separation. Clinic encounter data uses application-level AES-256-GCM encryption and requires a separately managed `CLINIC_ENCRYPTION_KEY`; losing or changing the key makes those records unreadable. Cafeteria meal plans and stock are local records: plan charges are not posted to Finance, eligibility is not automatically synchronized with Housing/Registrar, sponsorship references require Finance review in the portal, and procurement, offline service, recall/traceability, health-certificate checks, and cashier/manager/storekeeper separation are not implemented. Laboratory workflows do not connect procurement, course eligibility, physical access control, hazardous-chemical inventories, disposal committees, offline scanners, or separate lab/property/safety job roles. Payment is simulated; Finance invoices and registration holds are local portal records, not external payment-provider or campus-access enforcement. Before deployment, complete institutional security/privacy review, MFA enrollment, role separation, retention and export controls, production-grade migrations/backups, and database-backed integration tests. Use approved clinical and emergency-services systems for health or immediate-danger response.
=======
# SIMS
>>>>>>> 2cadc5fb1b4399a2e309ad6b98d6683f3ae6b094

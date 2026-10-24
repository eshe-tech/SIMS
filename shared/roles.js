export const roleDefinitions = {
  student: {
    label: 'Student',
    email: 'student@campus.test',
    modules: ['student-requests', 'medical-leave']
  },
  instructor: {
    label: 'Faculty / Instructor',
    email: 'instructor@campus.test',
    modules: ['teaching-services']
  },
  department_head: {
    label: 'Department Head',
    email: 'head@campus.test',
    modules: ['department-planning']
  },
  dean: {
    label: 'School / College Head (Dean)',
    email: 'dean@campus.test',
    modules: ['school-approvals']
  },
  registrar: {
    label: 'Registrar',
    email: 'registrar@campus.test',
    modules: ['registrar-services', 'audit-review', 'student-requests']
  },
  admissions_officer: {
    label: 'Admissions Officer',
    email: 'admissions@campus.test',
    modules: ['admissions']
  },
  academic_advisor: {
    label: 'Academic Advisor / Counselor',
    email: 'advisor@campus.test',
    modules: ['advising', 'student-requests']
  },
  finance: {
    label: 'Finance Office / Bursar',
    email: 'finance@campus.test',
    modules: ['finance-operations']
  },
  examination_office: {
    label: 'Examination Office',
    email: 'exams@campus.test',
    modules: ['examinations']
  },
  library: {
    label: 'Library',
    email: 'library@campus.test',
    modules: ['library-services']
  },
  dormitory: {
    label: 'Dormitory / Housing Office',
    email: 'housing@campus.test',
    modules: ['housing']
  },
  student_affairs: {
    label: 'Student Affairs / Discipline Office',
    email: 'affairs@campus.test',
    modules: ['student-affairs']
  },
  campus_security: {
    label: 'Campus Security',
    email: 'security@campus.test',
    modules: ['campus-security']
  },
  health_clinic: {
    label: 'Health Clinic',
    email: 'clinic@campus.test',
    modules: ['medical-leave', 'clinic-operations']
  },
  cafeteria_services: {
    label: 'Cafeteria / Services',
    email: 'cafeteria@campus.test',
    modules: ['cafeteria']
  },
  laboratory_property: {
    label: 'Laboratory / Property Office',
    email: 'laboratory@campus.test',
    modules: ['laboratory-property']
  },
  it_administrator: {
    label: 'IT Administrator',
    email: 'it@campus.test',
    modules: ['it-services', 'audit-review', 'user-management']
  },
  hr_office: {
    label: 'HR Office',
    email: 'hr@campus.test',
    modules: ['human-resources', 'user-management']
  },
  research_postgraduate: {
    label: 'Research / Postgraduate Office',
    email: 'research@campus.test',
    modules: ['research']
  },
  career_alumni: {
    label: 'Career Services / Alumni Office',
    email: 'careers@campus.test',
    modules: ['career-alumni']
  },
  quality_assurance: {
    label: 'Quality Assurance Office',
    email: 'quality@campus.test',
    modules: ['quality-assurance']
  },
  university_executive: {
    label: 'University President / VP Academic',
    email: 'executive@campus.test',
    modules: ['executive-governance', 'audit-review']
  },
  parent_guardian: {
    label: 'Parent / Guardian',
    email: 'guardian@campus.test',
    modules: ['guardian-summary']
  }
};

const staffLeaders = ['dean', 'university_executive'];

function office(key, label, description, categories, managerRoles, options = {}) {
  return {
    key,
    label,
    description,
    categories: categories.map(([categoryKey, categoryLabel]) => ({
      key: categoryKey,
      label: categoryLabel
    })),
    managerRoles,
    readerRoles: [...new Set([
      ...managerRoles,
      ...(options.readerRoles || []),
      ...(options.restricted ? [] : staffLeaders)
    ])],
    creatorRoles: options.creatorRoles || managerRoles,
    ...(options.studentScoped ? { studentScoped: true } : {}),
    ...(options.restricted ? { restricted: true } : {}),
    ...(options.noDetails ? { noDetails: true } : {})
  };
}

export const moduleDefinitions = {
  'student-requests': office(
    'student-requests',
    'Student requests',
    'Submit and track documents, grade appeals, course changes, housing, clubs, internship, thesis, and graduation requests.',
    [
      ['transcript', 'Transcript request'], ['enrollment-letter', 'Enrollment letter'],
      ['certificate', 'Certificate / verification letter'], ['grade-appeal', 'Grade appeal'],
      ['overload', 'Course overload'], ['withdrawal', 'Course withdrawal'],
      ['substitution', 'Course substitution'], ['housing', 'Dorm application'],
      ['roommate', 'Roommate request'], ['club-event', 'Clubs / events'],
      ['volunteer-hours', 'Volunteer hours'], ['internship', 'Internship tracking'],
      ['thesis', 'Thesis / project tracking'], ['graduation', 'Graduation application'],
      ['clearance-apply', 'Apply for clearance']
    ],
    ['registrar', 'academic_advisor'],
    { creatorRoles: ['student'], readerRoles: ['student', 'academic_advisor'], studentScoped: true, restricted: true }
  ),
  'medical-leave': office(
    'medical-leave',
    'Medical leave workflow',
    'Track medical-leave certificate processing using status only. Do not enter diagnoses or clinical notes.',
    [['leave-certificate', 'Medical leave certificate']],
    ['health_clinic'],
    { creatorRoles: ['student'], readerRoles: ['student'], studentScoped: true, restricted: true, noDetails: true }
  ),
  'teaching-services': office(
    'teaching-services',
    'Teaching services',
    'Track syllabi, materials, messaging, office hours, at-risk alerts, thesis advising, workload, leave, and exam duties.',
    [
      ['syllabus', 'Course outline / syllabus'], ['course-material', 'Course materials'],
      ['messaging', 'Class messaging'], ['office-hours', 'Office-hours booking'],
      ['at-risk', 'Student-at-risk alert'], ['thesis-advising', 'Thesis / project advising'],
      ['workload', 'Teaching workload'], ['leave', 'Leave request'],
      ['substitute', 'Substitute request'], ['grade-reminder', 'Grade deadline reminder'],
      ['research-profile', 'Research / publication profile'], ['question-bank', 'Exam question bank'],
      ['invigilation', 'Invigilation duty schedule'], ['assessments', 'Assessments / grade entry note']
    ],
    ['instructor'],
    { restricted: true }
  ),
  'department-planning': office(
    'department-planning',
    'Department planning',
    'Coordinate offerings, instructor workload, grade moderation, curriculum, approvals, budgets, and projects.',
    [
      ['course-offering', 'Course offering plan'], ['workload', 'Workload balance'],
      ['grade-moderation', 'Grade moderation'], ['curriculum', 'Curriculum proposal'],
      ['student-approval', 'Student academic approval'], ['budget', 'Budget / resources'],
      ['staff-review', 'Staff review'], ['recruitment', 'Recruitment request'],
      ['thesis-assignment', 'Thesis assignment']
    ],
    ['department_head'],
    { restricted: true }
  ),
  'school-approvals': office(
    'school-approvals',
    'School approvals',
    'Review program and curriculum changes, academic decisions, graduation candidates, staffing, grants, and appeals.',
    [
      ['program', 'New program approval'], ['curriculum', 'Curriculum approval'],
      ['timetable', 'Cross-department timetable'], ['grade-change', 'Final grade-change approval'],
      ['dismissal', 'Academic dismissal'], ['readmission', 'Readmission'],
      ['graduation', 'Graduation candidate list'], ['school-kpi', 'School KPIs (pass / retention / ratio)'],
      ['accreditation', 'Accreditation evidence'],
      ['staffing', 'Recruitment / promotion / sabbatical'], ['grant', 'Research grant / partnership'],
      ['disciplinary-appeal', 'Disciplinary appeal']
    ],
    ['dean'],
    { restricted: true }
  ),
  'registrar-services': office(
    'registrar-services',
    'Registrar services',
    'Track admissions records, enrollment, transcripts, calendar, promotion, graduation, and official documents.',
    [
      ['admissions-record', 'Admissions record'], ['enrollment', 'Enrollment processing'],
      ['transcript-issue', 'Official transcript issuance'], ['academic-calendar', 'Academic calendar'],
      ['promotion', 'Academic promotion'], ['registration-window', 'Registration window'],
      ['document-qr', 'Document QR verification'], ['credit-transfer', 'Credit transfer / equivalency'],
      ['duplicate-review', 'Duplicate student review / merge'],
      ['withdrawal-readmission', 'Withdrawal / deferment / readmission'],
      ['graduation-checklist', 'Graduation checklist'],
      ['diploma', 'Diploma printing log'], ['grade-audit', 'Grade-change audit'],
      ['alumni-handover', 'Alumni record handover']
    ],
    ['registrar']
  ),
  'campus-holds': office(
    'campus-holds',
    'Registration & document holds',
    'Place and clear financial, library, disciplinary, and academic holds that block registration or documents.',
    [
      ['financial', 'Financial hold'], ['library', 'Library hold'],
      ['disciplinary', 'Disciplinary hold'], ['academic', 'Academic hold'],
      ['housing', 'Housing hold']
    ],
    ['registrar', 'finance', 'library', 'student_affairs'],
    { restricted: true, studentScoped: true }
  ),
  'audit-review': office(
    'audit-review',
    'Audit & compliance log',
    'Review sensitive system actions for grade changes, payments, clearance, holds, and account changes.',
    [
      ['grade-change', 'Grade change audit'], ['payment', 'Payment audit'],
      ['clearance', 'Clearance audit'], ['hold', 'Hold audit'],
      ['account', 'Account / access audit'], ['policy', 'Policy compliance review']
    ],
    ['registrar', 'it_administrator', 'university_executive'],
    { restricted: true }
  ),
  admissions: office(
    'admissions',
    'Admissions operations',
    'Track applications, verified documents, entrance exams, merit lists, offers, scholarships, quotas, and orientation.',
    [
      ['application', 'Application review'], ['documents', 'Document verification'],
      ['entrance-exam', 'Entrance exam scoring'], ['merit', 'Merit ranking / cutoff'],
      ['offer', 'Offer letter / deadline'], ['waitlist', 'Waitlist'],
      ['scholarship-quota', 'Scholarship / quota allocation'],
      ['orientation', 'Orientation / check-in']
    ],
    ['admissions_officer'],
    { restricted: true }
  ),
  advising: office(
    'advising',
    'Advising & counseling',
    'Coordinate advisee meetings, course plans, academic probation referrals, and confidential welfare follow-up.',
    [
      ['meeting', 'Advisee meeting'], ['course-plan', 'Semester course plan'],
      ['probation', 'Academic probation referral'], ['welfare-referral', 'Welfare referral']
    ],
    ['academic_advisor'],
    { restricted: true, studentScoped: true }
  ),
  'finance-operations': office(
    'finance-operations',
    'Finance operations',
    'Track fee structures, scholarships, waivers, installments, loans, refunds, penalties, reconciliation, and cashier close.',
    [
      ['scholarship', 'Scholarship / waiver'], ['installment', 'Installment plan'],
      ['loan', 'Cost-sharing / loan'], ['refund', 'Refund request'],
      ['penalty', 'Penalty review'], ['reconciliation', 'Bank reconciliation'],
      ['clearance', 'Financial clearance'], ['cashier-close', 'Cashier closing report']
    ],
    ['finance'],
    { restricted: true }
  ),
  examinations: office(
    'examinations',
    'Examination operations',
    'Plan exams, rooms, seating, invigilation, eligibility, result processing, resits, and malpractice case workflow.',
    [
      ['exam-timetable', 'Exam timetable'], ['rooms-seating', 'Rooms / seating plan'],
      ['invigilation', 'Invigilator assignment'], ['eligibility', 'Exam eligibility'],
      ['result-publication', 'Result processing / publication'],
      ['resit', 'Make-up / re-sit exam'], ['malpractice', 'Malpractice case']
    ],
    ['examination_office'],
    { restricted: true, studentScoped: true }
  ),
  'library-services': office(
    'library-services',
    'Library services',
    'Coordinate catalog, circulation, fines, reservations, digital access, thesis repository, and library clearance.',
    [
      ['catalog', 'Catalog update'], ['circulation', 'Borrow / return'],
      ['fine', 'Fine / overdue alert'], ['reservation', 'Reservation'],
      ['digital-access', 'Digital resource access'],
      ['thesis-repository', 'Thesis repository'], ['clearance', 'Library clearance']
    ],
    ['library'],
    { restricted: true, studentScoped: true }
  ),
  housing: office(
    'housing',
    'Housing operations',
    'Track room and bed allocation, roommate requests, room swaps, check-in/out, maintenance, visitor logs, and housing fees.',
    [
      ['room-allocation', 'Room / bed allocation'], ['roommate', 'Roommate request'],
      ['swap', 'Room swap'], ['check-in-out', 'Check-in / check-out'],
      ['inventory', 'Damage / inventory record'], ['maintenance', 'Maintenance request'],
      ['visitor-curfew', 'Visitor / curfew record'], ['dorm-fee', 'Dorm fee']
    ],
    ['dormitory'],
    { studentScoped: true, restricted: true }
  ),
  'student-affairs': office(
    'student-affairs',
    'Student affairs',
    'Process club and event approvals, discipline hearings and appeals, counseling referrals, complaints, and support.',
    [
      ['club-event', 'Club / event approval'], ['discipline', 'Disciplinary case'],
      ['hearing', 'Hearing / decision / appeal'], ['counseling-referral', 'Counseling referral'],
      ['special-needs', 'Special-needs support'], ['complaint', 'Student complaint'],
      ['lost-found', 'Lost and found']
    ],
    ['student_affairs'],
    { restricted: true, studentScoped: true }
  ),
  'campus-security': office(
    'campus-security',
    'Campus security',
    'Track campus entry scans, visitor and vehicle passes, incident reports, and exam-hall access checks.',
    [
      ['entry-log', 'Entry / exit log'], ['visitor', 'Visitor registration'],
      ['vehicle-pass', 'Vehicle pass'], ['incident', 'Incident report'],
      ['exam-access', 'Exam hall access']
    ],
    ['campus_security'],
    { restricted: true }
  ),
  'clinic-operations': office(
    'clinic-operations',
    'Clinic operations',
    'Track appointment queue and prescription workflow status only. Do not store diagnoses or medical details here.',
    [
      ['appointment', 'Appointment queue'], ['prescription', 'Prescription workflow'],
      ['medical-leave', 'Medical leave certificate status'], ['vaccination', 'Vaccination workflow']
    ],
    ['health_clinic'],
    { restricted: true, noDetails: true }
  ),
  cafeteria: office(
    'cafeteria',
    'Cafeteria services',
    'Track meal plans, meal-card service, sponsored-student eligibility, and daily meal-count planning.',
    [
      ['meal-plan', 'Meal subscription / meal card'],
      ['sponsored-meals', 'Sponsored meal eligibility'], ['meal-count', 'Daily meal count']
    ],
    ['cafeteria_services'],
    { restricted: true }
  ),
  'laboratory-property': office(
    'laboratory-property',
    'Laboratory & property',
    'Track lab bookings, equipment checkout, asset inventory, maintenance, damage, and safety training.',
    [
      ['lab-booking', 'Lab booking'], ['equipment-checkout', 'Equipment checkout'],
      ['asset-inventory', 'Asset inventory'], ['maintenance', 'Maintenance / damage'],
      ['safety-training', 'Lab safety training'], ['lab-clearance', 'Lab clearance']
    ],
    ['laboratory_property']
  ),
  'it-services': office(
    'it-services',
    'IT services',
    'Track account and role requests, password resets, access, backups, logs, system health, and integrations.',
    [
      ['account', 'Account / role request'], ['password-reset', 'Password reset'],
      ['wifi-access', 'Wi-Fi / portal access'], ['backup', 'Backup'],
      ['system-health', 'System health / incident'], ['email-lms', 'Email / learning-platform integration']
    ],
    ['it_administrator'],
    { restricted: true }
  ),
  'human-resources': office(
    'human-resources',
    'Human resources',
    'Coordinate staff records, contract status, leave, attendance, recruitment, promotion, training, and evaluation.',
    [
      ['staff-record', 'Staff record'], ['contract', 'Contract'],
      ['leave', 'Leave request'], ['attendance', 'Staff attendance'],
      ['recruitment', 'Recruitment'], ['promotion', 'Promotion'],
      ['training', 'Training record'], ['performance', 'Performance evaluation']
    ],
    ['hr_office'],
    { restricted: true }
  ),
  'user-management': office(
    'user-management',
    'User management',
    'Create, update, disable, and reset accounts and roles across the campus.',
    [
      ['account-create', 'Create account'], ['account-update', 'Update account'],
      ['role-assign', 'Assign role'], ['password-reset', 'Reset password']
    ],
    ['it_administrator', 'hr_office'],
    { restricted: true }
  ),
  research: office(
    'research',
    'Research & postgraduate',
    'Track thesis proposals, supervisors, defenses, plagiarism-check status, funding, and publications.',
    [
      ['proposal', 'Thesis proposal'], ['supervisor', 'Supervisor assignment'],
      ['defense', 'Defense scheduling'], ['plagiarism', 'Plagiarism-check record'],
      ['funding', 'Research funding'], ['publication', 'Publication']
    ],
    ['research_postgraduate'],
    { restricted: true, studentScoped: true }
  ),
  'career-alumni': office(
    'career-alumni',
    'Career & alumni services',
    'Coordinate internships, employers, job postings, CV support, graduate tracer surveys, and alumni events.',
    [
      ['internship', 'Internship placement'], ['employer', 'Employer record'],
      ['job-posting', 'Job posting'], ['cv', 'Student CV profile'],
      ['tracer-survey', 'Graduate tracer survey'], ['alumni-event', 'Alumni directory / event']
    ],
    ['career_alumni'],
    { studentScoped: true, restricted: true }
  ),
  'quality-assurance': office(
    'quality-assurance',
    'Quality assurance',
    'Track evaluations, accreditation evidence, internal audits, and compliance reports.',
    [
      ['course-evaluation', 'Course / instructor evaluation'],
      ['accreditation', 'Accreditation evidence'], ['internal-audit', 'Internal audit'],
      ['compliance', 'Compliance report']
    ],
    ['quality_assurance'],
    { restricted: true }
  ),
  'executive-governance': office(
    'executive-governance',
    'Executive governance',
    'Track university KPIs, policy and senate decisions, committee minutes, and institution-wide approvals.',
    [
      ['university-kpi', 'University KPI review'], ['policy', 'Policy approval'],
      ['senate-decision', 'Senate decision'], ['committee-minutes', 'Committee minutes'],
      ['university-approval', 'University-wide approval']
    ],
    ['university_executive'],
    { restricted: true }
  ),
  'guardian-summary': {
    key: 'guardian-summary',
    label: 'Linked student summary',
    description: 'View attendance, grades, fees, and disciplinary notices for the linked student. Consent and medical details stay restricted.',
    categories: [
      { key: 'consent-event', label: 'Event consent notice' },
      { key: 'consent-medical', label: 'Medical treatment consent (status only)' },
      { key: 'discipline-notice', label: 'Disciplinary notice (summary)' }
    ],
    readerRoles: ['parent_guardian'],
    creatorRoles: [],
    managerRoles: [],
    restricted: true
  }
};

export function getRoleModules(role) {
  const definition = roleDefinitions[role];
  if (!definition) return [];
  return definition.modules.map((key) => moduleDefinitions[key]).filter(Boolean);
}

export function canReadModule(role, module) {
  if (module.restricted) return module.readerRoles.includes(role);
  return module.readerRoles.includes(role);
}

export function canCreateModule(role, module) {
  return module.creatorRoles.includes(role);
}

export function canManageModule(role, module) {
  return module.managerRoles.includes(role);
}

/* ── Student request routing ──────────────────────────────────────
   Every student request is submitted once through the "Student requests"
   queue. This map forwards each request type to the office that actually owns
   the work, so those offices see the items routed to them (Dormitory, Student
   Affairs, Career & Alumni, Research & Postgraduate, Dean). Types that are
   handled centrally by the Registrar / Academic Advisor stay in the
   "Student requests" queue (the default). */
export const requestRouting = {
  'grade-appeal': 'school-approvals',
  housing: 'housing',
  roommate: 'housing',
  'club-event': 'student-affairs',
  internship: 'career-alumni',
  thesis: 'research'
};

// Request types whose owning office is the given module.
export function requestCategoriesForModule(moduleKey) {
  return Object.keys(requestRouting).filter((category) => requestRouting[category] === moduleKey);
}

// The office a request type is routed to (defaults to the central queue).
export function requestOwner(category) {
  return requestRouting[category] || 'student-requests';
}

// Every student-request category label, keyed by category, so routed items can
// still show a readable label inside another office's queue.
export const requestCategoryLabels = Object.fromEntries(
  moduleDefinitions['student-requests'].categories.map((category) => [category.key, category.label])
);

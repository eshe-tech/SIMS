import { useCallback, useEffect, useRef, useState } from 'react';
import { api, jsonBody } from './api.js';
import { getRoleModules, roleDefinitions } from '../shared/roles.js';
import { isOnboardingLocked } from '../shared/onboarding.js';
import UserManagementPage from './UserManagement.jsx';

const roleNames = Object.fromEntries(
  Object.entries(roleDefinitions).map(([role, def]) => [role, def.label])
);

/* ── Navigation config ─────────────────────────────────────────── */
const baseNavigation = {
  student: [
    ['Overview', 'home'], ['My profile', 'profile'], ['Digital student ID', 'student-id'],
    ['Course registration', 'courses'], ['Timetable', 'timetable'], ['Degree audit', 'degree-audit'],
    ['Grades & GPA', 'grades'], ['Transcript', 'transcript'], ['Letters & certificates', 'documents'], ['Course evaluations', 'evaluations'], ['Fees & payments', 'fees'],
    ['Attendance', 'attendance'], ['Class entry scanner', 'attendance-kiosk'],
    ['Holds', 'holds'], ['Clearance tracker', 'clearance'], ['Apply for admission', 'admissions']
  ],
  instructor: [
    ['Overview', 'home'], ['My classes', 'classes'], ['My timetable', 'timetable'],
    ['Class entry scanner', 'attendance-kiosk'], ['At-risk students', 'at-risk'],
    ['Teaching services', 'teaching-services'], ['My profile', 'profile']
  ],
  registrar: [
    ['Overview', 'home'], ['Student directory', 'students'], ['Transcripts', 'transcript'], ['Letters & certificates', 'documents'], ['Course offerings', 'courses'],
    ['Academic calendar', 'academic-calendar'], ['Clearance', 'clearance'], ['Fee records', 'fees'], ['Holds', 'holds'],
    ['Registrar services', 'registrar-services'], ['Audit log', 'audit-logs'], ['My profile', 'profile']
  ],
  department_head: [
    ['Overview', 'home'], ['Student directory', 'students'],
    ['Course offerings', 'courses'], ['Clearance', 'clearance'],
    ['Department planning', 'department-planning'], ['My profile', 'profile']
  ],
  dean: [
    ['Overview', 'home'], ['School approvals', 'school-approvals'], ['My profile', 'profile']
  ],
  admissions_officer: [
    ['Overview', 'home'], ['Admissions', 'admissions'], ['My profile', 'profile']
  ],
  academic_advisor: [
    ['Overview', 'home'], ['Advising & counseling', 'advising'],
    ['Student requests', 'student-requests'], ['My profile', 'profile']
  ],
  finance: [
    ['Overview', 'home'], ['Fee records', 'fees'], ['Clearance', 'clearance'],
    ['Holds', 'holds'], ['Finance operations', 'finance-operations'], ['My profile', 'profile']
  ],
  examination_office: [
    ['Overview', 'home'], ['Examinations', 'examinations'], ['My profile', 'profile']
  ],
  library: [
    ['Overview', 'home'], ['Clearance', 'clearance'], ['Holds', 'holds'],
    ['Library services', 'library-services'], ['My profile', 'profile']
  ],
  dormitory: [
    ['Overview', 'home'], ['Clearance', 'clearance'],
    ['Housing Office', 'housing'], ['My profile', 'profile']
  ],
  laboratory_property: [
    ['Overview', 'home'], ['Clearance', 'clearance'],
    ['Laboratory & property', 'laboratory-property'], ['My profile', 'profile']
  ],
  student_affairs: [
    ['Overview', 'home'], ['Holds', 'holds'],
    ['Student affairs', 'student-affairs'], ['My profile', 'profile']
  ],
  campus_security: [
    ['Overview', 'home'], ['Campus security', 'campus-security'], ['My profile', 'profile']
  ],
  health_clinic: [
    ['Overview', 'home'], ['Medical leave', 'medical-leave'],
    ['Clinic operations', 'clinic-operations'], ['My profile', 'profile']
  ],
  cafeteria_services: [
    ['Overview', 'home'], ['Cafeteria services', 'cafeteria'], ['My profile', 'profile']
  ],
  it_administrator: [
    ['Overview', 'home'], ['IT services', 'it-services'],
    ['User management', 'user-management'], ['Audit log', 'audit-logs'], ['My profile', 'profile']
  ],
  hr_office: [
    ['Overview', 'home'], ['Human resources', 'human-resources'],
    ['User management', 'user-management'], ['My profile', 'profile']
  ],
  research_postgraduate: [
    ['Overview', 'home'], ['Research & postgraduate', 'research'], ['My profile', 'profile']
  ],
  career_alumni: [
    ['Overview', 'home'], ['Career & alumni', 'career-alumni'], ['My profile', 'profile']
  ],
  quality_assurance: [
    ['Overview', 'home'], ['Quality assurance', 'quality-assurance'], ['My profile', 'profile']
  ],
  university_executive: [
    ['Overview', 'home'], ['Executive governance', 'executive-governance'],
    ['Audit log', 'audit-logs'], ['My profile', 'profile']
  ],
  parent_guardian: [['Overview', 'home'], ['Student summary', 'guardian-summary'], ['My profile', 'profile']]
};

function getNavigation(role, user) {
  if (isOnboardingLocked(role, user?.onboarding_status)) {
    return [['Admissions', 'admissions'], ['My profile', 'profile']];
  }
  const existing = baseNavigation[role] || [['Overview', 'home'], ['My profile', 'profile']];
  const moduleLinks = getRoleModules(role).map((m) => [m.label, m.key]);
  const links = [...existing, ...moduleLinks.filter(([, k]) => !existing.some(([, ek]) => ek === k))];
  if (!links.some(([, k]) => k === 'student-id')) {
    const profileIdx = links.findIndex(([, k]) => k === 'profile');
    if (profileIdx >= 0) links.splice(profileIdx, 0, ['Digital ID', 'student-id']);
    else links.push(['Digital ID', 'student-id']);
  }
  return links;
}

const titles = {
  home: 'Overview', profile: 'My profile', 'student-id': 'Digital student ID',
  'academic-calendar': 'Academic calendar',
  courses: 'Course registration', timetable: 'Weekly schedule', 'degree-audit': 'Degree audit',
  grades: 'Grades & GPA', transcript: 'Transcript', documents: 'Letters & certificates', evaluations: 'Course evaluations', fees: 'Fees & payments',
  attendance: 'Attendance', holds: 'Registration holds', clearance: 'Clearance tracker',
  'attendance-kiosk': 'Class entry scanner',
  classes: 'My classes', students: 'Student directory', 'at-risk': 'At-risk students',
  'audit-logs': 'Audit log', 'guardian-summary': 'Linked student summary',
  // Workspace modules
  'student-requests': 'Student requests', 'medical-leave': 'Medical leave',
  'teaching-services': 'Teaching services', 'department-planning': 'Department planning',
  'school-approvals': 'School approvals', 'registrar-services': 'Registrar services',
  'campus-holds': 'Registration holds', 'audit-review': 'Audit & compliance',
  admissions: 'Admissions operations', advising: 'Advising & counseling',
  'finance-operations': 'Finance operations', examinations: 'Examination operations',
  'library-services': 'Library services',
  'student-affairs': 'Student affairs', 'campus-security': 'Campus security',
  'clinic-operations': 'Clinic operations', cafeteria: 'Cafeteria services',
  'laboratory-property': 'Laboratory & property', 'it-services': 'IT services',
  'human-resources': 'Human resources', 'user-management': 'User management', research: 'Research & postgraduate',
  'career-alumni': 'Career & alumni services', 'quality-assurance': 'Quality assurance',
  'executive-governance': 'Executive governance', housing: 'Housing Office'
};

/* ── SVG icon library ──────────────────────────────────────────── */
const iconPaths = {
  home: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7H10v7H4a1 1 0 0 1-1-1z" />,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  courses: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
  timetable: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  grades: <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  fees: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h3" /></>,
  attendance: <><path d="m5 12 4 4L19 6" /><circle cx="12" cy="12" r="9" /></>,
  'attendance-kiosk': <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h8M8 11h3M8 15h3M15 11v6" /><path d="m13 15 2 2 2-2" /></>,
  clearance: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
  students: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  classes: <><path d="M2 3h20v14H2zM8 21h8M12 17v4" /><path d="m7 8 2 2 4-4" /></>,
  'student-id': <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="12" r="2.5" /><path d="M14 10h5M14 14h3" /></>,
  'degree-audit': <><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="m9 14 2 2 4-4" /></>,
  transcript: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M9 13h6M9 17h6" /></>,
  documents: <><path d="M15 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6z" /><path d="M15 2v4h4" /><circle cx="14" cy="14" r="2.5" /><path d="m12.2 15.8-1.7 3.7 2.4-1 1 2.3 1.7-3.7" /></>,
  evaluations: <><path d="M12 3v18M3 12h18" /><circle cx="12" cy="12" r="9" /></>,
  holds: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  'at-risk': <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>,
  'audit-logs': <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  wallet: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h3" /></>,
  shield: <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  library: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></>,
  calendar: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  'guardian-summary': <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /></>,
  // Workspace module icons (fallback to contextual icons)
  'student-requests': <><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="M9 12h6M9 16h4" /></>,
  'medical-leave': <><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></>,
  'teaching-services': <><path d="M2 3h20v14H2zM8 21h8M12 17v4" /></>,
  'department-planning': <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></>,
  'school-approvals': <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
  'registrar-services': <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M12 18v-6M9 15h6" /></>,
  'campus-holds': <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  'audit-review': <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>,
  admissions: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 8l2 2-6 6" /></>,
  advising: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  'finance-operations': <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h3M15 15h3" /></>,
  examinations: <><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><circle cx="12" cy="13" r="2" /></>,
  'library-services': <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /><path d="m9 12 2 2 4-4" /></>,
  housing: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-5H10v5H4a1 1 0 0 1-1-1z" /></>,
  'student-affairs': <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></>,
  'campus-security': <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><circle cx="12" cy="11" r="1" /><path d="M12 12v3" /></>,
  'clinic-operations': <><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></>,
  cafeteria: <><path d="M18 8h1a4 4 0 0 1 0 8h-1" /><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" /><line x1="6" y1="1" x2="6" y2="4" /><line x1="10" y1="1" x2="10" y2="4" /><line x1="14" y1="1" x2="14" y2="4" /></>,
  'laboratory-property': <><path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v11l-5 5h13l-5-5V3" /></>,
  'it-services': <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></>,
  'human-resources': <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  'user-management': <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><line x1="19" x2="19" y1="8" y2="14" /><line x1="22" x2="16" y1="11" y2="11" /></>,
  research: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35M11 8v6M8 11h6" /></>,
  'career-alumni': <><path d="M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></>,
  'quality-assurance': <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
  'executive-governance': <><circle cx="12" cy="12" r="10" /><path d="M12 8v4l3 3" /></>
};

function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {iconPaths[name] || iconPaths.home}
    </svg>
  );
}

function initials(name = '') {
  return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

/* One avatar used everywhere a person's identity is shown: the profile picture
   when there is one, otherwise the person's initials. */
function Avatar({ photo, name, className = 'avatar-sm', alt }) {
  if (photo) {
    return (
      <span className={`${className} has-photo`}>
        <img src={photo} alt={alt || name || 'Profile picture'} />
      </span>
    );
  }
  return <span className={className}>{initials(name || '')}</span>;
}

/* ── Academic level helpers ────────────────────────────────────── */
const YEAR_LEVELS = ['1', '2', '3', '4', 'Remedial'];
const PROGRAMS = [
  'Freshman',
  'BSc Information Systems',
  'BSc Computer Science',
  'BBA Management',
  'BA Economics',
  'BSc Applied Mathematics',
  'Remedial'
];
// Staff admission form options (used instead of Program and Year level).
const QUALIFICATIONS = [
  'Certificate',
  'Diploma',
  "Bachelor's Degree",
  "Master's Degree",
  'Doctorate (PhD)',
  'Post-Doctorate'
];
const EXPERIENCE_LEVELS = [
  'Less than 1 year',
  '1–3 years',
  '3–5 years',
  '5–10 years',
  'More than 10 years'
];

function yearLevelLabel(value) {
  if (value === undefined || value === null || value === '') return '—';
  return String(value) === 'Remedial' ? 'Remedial' : `Year ${value}`;
}

function programForYear(yearLevel, currentProgram) {
  if (String(yearLevel) === '1') return 'Freshman';
  if (String(yearLevel) === 'Remedial') return 'Remedial';
  return currentProgram && currentProgram !== 'Freshman' && currentProgram !== 'Remedial'
    ? currentProgram
    : 'BSc Information Systems';
}

function isProgramLocked(yearLevel) {
  return String(yearLevel) === '1' || String(yearLevel) === 'Remedial';
}

/* Students use the Grade 12 form; all other onboarding roles use the staff form. */
function usesStaffAdmissionFields(role) {
  return role !== 'student' && role !== 'admissions_officer';
}

const STAFF_ADMISSION_LABELS = {
  program: 'Qualification',
  yearLevel: 'Experience',
  previousSchool: 'Graduated campus',
  score: 'CGPA',
  document: 'Degree document'
};

function admissionLabels(role) {
  if (!usesStaffAdmissionFields(role)) {
    return { program: 'Program', yearLevel: 'Year level', previousSchool: 'Previous school', score: 'Grade 12 score (%)', document: 'Grade 12 score document' };
  }
  return STAFF_ADMISSION_LABELS;
}

/* ── Data hook ─────────────────────────────────────────────────── */
function useLoad(path, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const reload = useCallback(async () => {
    if (!path) { setState({ data: null, loading: false, error: '' }); return; }
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      setState({ data: await api(path), loading: false, error: '' });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err.message }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

/* ── Utility components ────────────────────────────────────────── */
function Loading() {
  return <div className="loading"><span className="spinner" />Loading campus information…</div>;
}

function ErrorMessage({ message, retry }) {
  if (!message) return null;
  return <div className="alert error" role="alert">{message}{retry && <button className="text-button" onClick={retry}>Try again</button>}</div>;
}

/* ── Login ─────────────────────────────────────────────────────── */
function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const demoEmails = Object.values(roleDefinitions).map((def) => def.email);
  function onEmailChange(value) {
    setEmail(value);
    // Avoid carrying the demo password over to a personal email address.
    if (password === 'Campus123!' && !demoEmails.includes(value)) setPassword('');
  }
  function chooseDemo(value) {
    setEmail(value);
    setPassword(value ? 'Campus123!' : '');
  }

  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const res = await api('/auth/login', jsonBody({ email, password }));
      localStorage.setItem('campus_token', res.token);
      localStorage.setItem('campus_user', JSON.stringify(res.user));
      onLogin(res.user);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <main className="login-shell">
      <section className="login-brand">
        <div className="brand-lockup">
          <div className="brand-mark">MTU</div>
          <div className="brand-lockup-text">
            <strong>Mizan-Tepi University</strong>
            <small>Campus Portal</small>
          </div>
        </div>
        <div className="login-message">
          <span className="eyebrow light">CAMPUS SERVICES PORTAL</span>
          <h1>Your university,<br />all in one place.</h1>
          <p>One secure home for every academic service — from course registration to graduation clearance.</p>
          <div className="login-art" aria-hidden="true">
            <div className="art-sun" />
            <div className="art-building">
              <i /><i /><i /><i /><i /><i />
              <i /><i /><i /><i /><i /><i />
            </div>
          </div>
        </div>
        <div className="login-footnote">A connected campus. A clearer path to graduation.</div>
      </section>
      <section className="login-panel">
        <form className="login-form" onSubmit={submit} id="login-form">
          <span className="eyebrow">WELCOME BACK</span>
          <h2>Sign in to your portal</h2>
          <span className="muted">Use your university credentials to continue.</span>
          {error && <div className="alert error" role="alert">{error}</div>}
          <label htmlFor="login-email">Email address
            <input id="login-email" type="email" autoComplete="username" value={email}
              onChange={(e) => onEmailChange(e.target.value)} required />
          </label>
          <label htmlFor="login-password">Password
            <input id="login-password" type="password" autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <button className="button primary full" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'} {!busy && <Icon name="arrow" size={15} />}
          </button>
          <div className="demo-box">
            <strong>Demo accounts</strong>
            <p>Choose a sample role to explore the campus portal.</p>
            <select aria-label="Choose a demo account" value={email}
              onChange={(e) => chooseDemo(e.target.value)}>
              <option value="">Choose a demo account…</option>
              {Object.entries(roleDefinitions).map(([role, def]) =>
                <option key={role} value={def.email}>{def.label} · {def.email}</option>
              )}
            </select>
            <small>Default password: <code>Campus123!</code></small>
          </div>
        </form>
      </section>
    </main>
  );
}

/* ── Dashboard ─────────────────────────────────────────────────── */
function Dashboard({ user, onNavigate, currentTerm }) {
  const { data, loading, error, reload } = useLoad('/dashboard');
  const links = getNavigation(user.role, user);

  useEffect(() => {
    const onFocus = () => reload();
    const timer = window.setInterval(reload, 15000);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [reload]);
  const onboarding = isOnboardingLocked(user.role, user.onboarding_status);
  const quickLinks = onboarding
    ? [['Admissions', 'admissions', usesStaffAdmissionFields(user.role)
        ? 'Register your qualification and upload your degree document'
        : 'Register your information and upload your Grade 12 score document']]
    : user.role === 'student'
      ? [
        ['Digital student ID', 'student-id', 'QR code for campus entry, library, cafeteria, exams'],
        ['Course registration', 'courses', `Add or drop courses for ${currentTerm || 'the active semester'}`],
        ['Degree audit', 'degree-audit', 'Credits completed and remaining for graduation']
      ]
      : user.role === 'instructor'
        ? [
          ['My classes', 'classes', 'Take attendance and enter assessment grades'],
          ['At-risk students', 'at-risk', 'Low attendance or failing score alerts'],
          ['My timetable', 'timetable', 'Weekly teaching schedule']
        ]
        : user.role === 'parent_guardian'
          ? [
            ['Student summary', 'guardian-summary', 'Attendance, grades, fees, and clearance']
          ]
          : links.filter(([, k]) => k !== 'home' && k !== 'profile').slice(0, 3).map(([label, key]) => {
            const module = getRoleModules(user.role).find((m) => m.key === key);
            return [label, key, module?.description || 'Open your campus workspace.'];
          });

  return (
    <>
      <div className="welcome-row">
        <div className="welcome-user">
          <Avatar photo={user.photo} name={user.name} className="welcome-avatar" />
          <div>
            <span className="eyebrow">{currentTerm || 'NO ACTIVE SEMESTER'}</span>
            <h1>Good day, {user.name.split(' ')[0]}.</h1>
            <p className="muted">Here's what's happening across your campus today.</p>
          </div>
        </div>
        <div className="semester-pill">
          <span className="live-dot" /> Semester in progress
        </div>
      </div>
      {loading ? <Loading /> : <ErrorMessage message={error} retry={reload} />}
      {onboarding && (
        <div className="alert error" role="alert" style={{ marginBottom: 16 }}>
          <strong>Admissions registration required.</strong> Complete your application and upload your {admissionLabels(user.role).document.toLowerCase()} to unlock campus services and your digital ID.
        </div>
      )}
      {data && (
        <div className="stats-grid">
          {data.cards.map((card) => (
            <div className="stat-card" key={card.label}>
              <div className="stat-icon"><Icon name={card.icon} size={18} /></div>
              <span>{card.label}</span>
              <strong>{card.value}</strong>
            </div>
          ))}
          {user.role === 'student' && data.dormAllocation && (
            <div className="stat-card">
              <div className="stat-icon"><Icon name="home" size={18} /></div>
              <span>My Dormitory</span>
              <strong>Block {data.dormAllocation.block_name} • Room {data.dormAllocation.room_no} • Bed {data.dormAllocation.bed_no}</strong>
              <small>Allocated{data.dormAllocation.allocated_at ? ` on ${new Date(data.dormAllocation.allocated_at).toLocaleDateString()}` : ''}</small>
            </div>
          )}
        </div>
      )}
      {user.role === 'student' && data?.requests?.length > 0 && (
        <section className="section-block request-updates">
          <div className="section-heading">
            <div><h2>My requests &amp; office responses</h2><p className="muted">Status and latest updates from the offices handling your requests.</p></div>
            <button className="button small secondary" onClick={() => onNavigate('student-requests')}>View all requests</button>
          </div>
          <div className="request-update-list">
            {data.requests.map((request) => (
              <article className="request-update-card" key={`${request.module_key}-${request.id}`}>
                <div className="request-update-heading">
                  <div>
                    <strong>{request.title}</strong>
                    <span className="subcell">{request.category_label} · {request.module_label}</span>
                  </div>
                  <span className={`status workflow-status-${request.status}`}>{request.status.replace('_', ' ')}</span>
                </div>
                <p>{request.response || 'Your request is received. The office has not posted an update yet.'}</p>
                <small>
                  {request.response_by ? `Response from ${request.response_by} · ` : ''}
                  Updated {new Date(request.updated_at || request.created_at).toLocaleDateString()}
                </small>
              </article>
            ))}
          </div>
        </section>
      )}
      <div className="section-block">
        <div className="section-heading">
          <div><h2>Quick access</h2><p className="muted">Pick up where you left off.</p></div>
        </div>
        <div className="quick-grid">
          {quickLinks.map(([label, key, desc]) => (
            <button className="quick-card" key={key} onClick={() => onNavigate(key)}>
              <span className="quick-icon"><Icon name={key} /></span>
              <span className="quick-copy"><strong>{label}</strong><small>{desc}</small></span>
              <Icon name="arrow" size={15} />
            </button>
          ))}
        </div>
      </div>
      <div className="notice-strip">
        <div className="notice-icon">i</div>
        <div>
          <strong>Need help with campus services?</strong>
          <span>Contact the Registrar's Office for academic records and enrollment support.</span>
        </div>
        <a href="mailto:registrar@campus.test">Get in touch</a>
      </div>
    </>
  );
}

/* ── Profile ───────────────────────────────────────────────────── */
function ProfilePage({ user, notify, onPhotoChange }) {
  const { data, loading, error, reload } = useLoad('/profile');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  // Capturing or removing a picture saves it straight away, so the new photo
  // shows up everywhere the moment it is taken.
  async function savePhoto(next) {
    const raw = String(next || '');
    const [meta, base64] = raw.split(',');
    const photoType = base64
      ? ((meta.match(/^data:([^;]+)/) || [])[1] || 'image/jpeg')
      : '';
    setBusy(true);
    try {
      const res = await api('/profile/photo', jsonBody({ photoData: base64 || '', photoType }));
      onPhotoChange?.(res.photo || null);
      await reload();
      notifyRef.current(res.message || 'Profile picture updated.');
    } catch (err) {
      notifyRef.current(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function editYear(year) {
    setEditingYearId(year.id);
    setYearForm({
      name: year.name,
      startDate: year.start_date,
      endDate: year.end_date,
      isCurrent: Boolean(year.is_current)
    });
  }

  function cancelYearEdit() {
    setEditingYearId(null);
    setYearForm({ name: '', startDate: '', endDate: '', isCurrent: false });
  }

  function editTerm(term) {
    setEditingTermId(term.id);
    setTermForm({
      academicYearId: String(term.academic_year_id),
      name: term.name,
      termCode: term.term_code,
      startDate: term.start_date,
      endDate: term.end_date,
      registrationStart: term.registration_start || '',
      registrationEnd: term.registration_end || '',
      addDropEnd: term.add_drop_end || '',
      withdrawalEnd: term.withdrawal_end || '',
      gradeSubmissionEnd: term.grade_submission_end || '',
      isCurrent: Boolean(term.is_current)
    });
  }

  function cancelTermEdit() {
    setEditingTermId(null);
    setTermForm((form) => ({
      ...form, name: '', termCode: '', startDate: '', endDate: '',
      registrationStart: '', registrationEnd: '', addDropEnd: '',
      withdrawalEnd: '', gradeSubmissionEnd: '', isCurrent: false
    }));
  }

  async function savePassword(e) {
    e.preventDefault();
    setPwBusy(true);
    try {
      const res = await api('/profile/password', jsonBody(pwForm));
      notifyRef.current(res.message || 'Password updated.');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setSecurityOpen(false);
    } catch (err) {
      notifyRef.current(err.message, 'error');
    } finally {
      setPwBusy(false);
    }
  }

  if (loading) return <Loading />;
  return <>
    <div className="page-intro">
      <div><h2>My profile</h2><p className="muted">Your university account and identity information.</p></div>
    </div>
    <ErrorMessage message={error} retry={reload} />
    {data && (
      <div className="profile-card">
        <div className="profile-header">
          <Avatar photo={data.photo} name={data.name} className="profile-avatar" />
          <div className="profile-header-info">
            <span className="eyebrow">UNIVERSITY PROFILE</span>
            <h2>{data.name}</h2>
            <p className="muted">{data.email}</p>
            <div className="profile-header-actions">
              <span className="role-badge">{roleNames[data.role] || data.role}</span>
              <button className="button small secondary" onClick={() => setEditing((v) => !v)}>
                {editing ? 'Close picture editor' : 'Change picture'}
              </button>
              <button className="button small secondary" onClick={() => setSecurityOpen((v) => !v)}>
                {securityOpen ? 'Close security' : 'Change password'}
              </button>
            </div>
          </div>
        </div>
        <div className="profile-details">
          {(data.role === 'student'
            ? [
              ['Student number', data.student_number || '—'],
              ['Program of study', data.program || '—'],
              ['Year of study', yearLevelLabel(data.year_level)]
            ]
            : [
              ['Staff ID', data.employee_id || '—'],
              ['Qualification', data.qualification || '—'],
              ['Experience', data.experience || '—'],
              ['Graduated campus', data.graduated_campus || '—'],
              ['CGPA', data.cgpa === null || data.cgpa === undefined ? '—' : data.cgpa]
            ]
          ).concat([
            ['Account role', roleNames[data.role]],
            ['Email address', data.email],
            ['Member since', data.created_at ? new Date(data.created_at).toLocaleDateString() : '—']
          ]).map(([label, value]) => (
            <div className="profile-detail-item" key={label}>
              <small>{label}</small>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </div>
    )}
    {data && editing && (
      <div className="section-block">
        <div className="section-heading">
          <div>
            <h2>Profile picture</h2>
            <p className="muted">Take a photo with your camera or upload one instead. Your new picture is saved immediately and shows on your profile, your digital ID, and everywhere your identity appears.</p>
          </div>
        </div>
        <CameraCapture
          photo={data.photo}
          disabled={busy}
          onCapture={(url) => savePhoto(url)}
          onClear={() => savePhoto('')}
          onError={(msg) => notifyRef.current(msg, 'error')}
        />
      </div>
    )}
    {data && securityOpen && (
      <div className="section-block">
        <div className="section-heading">
          <div>
            <h2>Account security</h2>
            <p className="muted">
              {String(data.email).toLowerCase().endsWith('@campus.test')
                ? 'This is a shared demo account, so its password is fixed and cannot be changed.'
                : 'Change the password you use to sign in. Choose something at least 8 characters long.'}
            </p>
          </div>
        </div>
        {!String(data.email).toLowerCase().endsWith('@campus.test') && (
          <form className="workflow-form" onSubmit={savePassword}>
            <div className="workflow-fields">
              <label>Current password
                <input type="password" autoComplete="current-password" required value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
              </label>
              <label>New password
                <input type="password" autoComplete="new-password" minLength={8} required value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} />
              </label>
              <label>Confirm new password
                <input type="password" autoComplete="new-password" minLength={8} required value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })} />
              </label>
            </div>
            <div className="course-actions">
              <button className="button primary" type="submit" disabled={pwBusy}>
                {pwBusy ? 'Updating…' : 'Update password'}
              </button>
            </div>
          </form>
        )}
      </div>
    )}
  </>;
}

/* ── QR code generator (pseudo-QR, seed-based) ─────────────────── */
function QrMark({ value }) {
  const cells = Array.from({ length: 21 }, (_, row) =>
    Array.from({ length: 21 }, (_, col) => {
      let hash = 0;
      const seed = `${value}:${row}:${col}`;
      for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
      const finder = (row < 7 && col < 7) || (row < 7 && col > 13) || (row > 13 && col < 7);
      if (finder) {
        const lr = row < 7 ? row : row - 14, lc = col < 7 ? col : col - 14;
        const edge = lr === 0 || lr === 6 || lc === 0 || lc === 6;
        const center = lr > 1 && lr < 5 && lc > 1 && lc < 5;
        return edge || center;
      }
      return hash % 3 === 0;
    })
  );
  return (
    <svg className="qr-mark" viewBox="0 0 21 21" aria-hidden="true">
      {cells.flatMap((row, y) => row.map((on, x) => on ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null))}
    </svg>
  );
}

/* ── Digital campus ID — ATM card with QR (all roles) ─────── */
function StudentIdPage({ user, notify }) {
  const { data, loading, error, reload } = useLoad('/student-id');
  const canManageLost = user && ['registrar', 'it_administrator', 'university_executive'].includes(user.role);
  const reports = useLoad(canManageLost ? '/student-id/lost-reports' : null);
  const [busy, setBusy] = useState(null);

  async function handlePrint() {
    setBusy('print');
    try {
      await api('/student-id/print', jsonBody({}));
      notify('ID marked as printed.');
      await reload();
      window.print();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  async function handleReportLost() {
    setBusy('lost');
    try {
      await api('/student-id/report-lost', jsonBody({}));
      notify('ID reported lost. A replacement can be issued by the Registrar or IT Office.');
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  async function handleReissue(item) {
    setBusy(item.user_id);
    try {
      await api('/student-id/reissue', jsonBody({ userId: item.user_id }));
      notify('Replacement ID enabled. The holder may print it once.');
      await reload();
      await reports.reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  if (loading) return <Loading />;
  const isStudent = !!data?.student_number;
  const isLost = data?.status === 'lost';
  return <>
    <div className="page-intro no-print">
      <div>
        <h2>Digital campus ID</h2>
        <p className="muted">ATM-style campus card with QR code. Scan it to verify identity and entrance access. Print is allowed once per card.</p>
      </div>
      {data && (
        <div style={{ display: 'flex', gap: 10 }}>
          {data.canPrint && (
            <button className="button primary" disabled={busy === 'print'} onClick={handlePrint}>
              {busy === 'print' ? 'Preparing…' : 'Print ID card'}
            </button>
          )}
          {data.printed && (
            <button className="button primary" disabled title="This card was already printed once">
              Printed once
            </button>
          )}
          {data.canReportLost && (
            <button className="button secondary" disabled={busy === 'lost'} onClick={handleReportLost}>
              {busy === 'lost' ? 'Reporting…' : 'Report ID lost'}
            </button>
          )}
        </div>
      )}
    </div>
    <ErrorMessage message={error} retry={reload} />
    {data && isLost && (
      <div className="alert error" role="alert">
        <strong>This ID has been reported lost.</strong> Contact the Registrar or IT Office to issue a replacement before printing again.
      </div>
    )}
    {data && (
      <div className="atm-card printable">
        <div className="atm-card-head">
          <div className="atm-brand">
            <span className="brand-mark">MTU</span>
            <div>
              <strong>Mizan-Tepi University</strong>
              <small>Official campus credential</small>
            </div>
          </div>
          <span className="atm-chip" aria-hidden="true" />
        </div>
        <div className="atm-card-main">
          <Avatar photo={data.photo} name={data.name} className="atm-card-avatar" />
          <div className="atm-card-info">
            <span className="atm-card-type">{isStudent ? 'Student ID' : 'Staff ID'}</span>
            <h3>{data.name}</h3>
            <p>{isStudent
              ? `${data.roleLabel || data.role} · ${data.program}${data.year_level ? ` · ${yearLevelLabel(data.year_level)}` : ''}`
              : [data.qualification].filter(Boolean).join(' · ') || (data.roleLabel || data.role)}</p>
            <div className="atm-card-number">{data.cardId}</div>
            <div className="atm-card-details">
              <div><small>Card holder</small><strong>{data.name}</strong></div>
              <div><small>Valid thru</small><strong>{new Date(data.validUntil).toLocaleDateString()}</strong></div>
            </div>
          </div>
          <div className="atm-card-qr">
            <QrMark value={data.qrPayload} />
            <small>Scan to verify entrance</small>
          </div>
        </div>
        <div className="atm-card-footer">
          <div className="atm-uses">
            {data.uses.map((u) => <span key={u}>{u.replace('-', ' ')}</span>)}
          </div>
          {isStudent && data.student_number && (
            <div className="atm-student-no"><small>Student no.</small><strong>{data.student_number}</strong></div>
          )}
          {!isStudent && data.employee_id && (
            <div className="atm-student-no"><small>Staff ID</small><strong>{data.employee_id}</strong></div>
          )}
        </div>
        <div className="print-only print-profile">
          <h4>Profile summary</h4>
          <ul>
            <li><strong>Name:</strong> {data.name}</li>
            <li><strong>Role:</strong> {data.roleLabel || data.role}</li>
            {isStudent && data.student_number && <li><strong>Student number:</strong> {data.student_number}</li>}
            {!isStudent && data.employee_id && <li><strong>Staff ID:</strong> {data.employee_id}</li>}
            {isStudent && data.program && <li><strong>Program:</strong> {data.program}</li>}
            {isStudent && data.year_level && <li><strong>Year:</strong> {yearLevelLabel(data.year_level)}</li>}
            {!isStudent && data.qualification && <li><strong>Qualification:</strong> {data.qualification}</li>}
            {!isStudent && data.cgpa !== null && data.cgpa !== undefined && <li><strong>CGPA:</strong> {data.cgpa}</li>}
            <li><strong>Email:</strong> {data.email}</li>
            <li><strong>Campus ID:</strong> {data.cardId}</li>
            <li><strong>Card status:</strong> {data.status}</li>
            <li><strong>Entrance access:</strong> {(data.uses || []).join(', ')}</li>
          </ul>
          <p className="muted">Scanning the QR code returns your identity, profile, and entrance-access details.</p>
        </div>
      </div>
    )}
    {canManageLost && (
      <div className="section-block no-print">
        <div className="section-heading">
          <div><h2>Lost ID reports</h2><p className="muted">Reported lost IDs waiting for a replacement. Reissue to enable one-time printing again.</p></div>
          <span className="count-pill">{reports.data?.reports?.length || 0} waiting</span>
        </div>
        <ErrorMessage message={reports.error} retry={reports.reload} />
        <div className="table-wrap">
          <table>
            <thead><tr><th>Card holder</th><th>Card ID</th><th>Role</th><th>Reported</th><th /></tr></thead>
            <tbody>
              {(reports.data?.reports || []).map((item) => (
                <tr key={item.user_id}>
                  <td>
                    <div className="student-cell">
                      <Avatar photo={item.photo} name={item.name} />
                      <span>
                        <strong>{item.name}</strong>
                        <span className="subcell">{item.email}</span>
                      </span>
                    </div>
                  </td>
                  <td className="code">{item.card_id}</td>
                  <td>{roleNames[item.role] || item.role}</td>
                  <td>{item.lost_reported_at ? new Date(item.lost_reported_at).toLocaleString() : '—'}</td>
                  <td className="right">
                    <button className="button small secondary" disabled={busy === item.user_id} onClick={() => handleReissue(item)}>
                      {busy === item.user_id ? 'Issuing…' : 'Reissue ID'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!reports.data?.reports?.length && <div className="empty-state">No lost IDs waiting for replacement.</div>}
        </div>
      </div>
    )}
  </>;
}

/* ── Camera capture (profile picture) ──────────────────────────── */
/* Reads an uploaded picture and re-encodes it as a compact JPEG. Phone photos
   are often 5-10 MB; shrinking them here keeps every upload small enough for
   the server and the database, and square-cropped to match the camera. */
function readPictureFile(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose an image file for your picture.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      // Center-crop to a square, then scale it down to at most 1024px.
      const side = Math.min(img.width, img.height);
      const out = Math.max(1, Math.round(side * Math.min(1, 1024 / side)));
      const canvas = document.createElement('canvas');
      canvas.width = out;
      canvas.height = out;
      canvas.getContext('2d').drawImage(
        img,
        (img.width - side) / 2, (img.height - side) / 2, side, side,
        0, 0, out, out
      );
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file could not be read as a picture.'));
    };
    img.src = url;
  });
}

function CameraCapture({ photo, onCapture, onClear, onError, disabled }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState('');

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  }, []);

  useEffect(() => stop, [stop]);

  async function start() {
    setMessage('');
    if (!navigator.mediaDevices?.getUserMedia) {
      const text = 'This browser cannot open the camera. Upload a picture instead.';
      setMessage(text); onError?.(text); return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
    } catch (err) {
      const text = 'Camera unavailable. Allow camera access, or upload a picture instead.';
      setMessage(text); onError?.(text);
    }
  }

  function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const side = Math.min(video.videoWidth, video.videoHeight);
    const canvas = document.createElement('canvas');
    canvas.width = 480; canvas.height = 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(
      video,
      (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side,
      0, 0, 480, 480
    );
    onCapture(canvas.toDataURL('image/jpeg', 0.85));
    stop();
  }

  return (
    <div className="camera-capture" style={{ gridColumn: '1 / -1' }}>
      <strong>Profile picture</strong>
      <p className="muted">Take a clear, front-facing photo — it becomes the picture on your digital ID and profile.</p>
      <div className="camera-body">
        <div className="camera-frame">
          <video ref={videoRef} playsInline muted style={{ display: active ? 'block' : 'none' }} />
          {!active && (photo
            ? <img src={photo} alt="Captured profile" />
            : <div className="camera-placeholder">No picture yet</div>)}
        </div>
        {!disabled && (
          <div className="camera-actions">
            {!active && <button type="button" className="button primary" onClick={start}>{photo ? 'Retake with camera' : 'Open camera'}</button>}
            {active && <button type="button" className="button primary" onClick={capture}>Capture picture</button>}
            {active && <button type="button" className="button secondary" onClick={stop}>Stop camera</button>}
            {photo && !active && <button type="button" className="button secondary" onClick={onClear}>Remove picture</button>}
            <label className="text-button camera-upload">
              or upload a picture
              <input type="file" accept="image/*" disabled={disabled} onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (file.size > 15 * 1024 * 1024) {
                  onError?.('That picture is too large. Please choose an image under 15 MB.');
                  return;
                }
                try {
                  onCapture(await readPictureFile(file));
                } catch (err) {
                  onError?.(err.message);
                }
              }} />
            </label>
          </div>
        )}
      </div>
      {message && <p className="muted">{message}</p>}
    </div>
  );
}

/* ── Admission application (first-login onboarding for every role) ── */
function AdmissionPage({ user, notify, onPhotoChange }) {
  const staff = usesStaffAdmissionFields(user?.role);
  const labels = admissionLabels(user?.role);
  const maxScore = staff ? 4 : 100;
  const { data, loading, error, reload } = useLoad('/admissions/application');
  const application = data?.application;
  const [form, setForm] = useState({
    fullName: user?.name || '',
    email: '',
    password: '', confirmPassword: '', hasPassword: false,
    phone: '', dateOfBirth: '', gender: '',
    program: staff ? '' : 'Freshman', yearLevel: staff ? '' : '1',
    previousSchool: '', grade12Score: '',
    documentName: '', documentType: '', documentSize: '', documentData: '',
    photoData: '', photoType: ''
  });
  const [busy, setBusy] = useState(null);
  const [justSubmitted, setJustSubmitted] = useState(null);

  useEffect(() => {
    if (!application) return;
    setForm({
      fullName: application.full_name || user?.name || '',
      email: application.email || '',
      password: '', confirmPassword: '',
      hasPassword: Boolean(application.hasPassword),
      phone: application.phone || '',
      dateOfBirth: application.date_of_birth || '',
      gender: application.gender || '',
      program: application.program || (staff ? '' : programForYear(application.year_level || '1')),
      yearLevel: application.year_level === null || application.year_level === undefined
        ? (staff ? '' : '1')
        : String(application.year_level),
      previousSchool: application.previous_school || '',
      grade12Score: application.grade12_score === null ? '' : String(application.grade12_score),
      documentName: application.document_name || '',
      documentType: application.document_type || '',
      documentSize: application.document_size || '',
      documentData: application.documentData || '',
      photoData: application.photoData || '',
      photoType: application.photo_type || ''
    });
  }, [application, user, staff]);

  function update(field, value) {
    setForm((curr) => ({ ...curr, [field]: value }));
  }

  function updateYearLevel(value) {
    setForm((curr) => ({ ...curr, yearLevel: value, program: programForYear(value, curr.program) }));
  }

  function parseDocumentText(text) {
    const find = (...labelList) => {
      for (const label of labelList) {
        const re = new RegExp(`${label}\\s*[:=]\\s*(.+?)(?:\\r?\\n|$)`, 'i');
        const match = text.match(re);
        if (match && match[1].trim()) return match[1].trim();
      }
      return '';
    };
    const common = {
      fullName: find('full name', 'name'),
      email: find('email'),
      phone: find('phone', 'telephone'),
      dateOfBirth: find('date of birth', 'dob'),
      gender: find('gender')
    };
    if (staff) {
      return {
        ...common,
        program: find('qualification', 'degree'),
        yearLevel: find('experience'),
        previousSchool: find('graduated campus', 'campus', 'university'),
        grade12Score: find('cgpa')
      };
    }
    return {
      ...common,
      program: find('program', 'program of study'),
      yearLevel: find('year level', 'year'),
      previousSchool: find('previous school', 'school'),
      grade12Score: find('grade 12 score', 'grade 12', 'score', 'grade')
    };
  }

  function onFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    // Matches the server's 900 KB limit, so the upload never fails after the fact.
    if (file.size > 900 * 1024) {
      notify('Document must be smaller than 900 KB. Please upload a smaller scan or photo.', 'error');
      return;
    }
    const isText = (file.type || '').startsWith('text/')
      || /\.(txt|csv|json|xml|text)$/i.test(file.name);
    const finish = (base64, parsed) => {
      setForm((curr) => {
        const merged = { ...curr, ...(parsed || {}) };
        if (staff) {
          if (parsed && parsed.program) {
            merged.program = QUALIFICATIONS.find((q) => q.toLowerCase() === String(parsed.program).toLowerCase()) || curr.program;
          }
          if (parsed && parsed.yearLevel) {
            merged.yearLevel = EXPERIENCE_LEVELS.find((x) => x.toLowerCase() === String(parsed.yearLevel).toLowerCase()) || curr.yearLevel;
          }
        } else if (parsed && parsed.yearLevel) {
          merged.program = programForYear(parsed.yearLevel, parsed.program);
        }
        return {
          ...merged,
          documentName: file.name,
          documentType: file.type,
          documentSize: file.size,
          documentData: base64
        };
      });
      notify(parsed ? 'Document uploaded — fields filled automatically.' : 'Document uploaded.');
    };
    if (isText) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        const raw = `data:${file.type || 'text/plain'};base64,${btoa(unescape(encodeURIComponent(text)))}`;
        const base64 = raw.split(',')[1];
        finish(base64, parseDocumentText(text));
      };
      reader.readAsText(file);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const base64 = raw.includes(',') ? raw.split(',')[1] : raw;
      finish(base64, staff
        ? { fullName: user?.name || '' }
        : { fullName: user?.name || '', email: '', program: 'Freshman', yearLevel: '1' });
    };
    reader.readAsDataURL(file);
  }

  // The saved picture is pushed up so the sidebar/topbar avatars update too.
  const savedPhoto = () => (form.photoData
    ? `data:${form.photoType || 'image/jpeg'};base64,${form.photoData}`
    : null);

  async function saveDraft() {
    setBusy('save');
    try {
      await api('/admissions/application', jsonBody(form));
      notify('Application saved as draft.');
      onPhotoChange?.(savedPhoto());
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  async function submit() {
    setBusy('submit');
    try {
      // Persist exactly what is on the form first, so the stored email/password
      // (and details) always match what the applicant typed.
      await api('/admissions/application', jsonBody(form));
      const res = await api('/admissions/application/submit', jsonBody({}));
      onPhotoChange?.(savedPhoto());
      setJustSubmitted({ email: res.email || form.email });
      notify(res.message || 'Application submitted.');
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  function onCapturePhoto(dataUrl) {
    const [meta, base64] = String(dataUrl).split(',');
    if (!base64) return;
    const type = (meta.match(/^data:([^;]+)/) || [])[1] || 'image/jpeg';
    setForm((curr) => ({ ...curr, photoData: base64, photoType: type }));
    notify('Picture captured — it will show on your profile and digital ID.');
  }

  function onClearPhoto() {
    setForm((curr) => ({ ...curr, photoData: '', photoType: '' }));
    onPhotoChange?.(null);
  }

  const photoPreview = form.photoData
    ? `data:${form.photoType || 'image/jpeg'};base64,${form.photoData}`
    : '';

  if (loading) return <Loading />;
  const locked = application && application.status !== 'draft';
  const programDisabled = !staff && (locked || isProgramLocked(form.yearLevel));
  const score = Number(form.grade12Score);
  const allFieldsValid = Boolean(
    form.fullName.trim()
    && form.email.trim()
    && form.program
    && form.yearLevel
    && form.previousSchool.trim()
    && form.grade12Score !== ''
    && Number.isFinite(score)
    && score >= 0
    && score <= maxScore
  );
  const canSubmitBase = allFieldsValid || Boolean(form.documentData);
  const newPasswordValid = !form.password
    || (form.password.length >= 8 && form.password === form.confirmPassword);
  const credentialsValid = form.password ? newPasswordValid : form.hasPassword;
  const canSubmit = canSubmitBase && credentialsValid;
  const downloadHref = application?.documentData
    ? `data:${application.document_type || 'application/octet-stream'};base64,${application.documentData}`
    : null;

  function signOutAndGo() {
    localStorage.removeItem('campus_token');
    localStorage.removeItem('campus_user');
    window.dispatchEvent(new Event('campus:logout'));
  }

  if (justSubmitted) {
    return <>
      <div className="page-intro">
        <div>
          <h2>Application submitted</h2>
          <p className="muted">Your own account has been created.</p>
        </div>
        <span className="count-pill info">submitted</span>
      </div>
      <div className="alert success" role="status">
        <strong>Your admission application is under review.</strong>
      </div>
      <p>Sign in with <strong>{justSubmitted.email}</strong> and the password you chose to track your application. Your campus services and digital ID will unlock after the Admissions Office approves you.</p>
      <p className="muted">The shared demo logins always stay available to register someone new.</p>
      <button className="button primary" onClick={signOutAndGo}>Sign in with my new account</button>
    </>;
  }

  return <>
    <div className="page-intro">
      <div>
        <h2>Admissions application</h2>
        <p className="muted">{staff
          ? `Register your full name, email, ${labels.program.toLowerCase()} and password, then upload your ${labels.document.toLowerCase()}. Submitting creates your own account — once the Admissions Office approves it, your campus services and digital ID unlock.`
          : 'Register your full name, email and password, then upload your Grade 12 score document. Submitting creates your own student account — after the Admissions Office approves you, your campus services and digital ID unlock.'}</p>
      </div>
      <span className={`count-pill ${application ? 'info' : ''}`}>
        {application ? application.status.replace('_', ' ') : 'not started'}
      </span>
    </div>
    <ErrorMessage message={error} retry={reload} />
    {application?.status === 'submitted' && (
      <div className="alert success" role="status">
        <strong>Application submitted.</strong> The Admissions Office is reviewing your {labels.document.toLowerCase()}.
      </div>
    )}
    {application?.status === 'approved' && (
      <div className="alert success" role="status">
        <strong>Admission approved.</strong> {staff
          ? 'Your account and digital ID are active.'
          : <>Your student record and digital ID are active. Student number: <strong>{application.student_number}</strong></>}
      </div>
    )}
    {application?.status === 'rejected' && (
      <div className="alert error" role="alert">
        <strong>Application rejected.</strong> {application.review_note || 'Please contact the Admissions Office.'}
      </div>
    )}
    <div className="workflow-form">
      <div className="section-heading">
        <div><h2>{locked ? 'Application summary' : 'Your registration'}</h2><p className="muted">{locked ? 'This application is under review or processed.' : (staff ? `Fill in your qualification details — or upload your ${labels.document.toLowerCase()} and the fields fill automatically.` : 'Fill every field correctly — or upload your Grade 12 document and the fields fill automatically. Either option lets you submit.')}</p></div>
      </div>
      <div className="workflow-fields">
        <label>Full name<input required value={form.fullName} disabled={locked} onChange={(e) => update('fullName', e.target.value)} /></label>
        <CameraCapture
          photo={photoPreview}
          disabled={locked}
          onCapture={onCapturePhoto}
          onClear={onClearPhoto}
          onError={(msg) => notify(msg, 'error')}
        />
        <label>Email<input type="email" required value={form.email} disabled={locked} placeholder="you@example.com" onChange={(e) => update('email', e.target.value)} /></label>
        <label>Password<input type="password" autoComplete="new-password" value={form.password} disabled={locked} placeholder={form.hasPassword ? 'Leave blank to keep current password' : 'At least 8 characters'} onChange={(e) => update('password', e.target.value)} /></label>
        <label>Confirm password<input type="password" autoComplete="new-password" value={form.confirmPassword} disabled={locked} onChange={(e) => update('confirmPassword', e.target.value)} /></label>
        <label>Phone<input value={form.phone} disabled={locked} onChange={(e) => update('phone', e.target.value)} /></label>
        <label>Date of birth<input type="date" value={form.dateOfBirth} disabled={locked} onChange={(e) => update('dateOfBirth', e.target.value)} /></label>
        <label>Gender
          <select value={form.gender} disabled={locked} onChange={(e) => update('gender', e.target.value)}>
            <option value="">Select…</option>
            <option value="Female">Female</option>
            <option value="Male">Male</option>
          </select>
        </label>
        <label>{labels.program}
          {staff
            ? <select value={form.program} disabled={locked} onChange={(e) => update('program', e.target.value)}>
              <option value="">Select…</option>
              {QUALIFICATIONS.map((qualification) => <option key={qualification} value={qualification}>{qualification}</option>)}
            </select>
            : <select value={form.program} disabled={programDisabled} onChange={(e) => update('program', e.target.value)}>
              {PROGRAMS.map((program) => <option key={program}>{program}</option>)}
            </select>}
        </label>
        <label>{labels.yearLevel}
          {staff
            ? <select value={form.yearLevel} disabled={locked} onChange={(e) => update('yearLevel', e.target.value)}>
              <option value="">Select…</option>
              {EXPERIENCE_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
            : <select value={form.yearLevel} disabled={locked} onChange={(e) => updateYearLevel(e.target.value)}>
              {YEAR_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
            </select>}
        </label>
        <label>{labels.previousSchool}<input value={form.previousSchool} disabled={locked} placeholder={staff ? 'University / campus you graduated from' : 'High school / secondary school'} onChange={(e) => update('previousSchool', e.target.value)} /></label>
        <label>{labels.score}<input type="number" min="0" max={maxScore} step="0.01" value={form.grade12Score} disabled={locked} onChange={(e) => update('grade12Score', e.target.value)} /></label>
        <label>{labels.document}
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,.txt,.csv,.json" disabled={locked} onChange={onFile} />
        </label>
        {form.documentName && (
          <div className="muted" style={{ gridColumn: '1 / -1' }}>
            Attached: <strong>{form.documentName}</strong> ({form.documentType || 'document'}, {form.documentSize ? `${(form.documentSize / 1024).toFixed(0)} KB` : '—'})
          </div>
        )}
        <div className="muted" style={{ gridColumn: '1 / -1' }}>
          {staff
            ? 'Enter your qualification, experience, graduated campus and CGPA — or upload your degree document.'
            : isProgramLocked(form.yearLevel)
              ? (String(form.yearLevel) === '1'
                ? 'Program is set to Freshman for first-year applicants.'
                : 'Program is set to Remedial for remedial applicants.')
              : 'Select your program of study.'}
          {' '}
          {allFieldsValid
            ? 'All required fields are complete — you may submit without a document.'
            : form.documentData
              ? 'Document uploaded — you may submit.'
              : 'Complete all fields or upload a document.'}
          {' '}
          {credentialsValid
            ? (form.hasPassword && !form.password
              ? 'Your existing sign-in password will be kept.'
              : `After submitting, sign in with this email and password — the shared demo logins are unaffected.`)
            : `Set a password of at least 8 characters for your new ${staff ? 'staff' : 'student'} account.`}
        </div>
      </div>
      {!locked && (
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="button primary" disabled={busy !== null} onClick={saveDraft}>
            {busy === 'save' ? 'Saving…' : 'Save draft'}
          </button>
          <button className="button secondary" disabled={busy !== null || !canSubmit} title={canSubmit ? 'Submit application' : 'Complete every field or upload a document, and set your sign-in password'} onClick={submit}>
            {busy === 'submit' ? 'Submitting…' : 'Submit application'}
          </button>
        </div>
      )}
      {application?.documentData && (
        <p style={{ marginTop: 12 }}>
          <a className="text-button" href={downloadHref} download={application.document_name || 'admission-document'}>Download uploaded document</a>
        </p>
      )}
    </div>
  </>;
}

/* ── Admissions Office applicant review ─────────────────────── */
function AdmissionsOfficePage({ notify }) {
  const { data, loading, error, reload } = useLoad('/admissions/applications');
  const [busy, setBusy] = useState(null);

  async function approve(item) {
    setBusy(item.user_id);
    try {
      const res = await api(`/admissions/applications/${item.user_id}/approve`, jsonBody({}));
      notify(res.message || 'Admission approved.');
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  async function reject(item) {
    const note = window.prompt('Rejection reason (optional):') || '';
    setBusy(item.user_id);
    try {
      await api(`/admissions/applications/${item.user_id}/reject`, jsonBody({ note }));
      notify('Application rejected.');
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  // Opens the document the applicant uploaded (Grade 12 score / degree document).
  async function openDocument(item) {
    setBusy(`doc-${item.user_id}`);
    try {
      const doc = await api(`/admissions/applications/${item.user_id}/document`);
      const binary = window.atob(doc.data || '');
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: doc.type || 'application/octet-stream' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = doc.name || 'application-document';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  if (loading) return <Loading />;
  return <>
    <div className="page-intro">
      <div>
        <h2>Admission applications</h2>
        <p className="muted">Review applicant documents (Grade 12 for students, degree document for staff) and approve or reject. Approval activates the account, record and digital ID.</p>
      </div>
      <span className="count-pill">{data?.applications?.length || 0} applicants</span>
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="table-wrap">
      <table>
        <thead><tr><th>Applicant</th><th>Program / Qualification</th><th>Grade 12 / CGPA</th><th>Document</th><th>Status</th><th /></tr></thead>
        <tbody>
          {(data?.applications || []).map((item) => {
            const isStudent = item.applicant_role === 'student';
            return (
              <tr key={item.user_id}>
                <td>
                  <div className="student-cell">
                    <Avatar photo={item.photo} name={item.full_name} />
                    <span>
                      <strong>{item.full_name}</strong>
                      <span className="subcell">{roleNames[item.applicant_role] || item.applicant_role} · {item.email}{item.phone ? ` · ${item.phone}` : ''}</span>
                    </span>
                  </div>
                </td>
                <td>{item.program}<span className="subcell">{isStudent ? yearLevelLabel(item.year_level) : (item.year_level || '—')}</span></td>
                <td>{item.grade12_score === null ? '—' : (isStudent ? `${item.grade12_score}%` : item.grade12_score)}</td>
                <td>
                  {item.document_name
                    ? <button className="button small secondary" disabled={busy === `doc-${item.user_id}`} onClick={() => openDocument(item)}>
                        {busy === `doc-${item.user_id}` ? 'Opening…' : 'Open document'}
                      </button>
                    : <span className="subcell">No document</span>}
                  {item.document_name && <span className="subcell">{item.document_name}{item.document_size ? ` · ${(item.document_size / 1024).toFixed(0)} KB` : ''}</span>}
                </td>
                <td><span className={`status ${item.status === 'approved' ? 'cleared' : item.status === 'rejected' ? 'hold' : item.status === 'submitted' ? 'pending' : 'info'}`}>{item.status.replace('_', ' ')}</span></td>
                <td className="right">
                  {item.status === 'submitted' && (
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button className="button small primary" disabled={busy === item.user_id} onClick={() => approve(item)}>
                        {busy === item.user_id ? 'Approving…' : 'Approve'}
                      </button>
                      <button className="button small secondary" disabled={busy === item.user_id} onClick={() => reject(item)}>
                        Reject
                      </button>
                    </div>
                  )}
                  {item.status === 'approved' && isStudent && item.student_number && (
                    <span className="subcell">{item.student_number}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!data?.applications?.length && <div className="empty-state">No admission applications yet.</div>}
    </div>
    <WorkspacePage moduleKey="admissions" notify={notify} />
  </>;
}

/* ── Degree audit ──────────────────────────────────────────────── */
function DegreeAuditPage() {
  const { data, loading, error, reload } = useLoad('/degree-audit');
  if (loading) return <Loading />;
  const p = data?.progress;
  return <>
    <div className="page-intro">
      <div><h2>Degree audit</h2><p className="muted">Credits completed, remaining courses, and graduation progress for your program.</p></div>
      {p && <span className="count-pill">{p.percentComplete}% complete</span>}
    </div>
    <ErrorMessage message={error} retry={reload} />
    {p && (
      <div className="degree-summary">
        <div>
          <span className="eyebrow">EARNED CREDITS</span>
          <strong>{p.earnedCredits}</strong>
          <small>of {p.requiredCredits} required</small>
        </div>
        <div>
          <span className="eyebrow">COURSES DONE</span>
          <strong>{p.completedCourses}</strong>
          <small>{p.inProgressCourses} in progress · {p.remainingCourses} remaining</small>
        </div>
        <div className="progress-track wide">
          <span style={{ width: `${p.percentComplete}%` }} />
        </div>
      </div>
    )}
    <div className="table-wrap">
      <table>
        <thead><tr><th>Course</th><th>Group</th><th>Credits</th><th>Status</th></tr></thead>
        <tbody>
          {data?.requirements?.map((item) => (
            <tr key={item.course_code}>
              <td><strong className="code">{item.course_code}</strong><span className="subcell">{item.title}</span></td>
              <td>{item.requirement_group}</td>
              <td>{item.credits}</td>
              <td><span className={`status ${item.state === 'completed' ? 'cleared' : item.state === 'in_progress' ? 'info' : 'hold'}`}>
                {item.state.replace('_', ' ')}
              </span></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!data?.requirements?.length && <div className="empty-state">No degree requirements are configured for your program yet.</div>}
    </div>
  </>;
}

/* ── Course evaluations ────────────────────────────────────────── */
function EvaluationsPage({ notify }) {
  const { data, loading, error, reload } = useLoad('/evaluations');
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(null);

  async function submit(course) {
    const draft = drafts[course.enrollment_id] || { rating: 5, comment: '' };
    setBusy(course.enrollment_id);
    try {
      await api('/evaluations', jsonBody({ enrollmentId: course.enrollment_id, rating: Number(draft.rating), comment: draft.comment }));
      notify('Anonymous evaluation submitted. Thank you!');
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  if (loading) return <Loading />;
  return <>
    <div className="page-intro">
      <div><h2>Course evaluations</h2><p className="muted">Anonymous instructor feedback before grades are released. All submissions are completely anonymous.</p></div>
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="table-wrap">
      <table>
        <thead><tr><th>Course</th><th>Instructor</th><th>Rating</th><th>Comment</th><th /></tr></thead>
        <tbody>
          {data?.courses?.map((course) => {
            const draft = drafts[course.enrollment_id] || { rating: 5, comment: '' };
            return (
              <tr key={course.enrollment_id}>
                <td><strong className="code">{course.course_code}</strong><span className="subcell">{course.title} · {course.semester}</span></td>
                <td>{course.instructor || 'TBA'}</td>
                <td>
                  {course.rating
                    ? <span className="status cleared">★ {course.rating}/5</span>
                    : course.canEvaluate
                      ? <select aria-label={`Rating for ${course.course_code}`} value={draft.rating}
                          onChange={(e) => setDrafts({ ...drafts, [course.enrollment_id]: { ...draft, rating: e.target.value } })}>
                          {[5, 4, 3, 2, 1].map((v) => <option key={v} value={v}>{'★'.repeat(v)} {v}/5</option>)}
                        </select>
                      : <span className="status pending">Closed</span>}
                </td>
                <td>
                  {course.rating
                    ? (course.comment || <em className="muted">No comment</em>)
                    : course.canEvaluate
                      ? <input maxLength="500" placeholder="Optional anonymous comment…" value={draft.comment}
                          onChange={(e) => setDrafts({ ...drafts, [course.enrollment_id]: { ...draft, comment: e.target.value } })} />
                      : '—'}
                </td>
                <td className="right">
                  {course.canEvaluate
                    ? <button className="button small primary" disabled={busy === course.enrollment_id} onClick={() => submit(course)}>
                        {busy === course.enrollment_id ? 'Saving…' : 'Submit'}
                      </button>
                    : course.rating ? <span className="status cleared">Submitted</span> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!data?.courses?.length && <div className="empty-state">No courses are available for evaluation right now.</div>}
    </div>
    <p className="footnote">Evaluations are anonymous and only visible to Quality Assurance after all grades are published.</p>
  </>;
}

/* ── Holds ─────────────────────────────────────────────────────── */
function HoldsPage({ user, notify }) {
  const { data, loading, error, reload } = useLoad('/holds');
  const canManage = ['registrar', 'finance', 'library', 'student_affairs'].includes(user.role);
  const [form, setForm] = useState({ studentNumber: 'MTU-STU-0001', holdType: 'financial', reason: '' });
  const [busy, setBusy] = useState(null);

  async function placeHold(e) {
    e.preventDefault(); setBusy('create');
    try {
      await api('/holds', jsonBody(form));
      notify('Hold placed successfully.');
      setForm((f) => ({ ...f, reason: '' }));
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  async function clearHold(id) {
    setBusy(id);
    try {
      await api(`/holds/${id}/clear`, { method: 'PATCH', body: '{}' });
      notify('Hold cleared.');
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  if (loading) return <Loading />;
  const active = data?.holds?.filter((h) => h.active) || [];

  return <>
    <div className="page-intro">
      <div>
        <h2>{user.role === 'student' ? 'Your registration holds' : 'Registration & document holds'}</h2>
        <p className="muted">{user.role === 'student'
          ? 'Active holds block course registration and some document requests until cleared.'
          : 'Place or clear holds that block registration or official documents for students.'}
        </p>
      </div>
      <span className="count-pill">{active.length} active</span>
    </div>
    <ErrorMessage message={error} retry={reload} />
    {user.role === 'student' && active.length > 0 && (
      <div className="holds-alert">
        <div className="holds-alert-icon"><Icon name="holds" size={16} /></div>
        <div>
          <strong>{active.length} active hold{active.length > 1 ? 's' : ''} on your account</strong>
          <small>These must be cleared before you can register for courses or receive official documents.</small>
        </div>
      </div>
    )}
    {canManage && (
      <form className="workflow-form" onSubmit={placeHold}>
        <div className="section-heading"><div><h2>Place a new hold</h2><p className="muted">Holds block registration and document issuance until cleared.</p></div></div>
        <div className="workflow-fields">
          <label>Student number<input required value={form.studentNumber} onChange={(e) => setForm({ ...form, studentNumber: e.target.value })} /></label>
          <label>Hold type
            <select value={form.holdType} onChange={(e) => setForm({ ...form, holdType: e.target.value })}>
              <option value="financial">Financial</option>
              <option value="library">Library</option>
              <option value="disciplinary">Disciplinary</option>
              <option value="academic">Academic</option>
              <option value="housing">Housing</option>
            </select>
          </label>
          <label>Reason<input required minLength="5" maxLength="255" placeholder="Brief reason for this hold…" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></label>
        </div>
        <button className="button primary" disabled={busy === 'create'}>{busy === 'create' ? 'Placing…' : 'Place hold'}</button>
      </form>
    )}
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {canManage && <th>Student</th>}
            <th>Type</th><th>Reason</th><th>Status</th><th>Placed</th>
            {canManage && <th />}
          </tr>
        </thead>
        <tbody>
          {data?.holds?.map((hold) => (
            <tr key={hold.id}>
              {canManage && <td><strong>{hold.student_name}</strong><span className="subcell">{hold.student_number}</span></td>}
              <td className="code">{hold.hold_type}</td>
              <td>{hold.reason}</td>
              <td><span className={`status ${hold.active ? 'hold' : 'cleared'}`}>{hold.active ? 'active' : 'cleared'}</span></td>
              <td>{new Date(hold.created_at).toLocaleDateString()}</td>
              {canManage && (
                <td className="right">
                  {hold.active && <button className="button small secondary" disabled={busy === hold.id} onClick={() => clearHold(hold.id)}>
                    {busy === hold.id ? 'Clearing…' : 'Clear hold'}
                  </button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!data?.holds?.length && <div className="empty-state">No holds on record.</div>}
    </div>
  </>;
}

/* ── At-risk students ──────────────────────────────────────────── */
function AtRiskPage() {
  const { data, loading, error, reload } = useLoad('/instructor/at-risk');
  if (loading) return <Loading />;
  return <>
    <div className="page-intro">
      <div><h2>Student-at-risk alerts</h2><p className="muted">Students with attendance below 75% or a failing current score in your sections.</p></div>
      <span className="count-pill">{data?.alerts?.length || 0} alerts</span>
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="table-wrap">
      <table>
        <thead><tr><th>Student</th><th>Section</th><th>Attendance</th><th>Score</th><th>Risk factors</th></tr></thead>
        <tbody>
          {data?.alerts?.map((alert) => {
            const isCritical = Number(alert.attendance_pct) < 60 || (alert.midterm_or_current_score !== null && Number(alert.midterm_or_current_score) < 50);
            return (
              <tr key={`${alert.student_number}-${alert.course_code}`} className={isCritical ? 'risk-critical' : 'risk-high'}>
                <td><strong>{alert.name}</strong><span className="subcell">{alert.student_number}</span></td>
                <td className="code">{alert.course_code}-{alert.section_code}</td>
                <td><span className={`status ${Number(alert.attendance_pct) < 60 ? 'hold' : 'pending'}`}>{alert.attendance_pct}%</span></td>
                <td>{alert.midterm_or_current_score === null ? '—' : <span className={`status ${Number(alert.midterm_or_current_score) < 50 ? 'hold' : 'pending'}`}>{alert.midterm_or_current_score}/100</span>}</td>
                <td>{alert.reasons.join(', ')}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!data?.alerts?.length && <div className="empty-state">No at-risk students detected in your sections. Keep up the great work!</div>}
    </div>
  </>;
}

/* ── Audit logs ────────────────────────────────────────────────── */
function AuditLogsPage() {
  const { data, loading, error, reload } = useLoad('/audit-logs');
  if (loading) return <Loading />;
  return <>
    <div className="page-intro">
      <div><h2>Audit log</h2><p className="muted">Sensitive campus actions — grade changes, payments, clearance updates, holds, and account activity.</p></div>
      <span className="count-pill">{data?.logs?.length || 0} events</span>
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="table-wrap">
      <table>
        <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
        <tbody>
          {data?.logs?.map((log) => (
            <tr key={log.id}>
              <td>{new Date(log.created_at).toLocaleString()}</td>
              <td><strong>{log.actor_name || 'System'}</strong><span className="subcell">{log.actor_role || '—'}</span></td>
              <td className="code">{log.action}</td>
              <td>{log.entity} #{log.entity_id}</td>
              <td><div className="audit-details">{Object.entries(log.details || {}).map(([k, v]) => `${k}: ${v}`).join(', ') || '—'}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!data?.logs?.length && <div className="empty-state">No audit events recorded yet.</div>}
    </div>
  </>;
}

/* ── Course registration ────────────────────────────────────────── */
function CoursePage({ user, notify }) {
  const canManage = user.role === 'registrar' || user.role === 'department_head';
  const { data, loading, error, reload } = useLoad('/courses');
  const { data: instructorData } = useLoad(canManage ? '/instructors' : null);
  const [busyId, setBusyId] = useState(null);
  const [filter, setFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({
    courseId: '', newCourse: false, courseCode: '', title: '', credits: '3',
    sectionCode: 'A', semester: 'Fall 2026', dayOfWeek: 'Monday',
    startTime: '09:00', endTime: '10:30', room: '', capacity: '40', instructorId: ''
  });

  function update(field, value) {
    setDraft((curr) => ({ ...curr, [field]: value }));
  }

  const courseOptions = Array.from(
    new Map((data?.sections || []).map((section) => [section.course_id, section])).values()
  );

  async function createOffering(event) {
    event.preventDefault();
    setCreating(true);
    try {
      let courseId = draft.courseId;
      if (draft.newCourse) {
        const created = await api('/courses', jsonBody({
          courseCode: draft.courseCode, title: draft.title, credits: Number(draft.credits)
        }));
        courseId = created.courseId;
      }
      const res = await api('/sections', jsonBody({
        courseId: Number(courseId),
        sectionCode: draft.sectionCode,
        semester: draft.semester,
        dayOfWeek: draft.dayOfWeek,
        startTime: draft.startTime,
        endTime: draft.endTime,
        room: draft.room,
        capacity: Number(draft.capacity),
        instructorId: draft.instructorId ? Number(draft.instructorId) : null
      }));
      notify(res.message || 'Course offering created.');
      setDraft((curr) => ({ ...curr, newCourse: false, courseCode: '', title: '', room: '', instructorId: '' }));
      setShowForm(false);
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setCreating(false); }
  }

  async function register(sectionId) {
    setBusyId(sectionId);
    try {
      await api(`/courses/${sectionId}/register`, jsonBody({}));
      notify('Course registered successfully.');
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusyId(null); }
  }

  async function drop(section) {
    setBusyId(section.section_id);
    try {
      await api(`/enrollments/${section.enrollment_id}`, { method: 'DELETE' });
      notify('Course dropped successfully.');
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusyId(null); }
  }

  if (loading) return <Loading />;
  const filtered = filter
    ? data?.sections?.filter((s) => `${s.course_code} ${s.title} ${s.instructor}`.toLowerCase().includes(filter.toLowerCase()))
    : data?.sections;

  return <>
    <div className="page-intro">
      <div>
        <h2>{canManage ? 'Course offerings' : 'Available course sections'}</h2>
        <p className="muted">{canManage
          ? 'Create offerings, schedule class times, and assign instructors for the semester.'
          : 'Review schedule and available seats before enrolling. Holds will block registration.'}</p>
      </div>
      <div className="course-actions">
        {canManage && (
          <button className="button small primary" onClick={() => setShowForm((value) => !value)}>
            {showForm ? 'Close form' : 'Create offering'}
          </button>
        )}
        <span className="count-pill">{filtered?.length || 0} sections</span>
      </div>
    </div>
    {canManage && showForm && (
      <form className="workflow-form" onSubmit={createOffering}>
        <div className="section-heading">
          <div>
            <h2>New course offering</h2>
            <p className="muted">Choose a catalogue course — or add a brand-new one — then set the schedule and assign the instructor.</p>
          </div>
        </div>
        <div className="workflow-fields">
          <label>Course
            <select required value={draft.newCourse ? '__new' : draft.courseId}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '__new') setDraft((curr) => ({ ...curr, newCourse: true, courseId: '' }));
                else setDraft((curr) => ({ ...curr, newCourse: false, courseId: value }));
              }}>
              <option value="">Select…</option>
              {courseOptions.map((section) => (
                <option key={section.course_id} value={section.course_id}>
                  {section.course_code} · {section.title}
                </option>
              ))}
              <option value="__new">+ New course…</option>
            </select>
          </label>
          {draft.newCourse && (
            <>
              <label>New course code<input required placeholder="BIO101" value={draft.courseCode} onChange={(e) => update('courseCode', e.target.value.toUpperCase())} /></label>
              <label>Course title<input required placeholder="General Biology" value={draft.title} onChange={(e) => update('title', e.target.value)} /></label>
              <label>Credits<input type="number" min="1" max="30" required value={draft.credits} onChange={(e) => update('credits', e.target.value)} /></label>
            </>
          )}
          <label>Section code<input required maxLength="8" value={draft.sectionCode} onChange={(e) => update('sectionCode', e.target.value.toUpperCase())} /></label>
          <label>Semester<input required placeholder="Fall 2026" value={draft.semester} onChange={(e) => update('semester', e.target.value)} /></label>
          <label>Instructor
            <select value={draft.instructorId} onChange={(e) => update('instructorId', e.target.value)}>
              <option value="">— Unassigned (TBA) —</option>
              {instructorData?.instructors?.map((instructor) => (
                <option key={instructor.id} value={instructor.id}>{instructor.name}</option>
              ))}
            </select>
          </label>
          <label>Class day
            <select value={draft.dayOfWeek} onChange={(e) => update('dayOfWeek', e.target.value)}>
              {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => (
                <option key={day} value={day}>{day}</option>
              ))}
            </select>
          </label>
          <label>Start time<input type="time" required value={draft.startTime} onChange={(e) => update('startTime', e.target.value)} /></label>
          <label>End time<input type="time" required value={draft.endTime} onChange={(e) => update('endTime', e.target.value)} /></label>
          <label>Room<input required placeholder="Bio Lab 1" value={draft.room} onChange={(e) => update('room', e.target.value)} /></label>
          <label>Capacity<input type="number" min="1" max="500" required value={draft.capacity} onChange={(e) => update('capacity', e.target.value)} /></label>
        </div>
        <button className="button primary" disabled={creating}>
          {creating ? 'Creating…' : 'Create offering'}
        </button>
      </form>
    )}
    <div style={{ marginBottom: 16 }}>
      <div className="search-form">
        <input placeholder="Filter by course, title, instructor…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Course</th><th>Schedule</th><th>Instructor</th><th>Seats</th>
            {user.role === 'student' && <th />}
          </tr>
        </thead>
        <tbody>
          {filtered?.map((section) => (
            <tr key={section.section_id}>
              <td>
                <strong className="code">{section.course_code}</strong>
                <span className="subcell">{section.title}</span>
                <span className="tiny">{section.credits} credits · Section {section.section_code} · {section.semester}</span>
                {section.prerequisites && (
                  <span className="tiny">Prerequisite: {section.prerequisites}</span>
                )}
              </td>
              <td>
                {section.day_of_week}
                <span className="subcell">{section.start_time}–{section.end_time} · {section.room}</span>
              </td>
              <td>{section.instructor || 'TBA'}</td>
              <td>
                <span className="seat-label">{Math.max(0, section.capacity - section.enrolled_count)} / {section.capacity} open</span>
              </td>
              {user.role === 'student' && (
                <td className="right">
                  {section.is_enrolled
                    ? <div className="course-actions">
                        <span className="status cleared">Enrolled</span>
                        <button className="text-button drop-button" disabled={busyId === section.section_id}
                          onClick={() => drop(section)}>
                          {busyId === section.section_id ? 'Dropping…' : 'Drop'}
                        </button>
                      </div>
                    : section.is_completed
                      ? <span className="status cleared">Completed</span>
                      : <button className="button small primary"
                          disabled={busyId === section.section_id || section.enrolled_count >= section.capacity}
                          onClick={() => register(section.section_id)}>
                          {busyId === section.section_id ? 'Adding…' : section.enrolled_count >= section.capacity ? 'Full' : 'Register'}
                        </button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!filtered?.length && <div className="empty-state">No course sections match your search.</div>}
    </div>
    {canManage && <p className="footnote">New offerings appear instantly for students to register and for the assigned instructor under “My classes”.</p>}
  </>;
}

/* ── Timetable ─────────────────────────────────────────────────── */
function TimetablePage() {
  const { data, loading, error, reload } = useLoad('/timetable');
  const calendar = useLoad('/calendar/current');
  if (loading) return <Loading />;
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  return <>
    <div className="page-intro">
      <div><h2>Weekly schedule</h2><p className="muted">{calendar.data?.currentTerm?.name || 'No active semester'} · Times shown in local campus time.</p></div>
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="timetable-grid">
      {days.map((day) => (
        <section className="day-column" key={day}>
          <h3>{day}</h3>
          {data?.timetable?.filter((c) => c.day_of_week === day).map((c) => (
            <article className="class-card" key={c.enrollment_id}>
              <span className="class-time">{c.start_time} – {c.end_time}</span>
              <strong>{c.course_code}</strong>
              <span>{c.title}</span>
              <small>{c.room} · {c.instructor || 'TBA'}</small>
            </article>
          ))}
          {!data?.timetable?.some((c) => c.day_of_week === day) && <div className="day-empty">No classes</div>}
        </section>
      ))}
    </div>
    {!data?.timetable?.length && <div className="empty-state" style={{ marginTop: 16 }}>No classes scheduled. Register for courses to see your timetable.</div>}
  </>;
}

/* ── Grades & GPA ──────────────────────────────────────────────── */
function GradesPage() {
  const { data, loading, error, reload } = useLoad('/grades');
  if (loading) return <Loading />;
  return <>
    <div className="grades-summary">
      <div>
        <span className="eyebrow">CUMULATIVE GPA</span>
        <strong>{data?.gpa?.toFixed(2) || '0.00'}</strong>
        <small>out of 4.00</small>
      </div>
      <div>
        <span className="eyebrow">COMPLETED CREDITS</span>
        <strong>{data?.creditsCompleted || 0}</strong>
        <small>credits earned</small>
      </div>
      <p>GPA is weighted by course credits and calculated from all completed and graded courses.</p>
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="table-wrap">
      <table>
        <thead><tr><th>Course</th><th>Semester</th><th>Credits</th><th>Score</th><th>Grade</th></tr></thead>
        <tbody>
          {data?.grades?.map((g, i) => (
            <tr key={`${g.course_code}-${g.semester}-${i}`}>
              <td><strong className="code">{g.course_code}</strong><span className="subcell">{g.title}</span></td>
              <td>{g.semester}</td>
              <td>{g.credits}</td>
              <td>{g.grade_score === null ? '—' : `${Number(g.grade_score).toFixed(0)}%`}</td>
              <td>{g.grade_score === null
                ? <span className="status info">In progress</span>
                : <span className={`grade-badge grade-${g.grade}`}>{g.grade}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!data?.grades?.length && <div className="empty-state">No grades available yet.</div>}
    </div>
  </>;
}

/* ── Academic transcript ───────────────────────────────────────── */
function TranscriptPage({ user, notify }) {
  const isStudent = user.role === 'student';
  const [numberDraft, setNumberDraft] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const path = isStudent
    ? '/transcript'
    : (studentNumber ? `/transcript?studentNumber=${encodeURIComponent(studentNumber)}` : null);
  const { data, loading, error, reload } = useLoad(path, [path]);
  const [busy, setBusy] = useState(false);
  const t = data && Array.isArray(data.terms) ? data : null;

  async function handleDownload() {
    setBusy(true);
    try {
      const res = await api('/transcript/download', jsonBody({}));
      notify(res.message || 'Transcript ready.');
      window.print();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(false); }
  }

  return <>
    <div className="page-intro no-print">
      <div>
        <h2>{isStudent ? 'My transcript' : 'Official transcript'}</h2>
        <p className="muted">
          {isStudent
            ? 'Your academic record by semester. Use Download / Print and choose “Save as PDF”. It is stamped Official once your transcript request is completed.'
            : 'Enter a student number to generate that student’s official academic transcript.'}
        </p>
      </div>
      {t && (
        <button className="button primary" disabled={busy} onClick={handleDownload}>
          {busy ? 'Preparing…' : 'Download / Print'}
        </button>
      )}
    </div>
    {!isStudent && (
      <form className="search-form no-print" onSubmit={(e) => { e.preventDefault(); setStudentNumber(numberDraft.trim()); }}>
        <input placeholder="Student number, e.g. MTU-STU-0001" value={numberDraft} onChange={(e) => setNumberDraft(e.target.value)} />
        <button className="button secondary" type="submit">Open transcript</button>
      </form>
    )}
    {!isStudent && !studentNumber && <div className="empty-state no-print">Enter a student number to open a transcript.</div>}
    <ErrorMessage message={error} retry={reload} />
    {loading && <Loading />}
    {t && (
      <div className="transcript printable">
        <div className="transcript-head">
          <div className="transcript-brand">
            <span className="brand-mark">MTU</span>
            <div>
              <strong>Mizan-Tepi University</strong>
              <small>Office of the Registrar</small>
            </div>
          </div>
          <div className="transcript-title">
            <h2>{data.official ? 'Official Academic Transcript' : 'Unofficial Academic Transcript'}</h2>
            <small>Issued {new Date(data.issuedAt).toLocaleDateString()}</small>
          </div>
        </div>

        <div className="transcript-identity">
          <Avatar photo={t.student.photo} name={t.student.name} className="transcript-avatar" />
          <dl>
            <div><dt>Student</dt><dd>{t.student.name}</dd></div>
            <div><dt>Student number</dt><dd>{t.student.student_number}</dd></div>
            <div><dt>Program</dt><dd>{t.student.program || '—'}</dd></div>
            <div><dt>Year</dt><dd>{yearLevelLabel(t.student.year_level)}</dd></div>
          </dl>
        </div>

        {!t.terms.length && <div className="empty-state">No coursework has been recorded yet.</div>}
        {t.terms.map((term) => (
          <div className="transcript-term" key={term.semester}>
            <h3><span>{term.semester}</span><span>Term GPA {term.gpa === null ? '—' : term.gpa.toFixed(2)}</span></h3>
            <table>
              <thead>
                <tr><th>Course</th><th>Title</th><th className="num">Credits</th><th className="num">Score</th><th className="num">Grade</th></tr>
              </thead>
              <tbody>
                {term.courses.map((c) => (
                  <tr key={`${term.semester}-${c.course_code}`}>
                    <td><strong className="code">{c.course_code}</strong></td>
                    <td>{c.title}</td>
                    <td className="num">{c.credits}</td>
                    <td className="num">{c.score === null ? '—' : `${c.score}%`}</td>
                    <td className="num">
                      {c.grade
                        ? <span className={`grade-badge grade-${c.grade}`}>{c.grade}</span>
                        : <span className="status info">In progress</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="transcript-term-foot">
              <span>Credits earned <strong>{term.credits}</strong></span>
              <span>Term GPA <strong>{term.gpa === null ? '—' : term.gpa.toFixed(2)}</strong></span>
            </p>
          </div>
        ))}

        {t.terms.length > 0 && (
          <div className="transcript-summary">
            <div><span className="eyebrow">CUMULATIVE GPA</span><strong>{t.summary.gpa.toFixed(2)}</strong><small>out of 4.00</small></div>
            <div><span className="eyebrow">CREDITS EARNED</span><strong>{t.summary.totalCredits}</strong><small>across {t.summary.terms} term{t.summary.terms === 1 ? '' : 's'}</small></div>
            <div><span className="eyebrow">STANDING</span><strong className="transcript-standing">{t.summary.standing}</strong></div>
          </div>
        )}

        <div className="transcript-foot">
          <div className="transcript-stamp">
            <span className={data.official ? 'transcript-official' : 'transcript-unofficial'}>
              {data.official ? 'Official' : 'Unofficial'}
            </span>
            <p className="muted">
              {data.official
                ? 'Released by the Office of the Registrar. Verify authenticity with the QR code.'
                : 'Unofficial copy. Send a “Transcript request” from Student requests to obtain the official document.'}
            </p>
          </div>
          <div className="transcript-qr">
            <QrMark value={data.qrPayload} />
            <small>Scan to verify</small>
          </div>
        </div>
      </div>
    )}
  </>;
}

/* ── Letters & certificates ────────────────────────────────────── */
const DOCUMENT_OPTIONS = [
  { key: 'enrollment-letter', label: 'Enrollment letter', hint: 'Confirms you are a registered student this semester.' },
  { key: 'certificate', label: 'Certificate of enrollment', hint: 'Formal certificate of your enrolment and programme.' }
];

function DocumentPage({ user, notify }) {
  const isStudent = user.role === 'student';
  const [type, setType] = useState('enrollment-letter');
  const [numberDraft, setNumberDraft] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const path = isStudent
    ? `/document?type=${type}`
    : (studentNumber ? `/document?type=${type}&studentNumber=${encodeURIComponent(studentNumber)}` : null);
  const { data, loading, error, reload } = useLoad(path, [path]);
  const [busy, setBusy] = useState(false);
  const doc = data && Array.isArray(data.paragraphs) ? data : null;

  async function handleDownload() {
    setBusy(true);
    try {
      const res = await api('/document/download', jsonBody({ type }));
      notify(res.message || 'Document ready.');
      window.print();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(false); }
  }

  return <>
    <div className="page-intro no-print">
      <div>
        <h2>{isStudent ? 'Letters & certificates' : 'Official documents'}</h2>
        <p className="muted">
          {isStudent
            ? 'Request an enrollment letter or certificate, then Download / Print to save the official document as a PDF. It is stamped Official once the matching request is completed.'
            : 'Enter a student number to generate that student’s enrollment letter or certificate.'}
        </p>
      </div>
      {doc && (
        <button className="button primary" disabled={busy} onClick={handleDownload}>
          {busy ? 'Preparing…' : 'Download / Print'}
        </button>
      )}
    </div>

    <div className="doc-toolbar no-print">
      <div className="doc-types">
        {DOCUMENT_OPTIONS.map((option) => (
          <button type="button" key={option.key}
            className={`doc-type${type === option.key ? ' active' : ''}`}
            onClick={() => setType(option.key)}>
            <strong>{option.label}</strong>
            <small>{option.hint}</small>
          </button>
        ))}
      </div>
      {!isStudent && (
        <form className="search-form" onSubmit={(e) => { e.preventDefault(); setStudentNumber(numberDraft.trim()); }}>
          <input placeholder="Student number, e.g. MTU-STU-0001" value={numberDraft} onChange={(e) => setNumberDraft(e.target.value)} />
          <button className="button secondary" type="submit">Open document</button>
        </form>
      )}
    </div>
    {!isStudent && !studentNumber && <div className="empty-state no-print">Enter a student number to open a document.</div>}
    <ErrorMessage message={error} retry={reload} />
    {loading && <Loading />}

    {doc && (
      <div className="transcript printable document-sheet">
        <div className="transcript-head">
          <div className="transcript-brand">
            <span className="brand-mark">MTU</span>
            <div>
              <strong>Mizan-Tepi University</strong>
              <small>Office of the Registrar</small>
            </div>
          </div>
          <div className="transcript-title">
            <h2>{doc.label}</h2>
            <small>Ref {doc.reference} · {new Date(doc.issuedAt).toLocaleDateString()}</small>
          </div>
        </div>

        <div className="transcript-identity">
          <Avatar photo={doc.student.photo} name={doc.student.name} className="transcript-avatar" />
          <dl>
            <div><dt>Student</dt><dd>{doc.student.name}</dd></div>
            <div><dt>Student number</dt><dd>{doc.student.student_number}</dd></div>
            <div><dt>Program</dt><dd>{doc.student.program || '—'}</dd></div>
            <div><dt>Year</dt><dd>{yearLevelLabel(doc.student.year_level)}</dd></div>
          </dl>
        </div>

        <div className="letter-body">
          <h3>{doc.heading}</h3>
          {doc.paragraphs.map((line, index) => <p key={index}>{line}</p>)}
        </div>

        {doc.enrollment.semester && doc.enrollment.courses.length > 0 && (
          <div className="transcript-term">
            <h3><span>Registered courses — {doc.enrollment.semester}</span><span>{doc.enrollment.credits} credit hours</span></h3>
            <table>
              <thead><tr><th>Course</th><th>Title</th><th className="num">Credits</th></tr></thead>
              <tbody>
                {doc.enrollment.courses.map((course) => (
                  <tr key={course.course_code}>
                    <td><strong className="code">{course.course_code}</strong></td>
                    <td>{course.title}</td>
                    <td className="num">{course.credits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="transcript-foot">
          <div className="transcript-stamp">
            <span className={doc.official ? 'transcript-official' : 'transcript-unofficial'}>
              {doc.official ? 'Official' : 'Unofficial'}
            </span>
            <p className="muted">
              {doc.official
                ? `Issued by ${doc.signatory?.office || 'the Office of the Registrar'}${doc.signatory?.name ? ` — ${doc.signatory.name}` : ''}.`
                : `Unofficial copy. Send a “${doc.label}” request from Student requests to obtain the official document.`}
            </p>
          </div>
          <div className="transcript-qr">
            <QrMark value={doc.qrPayload} />
            <small>Scan to verify</small>
          </div>
        </div>
      </div>
    )}
  </>;
}

/* ── Fees & payments ───────────────────────────────────────────── */
function FeesPage({ user, notify }) {
  const { data, loading, error, reload } = useLoad('/fees');
  const [amounts, setAmounts] = useState({});
  const [busy, setBusy] = useState(null);

  async function pay(invoice) {
    const amount = Number(amounts[invoice.id] || invoice.balance);
    setBusy(invoice.id);
    try {
      await api(`/fees/${invoice.id}/pay`, jsonBody({ amount }));
      notify('Payment recorded successfully.');
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  if (loading) return <Loading />;
  const total = (data?.invoices || []).reduce((s, inv) => s + Number(inv.balance), 0);

  return <>
    <div className="balance-banner">
      <div>
        <span className="eyebrow light">TOTAL OUTSTANDING BALANCE</span>
        <strong>${total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
        <span>Across {data?.invoices?.length || 0} invoice{data?.invoices?.length !== 1 ? 's' : ''}</span>
      </div>
      <Icon name="fees" size={36} />
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{user.role === 'student' ? 'Invoice' : 'Student / invoice'}</th>
            <th>Due date</th><th>Amount</th><th>Balance</th><th>Status</th>
            {user.role !== 'registrar' && <th>Action</th>}
          </tr>
        </thead>
        <tbody>
          {data?.invoices?.map((inv) => (
            <tr key={inv.id}>
              <td>
                <strong>{user.role === 'student' ? inv.description : inv.student_name}</strong>
                <span className="subcell">{user.role === 'student' ? 'Fall 2026' : `${inv.student_number} · ${inv.description}`}</span>
              </td>
              <td>{new Date(`${inv.due_date}T00:00:00`).toLocaleDateString()}</td>
              <td>${Number(inv.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
              <td><strong>${Number(inv.balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></td>
              <td><span className={`status ${inv.status === 'paid' ? 'cleared' : inv.status === 'partial' ? 'pending' : 'hold'}`}>{inv.status}</span></td>
              {user.role !== 'registrar' && (
                <td>
                  {Number(inv.balance) > 0 && (
                    <div className="payment-action">
                      <input aria-label={`Payment for ${inv.description}`} type="number" min="0.01" max={inv.balance}
                        step="0.01" placeholder={String(inv.balance)} value={amounts[inv.id] || ''}
                        onChange={(e) => setAmounts({ ...amounts, [inv.id]: e.target.value })} />
                      <button className="button small primary" disabled={busy === inv.id} onClick={() => pay(inv)}>
                        {busy === inv.id ? 'Saving…' : user.role === 'student' ? 'Pay' : 'Record'}
                      </button>
                    </div>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!data?.invoices?.length && <div className="empty-state">No fee invoices found.</div>}
    </div>
    <p className="footnote">⚠ This portal records demo payments only. Connect a verified payment provider before accepting real transactions.</p>
  </>;
}

function AcademicCalendarPage({ notify }) {
  const years = useLoad('/calendar/years');
  const terms = useLoad('/calendar/terms');
  const [yearForm, setYearForm] = useState({ name: '', startDate: '', endDate: '', isCurrent: false });
  const [termForm, setTermForm] = useState({
    academicYearId: '', name: '', termCode: '', startDate: '', endDate: '',
    registrationStart: '', registrationEnd: '', addDropEnd: '', withdrawalEnd: '',
    gradeSubmissionEnd: '', isCurrent: false
  });
  const [editingYearId, setEditingYearId] = useState(null);
  const [editingTermId, setEditingTermId] = useState(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!termForm.academicYearId && years.data?.years?.length) {
      const current = years.data.years.find((year) => year.is_current) || years.data.years[0];
      setTermForm((form) => ({ ...form, academicYearId: String(current.id) }));
    }
  }, [years.data, termForm.academicYearId]);

  async function createYear(event) {
    event.preventDefault();
    setBusy('year');
    try {
      const path = editingYearId ? `/calendar/years/${editingYearId}` : '/calendar/years';
      await api(path, jsonBody(yearForm, editingYearId ? 'PATCH' : 'POST'));
      notify(editingYearId ? 'Academic year updated.' : 'Academic year created.');
      setEditingYearId(null);
      setYearForm({ name: '', startDate: '', endDate: '', isCurrent: false });
      await years.reload();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function createTerm(event) {
    event.preventDefault();
    setBusy('term');
    try {
      const path = editingTermId ? `/calendar/terms/${editingTermId}` : '/calendar/terms';
      await api(path, jsonBody({
        ...termForm,
        academicYearId: Number(termForm.academicYearId),
        registrationStart: termForm.registrationStart || null,
        registrationEnd: termForm.registrationEnd || null,
        addDropEnd: termForm.addDropEnd || null,
        withdrawalEnd: termForm.withdrawalEnd || null,
        gradeSubmissionEnd: termForm.gradeSubmissionEnd || null
      }, editingTermId ? 'PATCH' : 'POST'));
      notify(editingTermId
        ? (termForm.isCurrent ? 'Term updated and activated.' : 'Term updated.')
        : (termForm.isCurrent ? 'Term created and activated.' : 'Term created.'));
      setEditingTermId(null);
      setTermForm((form) => ({
        ...form, name: '', termCode: '', startDate: '', endDate: '',
        registrationStart: '', registrationEnd: '', addDropEnd: '',
        withdrawalEnd: '', gradeSubmissionEnd: '', isCurrent: false
      }));
      await Promise.all([terms.reload(), years.reload()]);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function activateTerm(term) {
    setBusy(String(term.id));
    try {
      await api(`/calendar/terms/${term.id}/activate`, jsonBody({}));
      notify(`${term.name} activated as the current term.`);
      await Promise.all([terms.reload(), years.reload()]);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  return <>
    <div className="page-intro">
      <div>
        <h2>Academic calendar</h2>
        <p className="muted">Create academic years and terms, set registration deadlines, and choose the current active term.</p>
      </div>
      <span className="count-pill">{terms.data?.terms?.filter((term) => term.is_current).length || 0} active term</span>
    </div>
    <ErrorMessage message={years.error || terms.error} retry={() => Promise.all([years.reload(), terms.reload()])} />
    <div className="section-block">
      <div className="section-heading">
        <div><h2>Academic years</h2><p className="muted">Create the year that contains your terms.</p></div>
      </div>
      <form className="workflow-form" onSubmit={createYear}>
        <div className="workflow-fields">
          <label>Academic year name<input required maxLength={40} placeholder="2026/2027" value={yearForm.name} onChange={(event) => setYearForm({ ...yearForm, name: event.target.value })} /></label>
          <label>Start date<input required type="date" value={yearForm.startDate} onChange={(event) => setYearForm({ ...yearForm, startDate: event.target.value })} /></label>
          <label>End date<input required type="date" value={yearForm.endDate} onChange={(event) => setYearForm({ ...yearForm, endDate: event.target.value })} /></label>
          <label className="checkbox-label"><input type="checkbox" checked={yearForm.isCurrent} onChange={(event) => setYearForm({ ...yearForm, isCurrent: event.target.checked })} />Set as current academic year</label>
        </div>
        <div className="course-actions">
          <button className="button primary" disabled={busy === 'year'}>{busy === 'year' ? 'Saving…' : editingYearId ? 'Save academic year' : 'Create academic year'}</button>
          {editingYearId && <button type="button" className="button secondary" onClick={cancelYearEdit}>Cancel edit</button>}
        </div>
      </form>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Academic year</th><th>Dates</th><th>Status</th><th /></tr></thead>
          <tbody>{(years.data?.years || []).map((year) => (
            <tr key={year.id}>
              <td><strong>{year.name}</strong></td>
              <td>{new Date(`${year.start_date.slice(0, 10)}T00:00:00`).toLocaleDateString()} – {new Date(`${year.end_date.slice(0, 10)}T00:00:00`).toLocaleDateString()}</td>
              <td><span className={`status ${year.is_current ? 'cleared' : 'info'}`}>{year.is_current ? 'Current' : 'Scheduled'}</span></td>
              <td className="right"><button className="button small secondary" onClick={() => editYear(year)}>Edit</button></td>
            </tr>
          ))}</tbody>
        </table>
        {!years.data?.years?.length && <div className="empty-state">No academic years created yet.</div>}
      </div>
    </div>
    <div className="section-block">
      <div className="section-heading">
        <div><h2>Create a term</h2><p className="muted">Set the term dates and optional registration, add/drop, withdrawal, and grade deadlines.</p></div>
      </div>
      {!years.data?.years?.length ? <div className="empty-state">Create an academic year before adding terms.</div> : (
        <form className="workflow-form" onSubmit={createTerm}>
          <p className="muted">Registration may open before the term, and grade submission may be due after it. Add/drop and withdrawal deadlines must be within the term; deadlines must be chronological.</p>
          <div className="workflow-fields">
            <label>Academic year<select required value={termForm.academicYearId} onChange={(event) => setTermForm({ ...termForm, academicYearId: event.target.value })}>
              {(years.data?.years || []).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
            </select></label>
            <label>Term name<input required maxLength={40} placeholder="Fall 2026" value={termForm.name} onChange={(event) => setTermForm({ ...termForm, name: event.target.value })} /></label>
            <label>Term code<input required maxLength={32} placeholder="Fall" value={termForm.termCode} onChange={(event) => setTermForm({ ...termForm, termCode: event.target.value })} /></label>
            <label>Term starts<input required type="date" value={termForm.startDate} onChange={(event) => setTermForm({ ...termForm, startDate: event.target.value })} /></label>
            <label>Term ends<input required type="date" value={termForm.endDate} onChange={(event) => setTermForm({ ...termForm, endDate: event.target.value })} /></label>
            <label>Registration opens<input type="date" value={termForm.registrationStart} onChange={(event) => setTermForm({ ...termForm, registrationStart: event.target.value })} /></label>
            <label>Registration closes<input type="date" value={termForm.registrationEnd} onChange={(event) => setTermForm({ ...termForm, registrationEnd: event.target.value })} /></label>
            <label>Add/drop deadline<input type="date" value={termForm.addDropEnd} onChange={(event) => setTermForm({ ...termForm, addDropEnd: event.target.value })} /></label>
            <label>Withdrawal deadline<input type="date" value={termForm.withdrawalEnd} onChange={(event) => setTermForm({ ...termForm, withdrawalEnd: event.target.value })} /></label>
            <label>Grade submission deadline<input type="date" value={termForm.gradeSubmissionEnd} onChange={(event) => setTermForm({ ...termForm, gradeSubmissionEnd: event.target.value })} /></label>
            <label className="checkbox-label"><input type="checkbox" checked={termForm.isCurrent} onChange={(event) => setTermForm({ ...termForm, isCurrent: event.target.checked })} />Activate this term when created</label>
          </div>
          <div className="course-actions">
            <button className="button primary" disabled={busy === 'term'}>{busy === 'term' ? 'Saving…' : editingTermId ? 'Save term' : 'Create term'}</button>
            {editingTermId && <button type="button" className="button secondary" onClick={cancelTermEdit}>Cancel edit</button>}
          </div>
        </form>
      )}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Term</th><th>Academic year</th><th>Dates</th><th>Registration</th><th>Status</th><th /></tr></thead>
          <tbody>{(terms.data?.terms || []).map((term) => (
            <tr key={term.id}>
              <td><strong>{term.name}</strong><span className="subcell">{term.term_code}</span></td>
              <td>{term.academic_year_name}</td>
              <td>{new Date(`${term.start_date.slice(0, 10)}T00:00:00`).toLocaleDateString()} – {new Date(`${term.end_date.slice(0, 10)}T00:00:00`).toLocaleDateString()}</td>
              <td>{term.registration_start ? new Date(`${term.registration_start.slice(0, 10)}T00:00:00`).toLocaleDateString() : '—'} – {term.registration_end ? new Date(`${term.registration_end.slice(0, 10)}T00:00:00`).toLocaleDateString() : '—'}</td>
              <td><span className={`status ${term.is_current ? 'cleared' : 'info'}`}>{term.is_current ? 'Active' : 'Inactive'}</span></td>
              <td className="right">
                <button className="button small secondary" onClick={() => editTerm(term)}>Edit</button>
                {!term.is_current && <button className="button small secondary" disabled={busy === String(term.id)} onClick={() => activateTerm(term)}>{busy === String(term.id) ? 'Activating…' : 'Activate'}</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
        {!terms.data?.terms?.length && <div className="empty-state">No terms created yet.</div>}
      </div>
    </div>
  </>;
}

/* ── Attendance ────────────────────────────────────────────────── */
function AttendancePage() {
  const { data, loading, error, reload } = useLoad('/attendance');
  if (loading) return <Loading />;
  const total = data?.records?.length || 0;
  const attended = data?.records?.filter((r) => ['present', 'late', 'excused'].includes(r.status)).length || 0;
  return <>
    <div className="attendance-summary">
      <div>
        <span className="eyebrow">ATTENDANCE RATE</span>
        <strong>{total ? `${Math.round(attended / total * 100)}%` : '—'}</strong>
        <small>Present, late, or excused</small>
      </div>
      <div>
        <span className="eyebrow">CLASS MEETINGS RECORDED</span>
        <strong>{total}</strong>
        <small>Across your enrolled sections</small>
      </div>
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="table-wrap">
      <table>
        <thead><tr><th>Date</th><th>Course</th><th>Status</th></tr></thead>
        <tbody>
          {data?.records?.map((r, i) => (
            <tr key={`${r.course_code}-${r.class_date}-${i}`}>
              <td>{new Date(`${r.class_date}T00:00:00`).toLocaleDateString()}</td>
              <td><strong className="code">{r.course_code}</strong><span className="subcell">{r.title}</span></td>
              <td><span className={`status ${r.status === 'present' ? 'cleared' : r.status === 'absent' ? 'hold' : 'pending'}`}>{r.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!total && <div className="empty-state">No attendance records found. Records appear after your instructor takes attendance.</div>}
    </div>
  </>;
}

/* ── Clearance tracker ─────────────────────────────────────────── */
function ClearancePage({ user, notify }) {
  const { data, loading, error, reload } = useLoad('/clearance');
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(null);

  async function update(item) {
    const draft = drafts[item.id] || { status: item.status, note: item.note || '' };
    setBusy(item.id);
    try {
      await api(`/clearance/${item.id}`, { method: 'PUT', body: JSON.stringify(draft) });
      notify('Clearance status updated.');
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  if (loading) return <Loading />;
  const items = data?.clearances || [];
  const cleared = items.filter((item) => item.status === 'cleared').length;
  const editable = ['registrar', 'finance', 'department_head', 'library', 'dormitory', 'laboratory_property'].includes(user.role);

  return <>
    <div className="clearance-progress">
      <div>
        <div>
          <span className="eyebrow">{user.role === 'student' ? 'YOUR CLEARANCE PROGRESS' : 'OFFICE CLEARANCE QUEUE'}</span>
          <strong>
            {user.role === 'student'
              ? `${cleared} of ${items.length} offices cleared`
              : `${items.filter((i) => i.status !== 'cleared').length} records need attention`}
          </strong>
        </div>
        {user.role === 'student' && <span>{items.length ? Math.round(cleared / items.length * 100) : 0}%</span>}
      </div>
      {user.role === 'student' && (
        <div className="progress-track">
          <span style={{ width: `${items.length ? cleared / items.length * 100 : 0}%` }} />
        </div>
      )}
      <p>{user.role === 'student'
        ? 'Library, finance, dormitory, laboratory, and department must clear all obligations before graduation or withdrawal.'
        : 'Update the status for each student after verifying their obligations with your office.'}
      </p>
    </div>
    <ErrorMessage message={error} retry={reload} />
    <div className="clearance-list">
      {items.map((item) => {
        const draft = drafts[item.id] || { status: item.status, note: item.note || '' };
        return (
          <div className="clearance-row" key={item.id}>
            <div className="office-icon"><Icon name="clearance" /></div>
            <div className="clearance-office">
              <strong>{item.office[0].toUpperCase() + item.office.slice(1)} office</strong>
              <small>{item.student_name ? `${item.student_name} · ${item.student_number}` : item.note || 'No additional note'}</small>
            </div>
            {editable
              ? <>
                  <select aria-label={`Status for ${item.office}`} value={draft.status}
                    onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, status: e.target.value } })}>
                    <option value="pending">Pending</option>
                    <option value="cleared">Cleared</option>
                    <option value="hold">Hold</option>
                  </select>
                  <input className="clearance-note" aria-label={`Note for ${item.office}`}
                    placeholder="Office note…" value={draft.note}
                    onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, note: e.target.value } })} />
                  <button className="button small secondary" disabled={busy === item.id} onClick={() => update(item)}>
                    {busy === item.id ? 'Saving…' : 'Save'}
                  </button>
                </>
              : <span className={`status ${item.status === 'cleared' ? 'cleared' : item.status === 'hold' ? 'hold' : 'pending'}`}>
                  {item.status}
                </span>}
          </div>
        );
      })}
      {!items.length && <div className="empty-state">No clearance records found.</div>}
    </div>
  </>;
}

/* ── Student directory ─────────────────────────────────────────── */
function StudentsPage() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const { data, loading, error, reload } = useLoad(`/students?search=${encodeURIComponent(query)}`, [query]);
  const detail = useLoad(selectedId ? `/students/${selectedId}` : null, [selectedId]);
  const record = detail.data;

  return <>
    <div className="page-intro">
      <div><h2>Student directory</h2><p className="muted">Search student identities, programs, and academic records. Open a student to see their full record.</p></div>
      <form className="search-form" onSubmit={(e) => { e.preventDefault(); setQuery(search); }}>
        <input placeholder="Name, number, or program…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="button secondary" type="submit">Search</button>
      </form>
    </div>
    {loading ? <Loading /> : <>
      <ErrorMessage message={error} retry={reload} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Student</th><th>Student number</th><th>Program</th><th>Year</th><th /></tr></thead>
          <tbody>
            {data?.students?.map((s) => (
              <tr key={s.id} className={selectedId === s.id ? 'row-selected' : undefined}>
                <td>
                  <div className="student-cell">
                    <Avatar photo={s.photo} name={s.name} />
                    <span><strong>{s.name}</strong><small>{s.email}</small></span>
                  </div>
                </td>
                <td className="code">{s.student_number}</td>
                <td>{s.program}</td>
                <td>{yearLevelLabel(s.year_level)}</td>
                <td className="right">
                  <button className="button small secondary" onClick={() => setSelectedId(selectedId === s.id ? null : s.id)}>
                    {selectedId === s.id ? 'Close' : 'Open record'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data?.students?.length && <div className="empty-state">No student records match this search.</div>}
      </div>
    </>}
    {selectedId && (
      <div className="section-block">
        <ErrorMessage message={detail.error} retry={detail.reload} />
        {detail.loading && <Loading />}
        {record && <>
          <div className="profile-card">
            <div className="profile-header">
              <Avatar photo={record.student.photo} name={record.student.name} className="profile-avatar" />
              <div className="profile-header-info">
                <span className="eyebrow">STUDENT RECORD</span>
                <h2>{record.student.name}</h2>
                <p className="muted">{record.student.email} · {record.student.student_number}</p>
                <div className="profile-header-actions">
                  <span className="role-badge">{record.student.program} · {yearLevelLabel(record.student.year_level)}</span>
                  <button className="button small secondary" onClick={() => setSelectedId(null)}>Close record</button>
                </div>
              </div>
            </div>
            <div className="profile-details">
              {[
                ['Student number', record.student.student_number],
                ['Program of study', record.student.program],
                ['Year of study', yearLevelLabel(record.student.year_level)],
                ['Outstanding fees', record.outstandingFees > 0 ? `ETB ${record.outstandingFees.toLocaleString()}` : 'None'],
                ['Attendance', record.attendance.percentage === null ? 'No records' : `${record.attendance.percentage}% (${record.attendance.meetings} meetings)`],
                ['Active holds', String(record.holds.filter((h) => h.active).length)],
                ['Member since', record.student.member_since ? new Date(record.student.member_since).toLocaleDateString() : '—']
              ].map(([label, value]) => (
                <div className="profile-detail-item" key={label}><small>{label}</small><strong>{value}</strong></div>
              ))}
            </div>
          </div>

          <div className="section-heading"><div><h2>Courses</h2><p className="muted">Enrolled and completed courses with grades.</p></div></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Course</th><th>Title</th><th>Credits</th><th>Semester</th><th>Status</th><th>Grade</th></tr></thead>
              <tbody>
                {record.enrollments.map((e, i) => (
                  <tr key={`${e.course_code}-${e.semester}-${i}`}>
                    <td className="code">{e.course_code}</td>
                    <td>{e.title}</td>
                    <td>{e.credits}</td>
                    <td>{e.semester}</td>
                    <td><span className={`status ${e.status === 'completed' ? 'cleared' : e.status === 'dropped' ? 'hold' : 'info'}`}>{e.status}</span></td>
                    <td>{e.grade || (e.grade_score === null || e.grade_score === undefined ? '—' : e.grade_score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!record.enrollments.length && <div className="empty-state">No course registrations yet.</div>}
          </div>

          <div className="section-heading"><div><h2>Registration holds</h2><p className="muted">Holds block new course registration until they are cleared.</p></div></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Type</th><th>Reason</th><th>Status</th><th>Raised</th></tr></thead>
              <tbody>
                {record.holds.map((h, i) => (
                  <tr key={i}>
                    <td>{h.hold_type}</td>
                    <td>{h.reason}</td>
                    <td><span className={`status ${h.active ? 'hold' : 'cleared'}`}>{h.active ? 'active' : 'cleared'}</span></td>
                    <td>{h.created_at ? new Date(h.created_at).toLocaleDateString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!record.holds.length && <div className="empty-state">No holds on this student.</div>}
          </div>

          <div className="section-heading"><div><h2>Clearance</h2><p className="muted">Office sign-offs for final clearance and graduation.</p></div></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Office</th><th>Status</th><th>Note</th></tr></thead>
              <tbody>
                {record.clearances.map((c, i) => (
                  <tr key={i}>
                    <td>{c.office}</td>
                    <td><span className={`status ${c.status === 'cleared' ? 'cleared' : 'pending'}`}>{c.status}</span></td>
                    <td>{c.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!record.clearances.length && <div className="empty-state">No clearance tasks recorded.</div>}
          </div>
        </>}
      </div>
    )}
  </>;
}

/* ── Class entry scanner (wall device) ─────────────────────────── */
function AttendanceKioskPage({ user, onNavigate }) {
  const { data, loading, error, reload } = useLoad('/attendance/kiosk');
  const [selected, setSelected] = useState('');
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState([]);
  const inputRef = useRef(null);

  const sessions = data?.sessions || [];
  // A row is either an open attendance session (keyed by session id) or a class
  // that can still be scanned before the instructor starts (keyed by section id).
  const rowKey = (s) => (s.id != null ? s.id : s.section_id);

  // Keep a valid class selected; auto-pick when only one class is scanning.
  useEffect(() => {
    if (!sessions.length) { if (selected) setSelected(''); return; }
    if (!sessions.some((s) => String(rowKey(s)) === selected)) setSelected(String(rowKey(sessions[0])));
  }, [data, selected]);

  // Refresh counts and pick up classes that have closed.
  useEffect(() => {
    const timer = setInterval(() => { reload(); }, 8000);
    return () => clearInterval(timer);
  }, [reload]);

  // Behave like a wall device: keep the scan box focused and ready.
  useEffect(() => { inputRef.current?.focus(); }, [selected, result]);

  const session = sessions.find((s) => String(rowKey(s)) === String(selected)) || null;

  async function submitScan(event) {
    event.preventDefault();
    const value = code.trim();
    if (!value || !session) return;
    setBusy(true);
    try {
      const res = await api('/attendance/kiosk/scan', jsonBody({
        sessionId: session?.id || null,
        sectionId: session?.section_id || null,
        code: value
      }));
      setResult(res);
      setLog((rows) => [{ ...res, at: new Date() }, ...rows].slice(0, 12));
      setCode('');
      await reload();
    } catch (err) {
      setResult({ error: err.message });
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading />;
  return <>
    <div className="page-intro">
      <div>
        <h2>Class entry scanner</h2>
        <p className="muted">This wall scanner is always active. Students scan their digital ID on the way into class — the exact entry time is recorded, and the instructor&apos;s attendance is filled in automatically.</p>
      </div>
      {session && <span className="count-pill">{session.scanned_count} / {session.enrolled_count} scanned</span>}
    </div>
    <ErrorMessage message={error} retry={reload} />

    {!sessions.length ? (
      <div className="kiosk-idle">
        <div className="kiosk-idle-icon"><Icon name="attendance-kiosk" size={34} /></div>
        <h3>No classes are available to scan yet</h3>
        <p className="muted">
          Once sections are scheduled, this scanner stays active. Pick the class you are entering and scan your digital ID.
        </p>
        {user?.role === 'instructor' && onNavigate && (
          <button className="button primary" onClick={() => onNavigate('classes')}>Go to My classes</button>
        )}
      </div>
    ) : <>
      <div className="kiosk-session-bar">
        <label htmlFor="kiosk-session">Class taking attendance</label>
        <select id="kiosk-session" value={selected} onChange={(e) => { setSelected(e.target.value); setResult(null); }}>
          {sessions.map((s) => (
            <option value={rowKey(s)} key={rowKey(s)}>
              {s.course_code} · Section {s.section_code} · {s.room}{s.entryType === 'pre-session' ? ' (not started yet)' : ''}
            </option>
          ))}
        </select>
        {session && (
          <div className="kiosk-session-meta">
            <span>{session.day_of_week} {session.start_time}–{session.end_time}</span>
            <span>Instructor: {session.instructor_name || 'TBA'}</span>
            {session.started_at
              ? <span>Attendance opened {new Date(session.started_at).toLocaleTimeString()} · late after {session.late_after_minutes} min</span>
              : <span>Attendance not started yet — your entry time is recorded now</span>}
            <span>{session.scanned_count} of {session.enrolled_count} students scanned today</span>
          </div>
        )}
      </div>

      <form className="kiosk-scanner" onSubmit={submitScan}>
        <label htmlFor="kiosk-code">Scan your digital ID</label>
        <p className="muted">Point the card at the scanner, or type your card number (for example MTU-STU-0001).</p>
        <div className="kiosk-scan-row">
          <input id="kiosk-code" ref={inputRef} value={code} autoComplete="off"
            placeholder="Waiting for a card scan…" disabled={busy}
            onChange={(e) => setCode(e.target.value)} />
          <button className="button primary" type="submit" disabled={busy || !code.trim()}>
            {busy ? 'Checking…' : 'Record scan'}
          </button>
        </div>
      </form>

      {result && (result.error ? (
        <div className="kiosk-result error" role="alert">
          <strong>Not recorded</strong>
          <span>{result.error}</span>
        </div>
      ) : (
        <div className={`kiosk-result ${result.status === 'present' ? 'ok' : result.status === 'late' ? 'late' : 'ok'}`} role="status">
          <Avatar photo={result.student?.photo} name={result.student?.name} className="kiosk-avatar" />
          <div className="kiosk-result-info">
            <strong>{result.student?.name}</strong>
            <span>{result.student?.student_number} · {result.course}</span>
          </div>
          <span className={`status ${result.status === 'present' ? 'cleared' : result.status === 'late' ? 'pending' : 'info'}`}>
            {result.status || 'recorded'}
          </span>
        </div>
      ))}

      {log.length > 0 && (
        <div className="section-block">
          <div className="section-heading">
            <div><h2>Recent scans</h2><p className="muted">Latest card scans for this class.</p></div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Student</th><th>Student number</th><th>Status</th><th>Time</th></tr></thead>
              <tbody>
                {log.map((row, i) => (
                  <tr key={`${row.student?.student_number}-${i}`}>
                    <td><strong>{row.student?.name}</strong></td>
                    <td className="code">{row.student?.student_number}</td>
                    <td><span className={`status ${row.status === 'present' ? 'cleared' : row.status === 'late' ? 'pending' : 'info'}`}>{row.status || 'recorded'}</span></td>
                    <td>{row.at.toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>}
  </>;
}

/* ── Instructor class management ───────────────────────────────── */
function InstructorPage({ notify, onNavigate }) {
  const { data, loading, error, reload } = useLoad('/instructor/sections');
  const [selected, setSelected] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const roster = useLoad(selected ? `/instructor/sections/${selected}/roster?date=${date}` : null, [selected, date]);
  const [records, setRecords] = useState({});
  const [busy, setBusy] = useState(null);

  useEffect(() => { if (data?.sections?.length && !selected) setSelected(String(data.sections[0].section_id)); }, [data, selected]);
  useEffect(() => { setRecords({}); }, [selected, date]);

  const students = roster.data?.students || [];
  const session = roster.data?.session || null;
  const sessionOpen = session?.status === 'open';

  // While attendance is active, poll so scanned students appear on the roster live.
  useEffect(() => {
    if (!sessionOpen) return undefined;
    const timer = setInterval(() => { roster.reload(); }, 6000);
    return () => clearInterval(timer);
  }, [sessionOpen, roster.reload]);

  const statusFor = (s) => records[s.enrollment_id]?.status || s.attendance_status || 'present';
  const tally = students.reduce((acc, s) => {
    const status = records[s.enrollment_id]?.status || s.attendance_status || null;
    if (status === 'present') acc.present += 1;
    else if (status === 'late') acc.late += 1;
    else if (status === 'excused') acc.excused += 1;
    else if (status === 'absent') acc.absent += 1;
    else acc.pending += 1;
    return acc;
  }, { present: 0, late: 0, absent: 0, excused: 0, pending: 0 });

  async function startAttendance() {
    setBusy('start');
    try {
      await api(`/instructor/sections/${selected}/attendance-session`, jsonBody({ date }));
      notify('Attendance is active. Students can now scan their ID at the class-entry scanner.');
      await roster.reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  async function endAttendance() {
    setBusy('end');
    try {
      const res = await api(`/instructor/attendance-sessions/${session.id}/close`, jsonBody({}));
      notify(res.message || 'Attendance finalised.');
      await roster.reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  async function saveAttendance() {
    setBusy('save');
    try {
      const payload = students.map((s) => ({ enrollmentId: s.enrollment_id, status: statusFor(s) }));
      await api(`/instructor/sections/${selected}/attendance`, jsonBody({ date, records: payload }));
      notify('Attendance saved successfully.');
      await roster.reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(null); }
  }

  async function saveGrade(student) {
    const score = records[student.enrollment_id]?.score;
    try {
      await api(`/instructor/enrollments/${student.enrollment_id}/grade`, { method: 'PUT', body: JSON.stringify({ score }) });
      notify(`Grade saved for ${student.name}.`);
      await roster.reload();
    } catch (err) { notify(err.message, 'error'); }
  }

  if (loading) return <Loading />;
  return <>
    <ErrorMessage message={error} retry={reload} />
    <div className="page-intro">
      <div><h2>My teaching sections</h2><p className="muted">Start automatic attendance, watch the roster fill in as students scan, and enter assessment results.</p></div>
      <span className="count-pill">{data?.sections?.length || 0} sections</span>
    </div>
    <div className="class-selector">
      <label htmlFor="section-select">Select section</label>
      <select id="section-select" value={selected} onChange={(e) => setSelected(e.target.value)}>
        {data?.sections?.map((s) => (
          <option value={s.section_id} key={s.section_id}>
            {s.course_code} · Section {s.section_code} · {s.day_of_week} · {s.semester}
          </option>
        ))}
      </select>
      <label htmlFor="attendance-date">Class date</label>
      <input id="attendance-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
    </div>
    {!data?.sections?.length ? (
      <div className="empty-state">No sections are assigned to your account yet.</div>
    ) : roster.loading ? <Loading /> : <>
      <ErrorMessage message={roster.error} retry={roster.reload} />

      <div className={`attendance-session-panel ${sessionOpen ? 'active' : session ? 'closed' : 'idle'}`}>
        <div className="attendance-session-status">
          <span className="eyebrow">AUTOMATIC ATTENDANCE · {new Date(`${date}T00:00:00`).toLocaleDateString()}</span>
          {sessionOpen ? (
            <>
              <strong>Active — students scan their digital ID at the class-entry scanner</strong>
              <small>
                Opened {new Date(session.started_at).toLocaleTimeString()} · late after {session.late_after_minutes} min ·
                closes {new Date(session.auto_close_at).toLocaleTimeString()}
              </small>
            </>
          ) : session ? (
            <>
              <strong>Closed — absent marks applied</strong>
              <small>Finalised {session.closed_at ? new Date(session.closed_at).toLocaleTimeString() : ''}. Students who never scanned were marked absent automatically.</small>
            </>
          ) : (
            <>
              <strong>Not started</strong>
              <small>
                Start attendance to finalise this class. Any scans already recorded at the class-entry scanner are counted
                automatically with their exact entry time{(roster.data?.scannedCount || 0) > 0 ? ` · ${roster.data.scannedCount} scanned already` : ''}.
              </small>
            </>
          )}
        </div>
        <div className="attendance-session-actions">
          {sessionOpen ? (
            <>
              <button className="button secondary small" onClick={() => onNavigate?.('attendance-kiosk')}>Open scanner</button>
              <button className="button primary small" disabled={busy === 'end'} onClick={endAttendance}>
                {busy === 'end' ? 'Ending…' : 'End attendance'}
              </button>
            </>
          ) : (
            <button className="button primary small" disabled={busy === 'start' || !students.length} onClick={startAttendance}>
              {busy === 'start' ? 'Starting…' : 'Start attendance'}
            </button>
          )}
        </div>
      </div>

      {session && (
        <div className="attendance-tally">
          <div><span className="eyebrow">PRESENT</span><strong>{tally.present}</strong></div>
          <div><span className="eyebrow">LATE</span><strong>{tally.late}</strong></div>
          <div><span className="eyebrow">ABSENT</span><strong>{tally.absent}</strong></div>
          <div><span className="eyebrow">NOT SCANNED YET</span><strong>{tally.pending}</strong></div>
          <div><span className="eyebrow">ENROLLED</span><strong>{students.length}</strong></div>
        </div>
      )}

      <div className="section-heading roster-heading">
        <div>
          <h2>Class roster</h2>
          <p className="muted">
            {students.length} enrolled students{sessionOpen ? ' · auto-refreshing as students scan' : ''}
          </p>
        </div>
        <div className="attendance-controls">
          <button className="button secondary small" disabled={busy === 'save' || !students.length} onClick={saveAttendance}>
            {busy === 'save' ? 'Saving…' : 'Save manual override'}
          </button>
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Student</th><th>Student number</th><th>Attendance</th><th>Override</th><th>Score / 100</th><th /></tr></thead>
          <tbody>
            {students.map((s) => {
              const effective = records[s.enrollment_id]?.status || s.attendance_status || null;
              return (
                <tr key={s.enrollment_id}>
                  <td><strong>{s.name}</strong></td>
                  <td className="code">{s.student_number}</td>
                  <td>
                    {effective
                      ? <span className={`status ${effective === 'present' ? 'cleared' : effective === 'absent' ? 'hold' : 'pending'}`}>{effective}</span>
                      : <span className="status info">waiting</span>}
                    {s.attendance_source === 'scan' && <small className="tiny">scanned{s.scanned_at ? ` ${new Date(s.scanned_at).toLocaleTimeString()}` : ''}</small>}
                    {s.attendance_source === 'auto' && <small className="tiny">auto absent</small>}
                    {s.attendance_source === 'manual' && <small className="tiny">manual</small>}
                    {!effective && s.entry_at && <small className="tiny">entered {new Date(s.entry_at).toLocaleTimeString()}</small>}
                  </td>
                  <td>
                    <select value={statusFor(s)}
                      onChange={(e) => setRecords({ ...records, [s.enrollment_id]: { ...records[s.enrollment_id], status: e.target.value } })}>
                      <option value="present">Present</option>
                      <option value="absent">Absent</option>
                      <option value="late">Late</option>
                      <option value="excused">Excused</option>
                    </select>
                  </td>
                  <td>
                    <input className="score-input" type="number" min="0" max="100"
                      placeholder={s.grade_score !== null ? String(s.grade_score) : '—'}
                      value={records[s.enrollment_id]?.score ?? ''}
                      onChange={(e) => setRecords({ ...records, [s.enrollment_id]: { ...records[s.enrollment_id], score: e.target.value } })} />
                  </td>
                  <td className="right">
                    <button className="text-button"
                      disabled={records[s.enrollment_id]?.score === undefined || records[s.enrollment_id]?.score === ''}
                      onClick={() => saveGrade(s)}>
                      Save grade
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!students.length && <div className="empty-state">No enrolled students in this section yet.</div>}
      </div>
    </>}
  </>;
}

/* ── Workspace (office queues) ─────────────────────────────────── */
function WorkspacePage({ moduleKey, notify, focusItem, clearFocus }) {
  const { data, loading, error, reload } = useLoad(`/workspace/${moduleKey}`);
  const [draft, setDraft] = useState({ category: '', title: '', details: '', priority: 'normal', studentNumber: '' });
  const [statusDrafts, setStatusDrafts] = useState({});
  const [responseDrafts, setResponseDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [openItemId, setOpenItemId] = useState(null);

  useEffect(() => {
    if (focusItem?.module === moduleKey && focusItem?.id) {
      setOpenItemId(Number(focusItem.id));
      clearFocus?.();
    }
  }, [focusItem, moduleKey, clearFocus]);

  useEffect(() => {
    if (data?.module?.categories?.length) {
      setDraft((curr) => curr.category ? curr : { ...curr, category: data.module.categories[0].key });
    }
  }, [data]);

  async function createItem(e) {
    e.preventDefault(); setBusyId('create');
    try {
      const res = await api(`/workspace/${moduleKey}`, jsonBody(draft));
      notify(res.message || 'Work item submitted to office queue.');
      setDraft((curr) => ({ ...curr, title: '', details: '', studentNumber: '' }));
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusyId(null); }
  }

  async function updateItem(item, note) {
    const status = statusDrafts[item.id] ?? item.status;
    const response = note ?? responseDrafts[item.id] ?? '';
    setBusyId(item.id);
    try {
      const body = { status, note: response };
      await api(`/workspace/${moduleKey}/${item.id}`, jsonBody(body, 'PATCH'));
      notify('Work item updated.');
      setStatusDrafts((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      setResponseDrafts((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      await reload();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusyId(null); }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} retry={reload} />;
  if (!data?.module) return <div className="empty-state">This work queue is unavailable.</div>;
  const { module, permissions, items } = data;

  return <>
    <div className="page-intro workspace-intro">
      <div><h2>{module.label}</h2><p className="muted">{module.description}</p></div>
      <span className="count-pill">{items.length} item{items.length === 1 ? '' : 's'}</span>
    </div>
    {module.key === 'student-requests' && data.dormAllocation && (
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon"><Icon name="home" size={18} /></div>
          <span>My Dormitory</span>
          <strong>Block {data.dormAllocation.block_name} · Room {data.dormAllocation.room_no} · Bed {data.dormAllocation.bed_no}</strong>
          <small>Allocated{data.dormAllocation.allocated_at ? ` on ${new Date(data.dormAllocation.allocated_at).toLocaleDateString()}` : ''}</small>
        </div>
      </div>
    )}
    {permissions.canCreate && (
      <form className="workflow-form" onSubmit={createItem}>
        <div className="section-heading">
          <div><h2>New work item</h2><p className="muted">Submit a request to this office queue.</p></div>
        </div>
        <div className="workflow-fields">
          <label>Request type
            <select required value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
              {module.categories.map((cat) => <option value={cat.key} key={cat.key}>{cat.label}</option>)}
            </select>
          </label>
          {!module.noDetails && <label>Title
            <input required minLength="3" maxLength="160" placeholder="Brief descriptive title…"
              value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>}
          {!module.noDetails && <label>Priority
            <select value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value })}>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </label>}
          {permissions.canManage && module.studentScoped && (
            <label>Student number (optional)
              <input maxLength="32" placeholder="e.g. MTU-STU-0001"
                value={draft.studentNumber} onChange={(e) => setDraft({ ...draft, studentNumber: e.target.value })} />
            </label>
          )}
        </div>
        {module.key === 'student-requests' && draft.category === 'housing' && (
          <p className="privacy-note">Submitting a dorm application automatically assigns an available bed. Your block, room, and bed details will appear here after submission.</p>
        )}
        {module.noDetails
          ? <p className="privacy-note">🔒 This queue stores workflow status only. Do not submit diagnoses or sensitive health details here.</p>
          : <label className="workflow-details">Details
              <textarea maxLength="1200" rows="3" value={draft.details}
                onChange={(e) => setDraft({ ...draft, details: e.target.value })}
                placeholder="Add any information needed to process this request…" />
            </label>}
        <button className="button primary" disabled={busyId === 'create'}>
          {busyId === 'create' ? 'Submitting…' : 'Submit to office'}
        </button>
      </form>
    )}
    <div className="section-heading workspace-list-heading">
      <div>
        <h2>{permissions.canManage ? 'Office queue' : 'Your submitted items'}</h2>
        <p className="muted">{permissions.canManage ? 'Update item status as work progresses.' : 'Track the status of your submitted requests.'}</p>
      </div>
    </div>
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Request</th>
            {permissions.canManage && <th>Student</th>}
            <th>Priority</th><th>Status</th><th>Office response</th><th>Submitted</th>
            {permissions.canManage && <th />}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const catLabel = item.category_label || module.categories.find((c) => c.key === item.category)?.label || item.category;
            const status = statusDrafts[item.id] ?? item.status;
            const response = responseDrafts[item.id] ?? '';
            const hasStatusChange = status !== item.status;
            return (
              <tr key={item.id}>
                <td>
                  <strong>{item.title}</strong>
                  <span className="subcell">{catLabel}{item.details ? ` · ${item.details.slice(0, 60)}${item.details.length > 60 ? '…' : ''}` : ''}</span>
                </td>
                {permissions.canManage && (
                  <td>{item.student_name ? <><strong>{item.student_name}</strong><span className="subcell">{item.student_number}</span></> : '—'}</td>
                )}
                <td><span className={`priority priority-${item.priority}`}>{item.priority}</span></td>
                <td>
                  {permissions.canManage
                    ? <select aria-label={`Status for ${item.title}`} value={status}
                        onChange={(e) => setStatusDrafts({ ...statusDrafts, [item.id]: e.target.value })}>
                        <option value="open">Open</option>
                        <option value="in_review">In review</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                        <option value="completed">Completed</option>
                        <option value="on_hold">On hold</option>
                      </select>
                    : <span className={`status workflow-status-${item.status}`}>{item.status.replace('_', ' ')}</span>}
                </td>
                <td className="request-response-cell">
                  {permissions.canManage ? <>
                    {item.response && <span className="request-current-response">Previous: {item.response}</span>}
                    <textarea aria-label={`Response for ${item.title}`} maxLength="1000" rows="2"
                      required={hasStatusChange} value={response}
                      placeholder={hasStatusChange ? 'Response required for this status change' : 'Add an office response…'}
                      onChange={(event) => setResponseDrafts({ ...responseDrafts, [item.id]: event.target.value })} />
                  </> : <span>{item.response || 'The office has not posted an update yet.'}</span>}
                </td>
                <td>{new Date(item.created_at).toLocaleDateString()}</td>
                {permissions.canManage && (
                  <td className="right">
                    <button className="button small secondary"
                      disabled={busyId === item.id || (status === item.status && !response.trim())
                        || (hasStatusChange && !response.trim())}
                      onClick={() => updateItem(item)}>
                      {busyId === item.id ? 'Saving…' : 'Save'}
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!items.length && <div className="empty-state">No items submitted to this queue yet.</div>}
    </div>
  </>;
}

function HousingOfficePage({ notify, focusItem, clearFocus }) {
  const queue = useLoad('/workspace/housing');
  const inventory = useLoad('/housing/overview');
  const [statusDrafts, setStatusDrafts] = useState({});
  const [noteDrafts, setNoteDrafts] = useState({});
  const [newRequest, setNewRequest] = useState({
    category: 'room-allocation', title: '', details: '', priority: 'normal', studentNumber: ''
  });
  const [newBlock, setNewBlock] = useState({ blockName: '', gender: 'mixed' });
  const [roomDrafts, setRoomDrafts] = useState({});
  const [busy, setBusy] = useState('');
  const [housingSection, setHousingSection] = useState('overview');

  useEffect(() => {
    if (focusItem?.module === 'housing' && focusItem?.id) {
      setHousingSection('requests');
      clearFocus?.();
    }
  }, [focusItem, clearFocus]);

  async function reloadAll() {
    await Promise.all([queue.reload(), inventory.reload()]);
  }

  async function createRequest(event) {
    event.preventDefault();
    setBusy('request');
    try {
      const response = await api('/workspace/housing', jsonBody(newRequest));
      notify(response.message || 'Housing work item created.');
      setNewRequest({ category: 'room-allocation', title: '', details: '', priority: 'normal', studentNumber: '' });
      await queue.reload();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function saveRequest(item) {
    const status = statusDrafts[item.id] ?? item.status;
    const note = noteDrafts[item.id] || '';
    setBusy(`request-${item.id}`);
    try {
      await api(`/workspace/housing/${item.id}`, jsonBody({ status, note }, 'PATCH'));
      notify('Housing request updated.');
      setStatusDrafts((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      setNoteDrafts((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      await queue.reload();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function createBlock(event) {
    event.preventDefault();
    setBusy('block');
    try {
      const response = await api('/housing/blocks', jsonBody(newBlock));
      notify(response.message);
      setNewBlock({ blockName: '', gender: 'mixed' });
      await inventory.reload();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function createRoom(event, blockId) {
    event.preventDefault();
    const room = roomDrafts[blockId] || { roomNo: '', capacity: '4' };
    setBusy(`room-${blockId}`);
    try {
      const response = await api(`/housing/blocks/${blockId}/rooms`, jsonBody(room));
      notify(response.message);
      setRoomDrafts({ ...roomDrafts, [blockId]: { roomNo: '', capacity: '4' } });
      await inventory.reload();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function updateBed(bed, status) {
    setBusy(`bed-${bed.id}`);
    try {
      const response = await api(`/housing/beds/${bed.id}`, jsonBody({ status }, 'PATCH'));
      notify(response.message);
      await inventory.reload();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function reassignBed(bed, nextBedId) {
    if (!nextBedId || !bed.student_id) return;
    setBusy(`bed-${bed.id}`);
    try {
      const response = await api(`/housing/allocations/${bed.student_id}`, jsonBody({ bedId: Number(nextBedId) }, 'PATCH'));
      notify(response.message);
      await inventory.reload();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  if (queue.loading || inventory.loading) return <Loading />;

  const items = queue.data?.items || [];
  const categories = queue.data?.module?.categories || [];
  const counts = inventory.data?.counts || {};
  const freeBeds = (inventory.data?.beds || []).filter((bed) => bed.status === 'free');
  const pendingRequests = items.filter((item) => ['open', 'in_review', 'on_hold'].includes(item.status)).length;
  const openApplications = items.filter((item) => item.category === 'housing'
    && ['open', 'in_review', 'on_hold'].includes(item.status)).length;
  const occupancy = Number(counts.beds)
    ? Math.round(Number(counts.occupied_beds || 0) / Number(counts.beds) * 100)
    : 0;

  return <>
    <div className="page-intro workspace-intro">
      <div>
        <span className="eyebrow">HOUSING OFFICE</span>
        <h2>Housing dashboard</h2>
        <p className="muted">Review dorm applications, manage housing requests, and keep room and bed availability up to date.</p>
      </div>
      <button className="button secondary" onClick={reloadAll}>Refresh dashboard</button>
    </div>
    <ErrorMessage message={queue.error || inventory.error} retry={reloadAll} />

    <nav className="housing-nav" aria-label="Housing management sections" role="tablist">
      {[
        ['overview', 'Overview', null],
        ['requests', 'Applications & requests', pendingRequests],
        ['dorm-management', 'Dorm management', Number(counts.blocks || 0)],
        ['office-work', 'Office work', null]
      ].map(([key, label, count]) => (
        <button key={key} type="button" role="tab" aria-selected={housingSection === key}
          className={`housing-nav-link${housingSection === key ? ' active' : ''}`}
          onClick={() => setHousingSection(key)}>
          {label}{count !== null && <span className="housing-nav-count">{count}</span>}
        </button>
      ))}
    </nav>

    {housingSection === 'overview' && <>
    <div className="stats-grid housing-stats">
      <div className="stat-card">
        <div className="stat-icon"><Icon name="student-requests" size={18} /></div>
        <span>Requests to review</span><strong>{pendingRequests}</strong>
        <small>{openApplications} dorm applications</small>
      </div>
      <div className="stat-card">
        <div className="stat-icon"><Icon name="home" size={18} /></div>
        <span>Available beds</span><strong>{Number(counts.free_beds || 0)}</strong>
        <small>{Number(counts.maintenance_beds || 0)} under maintenance</small>
      </div>
      <div className="stat-card">
        <div className="stat-icon"><Icon name="students" size={18} /></div>
        <span>Occupied beds</span><strong>{Number(counts.occupied_beds || 0)}</strong>
        <small>{occupancy}% of all beds occupied</small>
      </div>
      <div className="stat-card">
        <div className="stat-icon"><Icon name="housing" size={18} /></div>
        <span>Dorm inventory</span><strong>{Number(counts.blocks || 0)} blocks</strong>
        <small>{Number(counts.rooms || 0)} rooms · {Number(counts.beds || 0)} total beds</small>
      </div>
    </div>
    <div className="housing-overview-grid">
      <button type="button" className="housing-overview-card" onClick={() => setHousingSection('requests')}>
        <span className="housing-overview-icon"><Icon name="examinations" size={19} /></span>
        <span><strong>Review applications</strong><small>{openApplications} dorm applications need review</small></span>
        <span className="housing-overview-arrow">→</span>
      </button>
      <button type="button" className="housing-overview-card" onClick={() => setHousingSection('dorm-management')}>
        <span className="housing-overview-icon"><Icon name="housing" size={19} /></span>
        <span><strong>Dorm blocks, rooms &amp; beds</strong><small>Manage inventory and bed availability</small></span>
        <span className="housing-overview-arrow">→</span>
      </button>
      <button type="button" className="housing-overview-card" onClick={() => setHousingSection('office-work')}>
        <span className="housing-overview-icon"><Icon name="housing" size={19} /></span>
        <span><strong>Office work</strong><small>Create a housing operations request</small></span>
        <span className="housing-overview-arrow">→</span>
      </button>
    </div>
    </>}

    {housingSection === 'requests' && (
    <section className="housing-section" id="housing-requests">
      <div className="section-heading">
        <div><h2>Applications &amp; housing requests</h2><p className="muted">Review student dorm applications and office housing work items.</p></div>
        <span className="count-pill">{items.length} requests</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Request</th><th>Student</th><th>Priority</th><th>Status &amp; response</th><th>Submitted</th><th /></tr></thead>
          <tbody>
            {items.map((item) => {
              const status = statusDrafts[item.id] ?? item.status;
              const note = noteDrafts[item.id] || '';
              const changed = status !== item.status || Boolean(note.trim());
              return <tr key={item.id}>
                <td>
                  <strong>{item.title}</strong>
                  <span className="subcell">{item.category_label}{item.details ? ` · ${item.details}` : ''}</span>
                </td>
                <td>{item.student_name
                  ? <><strong>{item.student_name}</strong><span className="subcell">{item.student_number}</span></>
                  : '—'}</td>
                <td><span className={`priority priority-${item.priority}`}>{item.priority}</span></td>
                <td className="housing-status-cell">
                  <select aria-label={`Status for ${item.title}`} value={status}
                    onChange={(event) => setStatusDrafts({ ...statusDrafts, [item.id]: event.target.value })}>
                    <option value="open">Open</option>
                    <option value="in_review">In review</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="completed">Completed</option>
                    <option value="on_hold">On hold</option>
                  </select>
                  {item.response && <span className="request-current-response">Previous: {item.response}</span>}
                  <textarea aria-label={`Response for ${item.title}`} required={status !== item.status}
                    maxLength="1000" rows="2" value={note}
                    placeholder={status !== item.status ? 'Response required for this status change' : 'Add an office response…'}
                    onChange={(event) => setNoteDrafts({ ...noteDrafts, [item.id]: event.target.value })} />
                </td>
                <td>{new Date(item.created_at).toLocaleDateString()}</td>
                <td className="right">
                  <button className="button small secondary"
                    disabled={busy === `request-${item.id}` || !changed
                      || (status !== item.status && !note.trim())}
                    onClick={() => saveRequest(item)}>
                    {busy === `request-${item.id}` ? 'Saving…' : 'Save'}
                  </button>
                </td>
              </tr>;
            })}
          </tbody>
        </table>
        {!items.length && <div className="empty-state">No housing applications or requests yet.</div>}
      </div>
    </section>
    )}

    {housingSection === 'dorm-management' && (
    <section className="housing-section">
      <div className="section-heading">
        <div><h2>Dorm blocks, rooms &amp; beds</h2><p className="muted">Create inventory and manage availability. Beds assigned to students can’t be marked free or placed in maintenance.</p></div>
      </div>
      <form className="workflow-form housing-create-block" onSubmit={createBlock}>
        <div className="section-heading"><div><h3>Add a dorm block</h3><p className="muted">Create a block before adding rooms and bed spaces.</p></div></div>
        <div className="housing-form-row">
          <label>Block name<input required maxLength="40" value={newBlock.blockName}
            onChange={(event) => setNewBlock({ ...newBlock, blockName: event.target.value })} /></label>
          <label>Assignment<select value={newBlock.gender}
            onChange={(event) => setNewBlock({ ...newBlock, gender: event.target.value })}>
            <option value="mixed">Mixed</option><option value="male">Male</option><option value="female">Female</option>
          </select></label>
          <button className="button primary" disabled={busy === 'block'}>{busy === 'block' ? 'Adding…' : 'Add block'}</button>
        </div>
      </form>

      <div className="housing-block-grid">
        {(inventory.data?.blocks || []).map((block) => (
          <article className="housing-block-card" key={block.id}>
            <div className="housing-block-heading">
              <div><h3>{block.block_name}</h3><span className="subcell">{block.gender} · {Number(block.room_count)} rooms · {Number(block.bed_count)} beds</span></div>
              <span className="status cleared">{Number(block.free_beds)} free</span>
            </div>
            <div className="housing-block-metrics">
              <span>{Number(block.occupied_beds)} occupied</span>
              <span>{Number(block.maintenance_beds)} maintenance</span>
            </div>
            <form className="housing-room-form" onSubmit={(event) => createRoom(event, block.id)}>
              <label>Room number<input required maxLength="20" value={roomDrafts[block.id]?.roomNo || ''}
                onChange={(event) => setRoomDrafts({ ...roomDrafts, [block.id]: { ...(roomDrafts[block.id] || { capacity: '4' }), roomNo: event.target.value } })} /></label>
              <label>Beds<input required type="number" min="1" max="32" value={roomDrafts[block.id]?.capacity || '4'}
                onChange={(event) => setRoomDrafts({ ...roomDrafts, [block.id]: { ...(roomDrafts[block.id] || { roomNo: '' }), capacity: event.target.value } })} /></label>
              <button className="button small secondary" disabled={busy === `room-${block.id}`}>
                {busy === `room-${block.id}` ? 'Adding…' : 'Add room'}
              </button>
            </form>
          </article>
        ))}
        {!inventory.data?.blocks?.length && <div className="empty-state">No dorm blocks configured. Add a block to begin building housing inventory.</div>}
      </div>

      <div className="section-heading workspace-list-heading">
        <div><h3>Bed register</h3><p className="muted">Student assignments and current availability across all dorms.</p></div>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Block / room / bed</th><th>Assigned student</th><th>Allocated</th><th>Availability</th></tr></thead>
          <tbody>
            {(inventory.data?.beds || []).map((bed) => (
              <tr key={bed.id}>
                <td><strong>{bed.block_name}</strong><span className="subcell">Room {bed.room_no} · Bed {bed.bed_no}</span></td>
                <td>{bed.student_name ? <><strong>{bed.student_name}</strong><span className="subcell">{bed.student_number}</span></> : '—'}</td>
                <td>{bed.allocated_at ? new Date(bed.allocated_at).toLocaleDateString() : '—'}</td>
                <td>
                  {bed.status === 'occupied'
                    ? <div className="housing-bed-actions">
                        <span className="status pending">Occupied</span>
                        <select aria-label={`Reassign ${bed.student_name} to another bed`}
                          disabled={busy === `bed-${bed.id}`} value=""
                          onChange={(event) => reassignBed(bed, event.target.value)}>
                          <option value="">Move to available bed…</option>
                          {freeBeds.map((freeBed) => (
                            <option key={freeBed.id} value={freeBed.id}>
                              {freeBed.block_name} · Room {freeBed.room_no} · Bed {freeBed.bed_no}
                            </option>
                          ))}
                        </select>
                      </div>
                    : <select aria-label={`Availability for ${bed.block_name} room ${bed.room_no} bed ${bed.bed_no}`}
                        disabled={busy === `bed-${bed.id}`} value={bed.status}
                        onChange={(event) => updateBed(bed, event.target.value)}>
                        <option value="free">Available</option>
                        <option value="maintenance">Maintenance</option>
                      </select>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!inventory.data?.beds?.length && <div className="empty-state">No beds configured yet. Add a room to create bed spaces.</div>}
      </div>
    </section>
    )}

    {housingSection === 'office-work' && (
    <section className="housing-section">
      <div className="section-heading"><div><h2>Create an office housing request</h2><p className="muted">Log roommate, maintenance, check-in/out, inventory, visitor, or fee work for a student.</p></div></div>
      <form className="workflow-form" onSubmit={createRequest}>
        <div className="workflow-fields">
          <label>Request type<select value={newRequest.category}
            onChange={(event) => setNewRequest({ ...newRequest, category: event.target.value })}>
            {categories.map((category) => <option key={category.key} value={category.key}>{category.label}</option>)}
          </select></label>
          <label>Title<input required minLength="3" maxLength="160" value={newRequest.title}
            onChange={(event) => setNewRequest({ ...newRequest, title: event.target.value })} /></label>
          <label>Student number (optional)<input maxLength="32" value={newRequest.studentNumber}
            onChange={(event) => setNewRequest({ ...newRequest, studentNumber: event.target.value })} /></label>
        </div>
        <label className="workflow-details">Details<textarea rows="3" maxLength="1200" value={newRequest.details}
          onChange={(event) => setNewRequest({ ...newRequest, details: event.target.value })} /></label>
        <button className="button primary" disabled={busy === 'request'}>{busy === 'request' ? 'Creating…' : 'Create housing request'}</button>
      </form>
    </section>
    )}
  </>;
}

/* ── Guardian / Parent view ────────────────────────────────────── */
function GuardianPage() {
  const { data, loading, error, reload } = useLoad('/guardian/student');
  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} retry={reload} />;
  const student = data?.student;
  if (!student) return <div className="empty-state">No student is linked to this guardian account.</div>;

  return <>
    <div className="page-intro">
      <div>
        <h2>{student.name}</h2>
        <p className="muted">{student.relationship} access · {student.student_number} · {student.program} · {yearLevelLabel(student.year_level)}</p>
      </div>
    </div>
    <div className="stats-grid guardian-stats">
      <div className="stat-card">
        <div className="stat-icon"><Icon name="attendance" size={18} /></div>
        <span>Attendance rate</span>
        <strong>{data.attendance.percentage === null ? '—' : `${data.attendance.percentage}%`}</strong>
        <small>{data.attendance.meetings} class meetings recorded</small>
      </div>
      <div className="stat-card">
        <div className="stat-icon"><Icon name="fees" size={18} /></div>
        <span>Outstanding fees</span>
        <strong>${Number(data.outstandingFees).toLocaleString()}</strong>
        <small>Current invoice balances</small>
      </div>
      <div className="stat-card">
        <div className="stat-icon"><Icon name="clearance" size={18} /></div>
        <span>Clearance holds</span>
        <strong>{data.clearanceHolds}</strong>
        <small>Offices not yet cleared</small>
      </div>
      {user.role === 'student' && data.dormAllocation && (
        <div className="stat-card">
          <div className="stat-icon"><Icon name="home" size={18} /></div>
          <span>My Dormitory</span>
          <strong>Block {data.dormAllocation.block_name} • Room {data.dormAllocation.room_no} • Bed {data.dormAllocation.bed_no}</strong>
          <small>Allocated{data.dormAllocation.allocated_at ? ` on ${new Date(data.dormAllocation.allocated_at).toLocaleDateString()}` : ''}</small>
        </div>
      )}
    </div>
    <div className="section-heading workspace-list-heading">
      <div><h2>Academic progress</h2><p className="muted">Grade summary for linked student account.</p></div>
    </div>
    <div className="table-wrap">
      <table>
        <thead><tr><th>Course</th><th>Grade</th></tr></thead>
        <tbody>
          {data.grades.map((g) => (
            <tr key={g.course_code}>
              <td><strong className="code">{g.course_code}</strong><span className="subcell">{g.title}</span></td>
              <td>{g.grade === 'In progress' ? <span className="status info">In progress</span> : <span className={`grade-badge grade-${g.grade}`}>{g.grade}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!data.grades.length && <div className="empty-state">No academic records available yet.</div>}
    </div>
    <p className="privacy-note">🔒 This account is linked to this student only. Private counseling, medical, and disciplinary records are not displayed.</p>
  </>;
}

/* ── Toast notification ────────────────────────────────────────── */
function NotificationCenter({ onNavigate, onFocusItem }) {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const data = await api('/notifications?limit=30');
      setItems(data.notifications || []);
      setUnread(data.unread || 0);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }, []);

  useEffect(() => {
    reload();
    const timer = window.setInterval(reload, 15000);
    return () => window.clearInterval(timer);
  }, [reload]);

  async function markRead(item) {
    try {
      if (!item.read_at) {
        await api(`/notifications/${item.id}/read`, jsonBody({}));
        setItems((current) => current.map((notification) => notification.id === item.id
          ? { ...notification, read_at: new Date().toISOString() }
          : notification));
        setUnread((count) => Math.max(0, count - 1));
      }
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function openItem(item) {
    markRead(item);
    setOpen(false);
    if (item.module_key) {
      onNavigate?.(item.module_key);
      if (item.entity_id) {
        onFocusItem?.({ module: item.module_key, id: item.entity_id });
      }
      return;
    }
    if (item.type === 'dormitory' || item.title?.toLowerCase().includes('dorm')) {
      onNavigate?.('home');
      return;
    }
    onNavigate?.('home');
  }

  async function markAllRead() {
    try {
      await api('/notifications/read-all', jsonBody({}));
      setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
      setUnread(0);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div className="notification-center">
      <button
        className="notification-toggle"
        type="button"
        aria-label={`Notifications, ${unread} unread`}
        aria-expanded={open}
        onClick={() => { setOpen((value) => !value); if (!open) reload(); }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
        {unread > 0 && <span className="notification-count">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <section className="notification-popover" aria-label="Notifications">
          <header>
            <strong>Notifications</strong>
            {unread > 0 && <button className="text-button" type="button" onClick={markAllRead}>Mark all read</button>}
          </header>
          {error && <div className="notification-error" role="alert">{error}<button type="button" onClick={reload}>Retry</button></div>}
          <div className="notification-list">
            {items.map((item) => (
              <button
                className={`notification-item ${item.read_at ? 'read' : 'unread'}`}
                key={item.id}
                type="button"
                onClick={() => openItem(item)}
              >
                <strong>{item.title}</strong>
                <span>{item.message}</span>
                <small>{new Date(item.created_at).toLocaleString()}</small>
              </button>
            ))}
            {!items.length && !error && <div className="notification-empty">You’re all caught up.</div>}
          </div>
        </section>
      )}
    </div>
  );
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(onClose, 4500);
    return () => window.clearTimeout(t);
  }, [toast, onClose]);
  return toast ? (
    <div className={`toast ${toast.type}`} role="status">
      <span>{toast.type === 'error' ? '!' : '✓'}</span>
      {toast.message}
      <button aria-label="Dismiss" onClick={onClose}>×</button>
    </div>
  ) : null;
}

/* ── Root App ──────────────────────────────────────────────────── */
export default function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('campus_user') || 'null'); } catch { return null; }
  });
  const [page, setPage] = useState('home');
  const [toast, setToast] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [focusItem, setFocusItem] = useState(null);
  const calendar = useLoad(user ? '/calendar/current' : null);
  const notify = useCallback((message, type = 'success') => setToast({ message, type }), []);
  const closeToast = useCallback(() => setToast(null), []);
  // Re-reads the signed-in user so a freshly captured profile picture shows in
  // the sidebar, topbar and dashboard without signing out and back in.
  const refreshUser = useCallback(async () => {
    try {
      const { user: u } = await api('/auth/me');
      setUser(u);
      localStorage.setItem('campus_user', JSON.stringify(u));
    } catch { /* keep the current session data if the refresh fails */ }
  }, []);

  function logout() {
    localStorage.removeItem('campus_token');
    localStorage.removeItem('campus_user');
    setUser(null); setPage('home');
  }

  useEffect(() => {
    if (user && isOnboardingLocked(user.role, user.onboarding_status) && page === 'home') {
      setPage('admissions');
    }
  }, [user, page]);

  useEffect(() => {
    if (!localStorage.getItem('campus_token')) return undefined;
    api('/auth/me').then(({ user: u }) => {
      setUser(u);
      localStorage.setItem('campus_user', JSON.stringify(u));
    }).catch(() => setUser(null));
    const onLogout = () => {
      localStorage.removeItem('campus_token');
      localStorage.removeItem('campus_user');
      setUser(null);
    };
    window.addEventListener('campus:logout', onLogout);
    return () => window.removeEventListener('campus:logout', onLogout);
  }, []);

  if (!user) return <><Login onLogin={setUser} /><Toast toast={toast} onClose={closeToast} /></>;

  const links = getNavigation(user.role, user);
  const moduleTitle = getRoleModules(user.role).find((m) => m.key === page)?.label;

  function renderPage() {
    const onboardingLocked = isOnboardingLocked(user.role, user.onboarding_status);
    if (onboardingLocked) {
      return page === 'profile'
        ? <ProfilePage user={user} notify={notify} onPhotoChange={refreshUser} />
        : <AdmissionPage user={user} notify={notify} onPhotoChange={refreshUser} />;
    }
    if (page === 'home') return <Dashboard user={user} onNavigate={setPage} currentTerm={calendar.data?.currentTerm?.name} />;
    if (page === 'profile') return <ProfilePage user={user} notify={notify} onPhotoChange={refreshUser} />;
    if (page === 'student-id') return <StudentIdPage user={user} notify={notify} />;
    if (page === 'admissions' && user.role !== 'admissions_officer') return <AdmissionPage user={user} notify={notify} onPhotoChange={refreshUser} />;
    if (page === 'admissions' && user.role === 'admissions_officer') return <AdmissionsOfficePage notify={notify} />;
    if (page === 'courses') return <CoursePage user={user} notify={notify} />;
    if (page === 'timetable' && ['student', 'instructor'].includes(user.role)) return <TimetablePage />;
    if (page === 'degree-audit' && ['student', 'academic_advisor', 'registrar'].includes(user.role)) return <DegreeAuditPage />;
    if (page === 'grades' && user.role === 'student') return <GradesPage />;
    if (page === 'transcript' && ['student', 'registrar', 'department_head', 'academic_advisor'].includes(user.role)) return <TranscriptPage user={user} notify={notify} />;
    if (page === 'documents' && ['student', 'registrar', 'department_head', 'academic_advisor'].includes(user.role)) return <DocumentPage user={user} notify={notify} />;
    if (page === 'evaluations' && user.role === 'student') return <EvaluationsPage notify={notify} />;
    if (page === 'fees') return <FeesPage user={user} notify={notify} />;
    if (page === 'academic-calendar' && user.role === 'registrar') return <AcademicCalendarPage notify={notify} />;
    if (page === 'attendance' && user.role === 'student') return <AttendancePage />;
    if (page === 'attendance-kiosk' && ['student', 'instructor'].includes(user.role)) return <AttendanceKioskPage user={user} onNavigate={setPage} />;
    if (page === 'holds') return <HoldsPage user={user} notify={notify} />;
    if (page === 'clearance') return <ClearancePage user={user} notify={notify} />;
    if (page === 'students') return <StudentsPage />;
    if (page === 'classes' && user.role === 'instructor') return <InstructorPage notify={notify} onNavigate={setPage} />;
    if (page === 'at-risk' && user.role === 'instructor') return <AtRiskPage />;
    if (page === 'audit-logs' && ['registrar', 'it_administrator', 'university_executive'].includes(user.role)) return <AuditLogsPage />;
    if (page === 'user-management' && ['it_administrator', 'hr_office'].includes(user.role)) return <UserManagementPage notify={notify} />;
    if (page === 'guardian-summary' && user.role === 'parent_guardian') return <GuardianPage />;
    if (page === 'housing' && user.role === 'dormitory') return <HousingOfficePage notify={notify} focusItem={focusItem} clearFocus={() => setFocusItem(null)} />;
    if (getRoleModules(user.role).some((m) => m.key === page)) return <WorkspacePage moduleKey={page} notify={notify} focusItem={focusItem} clearFocus={() => setFocusItem(null)} />;
    return <Dashboard user={user} onNavigate={setPage} />;
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="brand-lockup">
            <div className="brand-mark">MTU</div>
            <div className="brand-lockup-text">
              <strong>Mizan-Tepi</strong>
              <small>University</small>
            </div>
          </div>
        </div>
        <div className="nav-section-label">Campus Portal</div>
        <nav>
          {links.map(([label, key]) => (
            <button
              className={`nav-link ${page === key ? 'active' : ''}`}
              key={key}
              onClick={() => { setPage(key); setSidebarOpen(false); }}
            >
              <Icon name={key} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <Avatar photo={user.photo} name={user.name} />
            <div className="sidebar-user-info">
              <strong>{user.name}</strong>
              <small>{roleNames[user.role] || user.role}</small>
            </div>
            <button className="sidebar-logout" onClick={logout} title="Sign out">
              <Icon name="logout" size={15} />
            </button>
          </div>
        </div>
      </aside>
      {sidebarOpen && (
        <button className="mobile-backdrop" style={{ position:'fixed',inset:0,border:0,background:'rgba(0,0,0,.45)',zIndex:49 }}
          aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />
      )}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-button" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>
              <Icon name="menu" />
            </button>
            <div className="breadcrumbs">
              <span>Campus portal</span>
              <b>/</b>
              <strong>{page === 'admissions' && user.role !== 'admissions_officer' ? 'Apply for admission' : (titles[page] || moduleTitle || 'Overview')}</strong>
            </div>
          </div>
          <div className="topbar-right">
            <div className="semester-badge">
              <span className="semester-badge-dot" />
              {calendar.data?.currentTerm?.name || (calendar.loading ? 'Loading term…' : 'No active semester')}
            </div>
            {!isOnboardingLocked(user.role, user.onboarding_status) && <NotificationCenter onNavigate={setPage} onFocusItem={setFocusItem} />}
            <button className="topbar-user" onClick={logout} title="Click to sign out">
              <Avatar photo={user.photo} name={user.name} />
              <span>
                <span className="topbar-user-name">{user.name.split(' ')[0]}</span>
                <span className="topbar-user-role">{roleNames[user.role]}</span>
              </span>
            </button>
          </div>
        </header>
        <div className="page-content">{renderPage()}</div>
        <footer className="page-footer">
          <span>© 2026 Mizan-Tepi University Campus Portal</span>
          <span>Secure campus services · <a href="mailto:support@campus.test">Help & support</a></span>
        </footer>
      </main>
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

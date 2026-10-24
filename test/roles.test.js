import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canCreateModule,
  canManageModule,
  canReadModule,
  getRoleModules,
  moduleDefinitions,
  requestCategoriesForModule,
  requestCategoryLabels,
  requestOwner,
  roleDefinitions
} from '../shared/roles.js';
import { canUseBeforeAdmissionApproval, isOnboardingLocked } from '../shared/onboarding.js';

test('every requested campus role has a unique account and a real workspace', () => {
  assert.equal(Object.keys(roleDefinitions).length, 23);
  const emails = Object.values(roleDefinitions).map((role) => role.email);
  assert.equal(new Set(emails).size, emails.length);

  for (const [role, definition] of Object.entries(roleDefinitions)) {
    assert.ok(definition.label, `${role} has a display label`);
    assert.match(definition.email, /^[^@]+@campus\.test$/);
    assert.ok(getRoleModules(role).length > 0, `${role} has an assigned page`);
  }
});

test('demo role accounts stay limited to admission and profile until approved', () => {
  for (const role of Object.keys(roleDefinitions)) {
    assert.equal(isOnboardingLocked(role, 'incomplete'), role !== 'admissions_officer');
  }
  assert.equal(isOnboardingLocked('student', 'complete'), false);
  assert.equal(canUseBeforeAdmissionApproval('student', 'GET', '/admissions/application'), true);
  assert.equal(canUseBeforeAdmissionApproval('student', 'POST', '/profile/photo'), true);
  assert.equal(canUseBeforeAdmissionApproval('student', 'GET', '/courses'), false);
  assert.equal(canUseBeforeAdmissionApproval('admissions_officer', 'GET', '/admissions/applications'), true);
});

test('every workflow module has valid categories and explicit owner permissions', () => {
  for (const module of Object.values(moduleDefinitions)) {
    assert.ok(module.label);
    assert.ok(module.readerRoles.length > 0);
    assert.ok(module.categories.length > 0 || module.key === 'guardian-summary');
    assert.equal(new Set(module.categories.map(({ key }) => key)).size, module.categories.length);
    for (const role of module.managerRoles) {
      assert.ok(module.readerRoles.includes(role), `${role} can read its managed ${module.key} queue`);
      assert.ok(canManageModule(role, module));
    }
    for (const role of module.creatorRoles) {
      assert.ok(module.readerRoles.includes(role), `${role} can read its created ${module.key} items`);
      assert.ok(canCreateModule(role, module));
    }
  }
});

test('restricted modules do not become readable by executive roles by default', () => {
  for (const module of Object.values(moduleDefinitions).filter((item) => item.restricted)) {
    for (const leader of ['dean', 'university_executive']) {
      if (!module.managerRoles.includes(leader)) {
        assert.equal(canReadModule(leader, module), false, `${module.key} is restricted from ${leader}`);
      }
    }
  }
});

test('student and guardian records are not manageable by unrelated office roles', () => {
  const requests = moduleDefinitions['student-requests'];
  const clinic = moduleDefinitions['medical-leave'];
  const guardian = moduleDefinitions['guardian-summary'];
  assert.equal(canCreateModule('student', requests), true);
  assert.equal(canManageModule('student', requests), false);
  assert.equal(canManageModule('academic_advisor', requests), true);
  assert.equal(canCreateModule('student', clinic), true);
  assert.equal(canManageModule('health_clinic', clinic), true);
  assert.equal(canReadModule('parent_guardian', clinic), false);
  assert.equal(canManageModule('parent_guardian', guardian), false);
});

test('student request categories cover documents, appeals, housing, campus life and graduation', () => {
  const keys = moduleDefinitions['student-requests'].categories.map((item) => item.key);
  for (const required of [
    'transcript', 'grade-appeal', 'housing', 'roommate', 'club-event',
    'volunteer-hours', 'internship', 'thesis', 'graduation', 'clearance-apply'
  ]) {
    assert.ok(keys.includes(required), `missing student request category: ${required}`);
  }
});

test('cross-cutting holds and audit modules stay restricted to the right offices', () => {
  const holds = moduleDefinitions['campus-holds'];
  const audit = moduleDefinitions['audit-review'];
  assert.equal(canManageModule('registrar', holds), true);
  assert.equal(canManageModule('finance', holds), true);
  assert.equal(canManageModule('student', holds), false);
  assert.equal(canReadModule('dean', holds), false);
  assert.equal(canManageModule('it_administrator', audit), true);
  assert.equal(canManageModule('university_executive', audit), true);
  assert.equal(canReadModule('student', audit), false);
});

test('student requests route to real owner offices', () => {
  const categories = moduleDefinitions['student-requests'].categories.map((item) => item.key);
  for (const category of categories) {
    const owner = requestOwner(category);
    const module = moduleDefinitions[owner];
    assert.ok(module, `${category} routes to a real module (${owner})`);
    assert.ok(module.managerRoles.length > 0, `${owner} has an office that manages it`);
    assert.ok(requestCategoryLabels[category], `${category} has a readable label`);
  }
  // The offices that own routed work are exactly the ones that receive them.
  assert.deepEqual(requestCategoriesForModule('housing').sort(), ['housing', 'roommate']);
  assert.deepEqual(requestCategoriesForModule('student-affairs'), ['club-event']);
  assert.deepEqual(requestCategoriesForModule('career-alumni'), ['internship']);
  assert.deepEqual(requestCategoriesForModule('research'), ['thesis']);
  assert.deepEqual(requestCategoriesForModule('school-approvals'), ['grade-appeal']);
  assert.equal(requestOwner('transcript'), 'student-requests');
  assert.equal(requestCategoriesForModule('student-requests').length, 0);
});

test('the registrar can open its own student-request queue', () => {
  const keys = getRoleModules('registrar').map((module) => module.key);
  assert.ok(keys.includes('student-requests'), 'registrar has the student-requests page');
  assert.equal(canManageModule('registrar', moduleDefinitions['student-requests']), true);
});

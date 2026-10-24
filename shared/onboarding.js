const onboardingPaths = new Set([
  'GET /auth/me',
  'GET /profile',
  'POST /profile/photo',
  'POST /profile/password',
  'GET /admissions/application',
  'POST /admissions/application',
  'POST /admissions/application/submit'
]);

export function isOnboardingLocked(role, status) {
  return role !== 'admissions_officer' && status !== 'complete';
}

export function canUseBeforeAdmissionApproval(role, method, path) {
  return role === 'admissions_officer' || onboardingPaths.has(`${method} ${path}`);
}

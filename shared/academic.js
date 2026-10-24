/**
 * Academic registration rules — the parts that do not need a database.
 *
 * Keeping the decision logic here means it can be unit-tested and reused by any
 * caller (the register endpoint today, an advisor tool or a bulk import later).
 */

/** Maximum credits a student may hold in one term without an approved overload. */
export const MAX_SEMESTER_CREDITS = Number(process.env.MAX_SEMESTER_CREDITS || 24);

/** A course counts as passed when the enrolment is completed with a score of 60+. */
export const PASS_MARK = 60;

/**
 * Which prerequisites are still unmet.
 *
 * @param {string[]} requiredCourseCodes codes the course demands (e.g. ['CS101'])
 * @param {string[]} passedCourseCodes   codes the student has already passed
 * @returns {string[]} the codes still missing, in catalogue order
 */
export function prerequisiteGaps(requiredCourseCodes, passedCourseCodes) {
  const passed = new Set(passedCourseCodes.map((code) => String(code).toUpperCase()));
  return requiredCourseCodes
    .map((code) => String(code).toUpperCase())
    .filter((code) => !passed.has(code));
}

/**
 * Would adding one more course push the term past the credit ceiling?
 * An approved overload request lifts the ceiling.
 *
 * @param {number}     currentCredits credits already held this term
 * @param {number}     courseCredits  credits of the course being added
 * @param {boolean}    hasOverload    an approved overload request exists
 * @param {number}     limit          the ceiling (defaults to MAX_SEMESTER_CREDITS)
 */
export function exceedsCreditLimit(
  currentCredits,
  courseCredits,
  hasOverload = false,
  limit = MAX_SEMESTER_CREDITS
) {
  if (hasOverload) return false;
  return Number(currentCredits || 0) + Number(courseCredits || 0) > limit;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SEMESTER_CREDITS,
  PASS_MARK,
  exceedsCreditLimit,
  prerequisiteGaps
} from '../shared/academic.js';

test('prerequisites are met only when the student has passed every required course', () => {
  assert.deepEqual(prerequisiteGaps(['CS101'], ['CS101']), []);
  assert.deepEqual(prerequisiteGaps(['CS101'], []), ['CS101']);
  assert.deepEqual(prerequisiteGaps(['CS101', 'MA115'], ['MA115']), ['CS101']);
  // An enrolled-but-unpassed course does not satisfy a prerequisite.
  assert.deepEqual(prerequisiteGaps(['IS202'], ['CS101']), ['IS202']);
  // Matching ignores case, so data-entry casing can never silently unblock a course.
  assert.deepEqual(prerequisiteGaps(['cs101'], ['CS101']), []);
  assert.deepEqual(prerequisiteGaps([], ['CS101']), []);
});

test('the credit ceiling blocks over-limit registrations unless an overload is approved', () => {
  assert.equal(exceedsCreditLimit(18, 3), false); // 21 of 24 — fine
  assert.equal(exceedsCreditLimit(21, 3), false); // exactly 24 — fine
  assert.equal(exceedsCreditLimit(21, 4), true); // 25 of 24 — blocked
  assert.equal(exceedsCreditLimit(21, 4, true), false); // approved overload lifts it
  assert.equal(exceedsCreditLimit(0, MAX_SEMESTER_CREDITS), false);
  assert.equal(exceedsCreditLimit(0, MAX_SEMESTER_CREDITS + 1), true);
  // Missing values must never crash the registration path.
  assert.equal(exceedsCreditLimit(undefined, undefined), false);
});

test('the pass mark is the threshold used to satisfy prerequisites', () => {
  assert.equal(PASS_MARK, 60);
  assert.ok(MAX_SEMESTER_CREDITS >= 12 && MAX_SEMESTER_CREDITS <= 30);
});

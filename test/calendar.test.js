import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTermDates } from '../shared/calendar.js';

const academicYear = {
  academicYearStart: '2026-07-01',
  academicYearEnd: '2027-06-30'
};

test('registration may open before the term and grades may be due after it', () => {
  assert.equal(validateTermDates({
    academicYearStart: '2026-10-20',
    academicYearEnd: '2026-11-30',
    startDate: '2026-10-20',
    endDate: '2026-11-30',
    registrationStart: '2026-10-01',
    registrationEnd: '2026-10-15',
    addDropEnd: '2026-10-30',
    withdrawalEnd: '2026-11-15',
    gradeSubmissionEnd: '2026-12-10'
  }), null);
});

test('term dates must be inside the selected academic year', () => {
  assert.match(validateTermDates({
    ...academicYear,
    startDate: '2026-06-30',
    endDate: '2026-11-30'
  }), /within the selected academic year/);
});

test('registration deadlines must be ordered', () => {
  assert.match(validateTermDates({
    ...academicYear,
    startDate: '2026-10-20',
    endDate: '2026-11-30',
    registrationStart: '2026-10-15',
    registrationEnd: '2026-10-10'
  }), /registration opening must be on or before registration closing/i);
});

test('add/drop and withdrawal deadlines must be within the term', () => {
  assert.match(validateTermDates({
    ...academicYear,
    startDate: '2026-10-20',
    endDate: '2026-11-30',
    addDropEnd: '2026-12-01'
  }), /add\/drop deadline must fall within the term/i);
});

test('optional deadlines must be in chronological order', () => {
  assert.match(validateTermDates({
    ...academicYear,
    startDate: '2026-10-20',
    endDate: '2026-11-30',
    addDropEnd: '2026-10-30',
    withdrawalEnd: '2026-11-15',
    gradeSubmissionEnd: '2026-11-10'
  }), /deadlines must be in chronological order/i);
});

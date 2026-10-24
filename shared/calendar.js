const optionalDateFields = [
  'registrationStart',
  'registrationEnd',
  'addDropEnd',
  'withdrawalEnd',
  'gradeSubmissionEnd'
];

function isDateOnly(value) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export function validateTermDates({
  startDate,
  endDate,
  registrationStart,
  registrationEnd,
  addDropEnd,
  withdrawalEnd,
  gradeSubmissionEnd,
  academicYearStart,
  academicYearEnd
}) {
  if (!isDateOnly(startDate) || !isDateOnly(endDate) || startDate > endDate) {
    return 'Enter valid term start and end dates, with the end date on or after the start date.';
  }

  const dates = {
    registrationStart,
    registrationEnd,
    addDropEnd,
    withdrawalEnd,
    gradeSubmissionEnd
  };
  const providedDates = optionalDateFields
    .map((field) => dates[field])
    .filter((date) => date !== null && date !== undefined && date !== '');

  if (providedDates.some((date) => !isDateOnly(date))) {
    return 'Enter valid dates for each optional deadline.';
  }
  if (!isDateOnly(academicYearStart) || !isDateOnly(academicYearEnd)
      || startDate < academicYearStart || endDate > academicYearEnd) {
    return 'Term dates must fall within the selected academic year.';
  }
  if (registrationStart && registrationEnd && registrationStart > registrationEnd) {
    return 'Registration opening must be on or before registration closing.';
  }
  if (addDropEnd && (addDropEnd < startDate || addDropEnd > endDate)) {
    return 'The add/drop deadline must fall within the term.';
  }
  if (withdrawalEnd && (withdrawalEnd < startDate || withdrawalEnd > endDate)) {
    return 'The withdrawal deadline must fall within the term.';
  }

  const deadlines = [
    registrationStart,
    registrationEnd,
    addDropEnd,
    withdrawalEnd,
    gradeSubmissionEnd
  ].filter(Boolean);
  if (deadlines.some((date, index) => index > 0 && deadlines[index - 1] > date)) {
    return 'Deadlines must be in chronological order: registration, add/drop, withdrawal, then grade submission.';
  }

  return null;
}

/** Add calendar days to an ISO date (YYYY-MM-DD), UTC-safe. */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** True when plan due date is within the patient's lead-day window (or overdue). */
export function isRefillDueWithinLeadWindow(
  dueDate: string,
  cutoffDate: string,
  leadDays: number,
): boolean {
  const latestNotifyDate = addDaysToIsoDate(cutoffDate, leadDays);
  return dueDate <= latestNotifyDate;
}

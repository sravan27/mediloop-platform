/** Browser event: reschedule approved/denied or other server-side schedule change. */
export const TELECONSULTATION_SCHEDULE_CHANGED_EVENT =
  "mediloop:teleconsultation-schedule-changed" as const;

export type TeleconsultationScheduleChangedDetail = {
  teleconsultationId?: string;
};

export function dispatchTeleconsultationScheduleChanged(
  teleconsultationId?: string,
): void {
  window.dispatchEvent(
    new CustomEvent<TeleconsultationScheduleChangedDetail>(
      TELECONSULTATION_SCHEDULE_CHANGED_EVENT,
      { detail: { teleconsultationId } },
    ),
  );
}

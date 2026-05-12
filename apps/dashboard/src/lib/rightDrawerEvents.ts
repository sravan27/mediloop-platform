/** Fired to open the dashboard right-hand drawer (About / activity panel). */
export const OPEN_RIGHT_DRAWER_EVENT = "mediloop:open-right-drawer";

export function requestOpenRightDrawer(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_RIGHT_DRAWER_EVENT));
}

import type { TeleconsultationDeviceSelection } from "@/components/teleconsultation/TeleconsultationJitsiEmbed";

const DEVICE_PREFS_KEY = "mediloop.teleconsultation.devicePreferences";

export function loadTeleconsultationDevicePreferences(): TeleconsultationDeviceSelection {
  try {
    const raw = window.localStorage.getItem(DEVICE_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as TeleconsultationDeviceSelection;
    return {
      audioInputId: typeof parsed.audioInputId === "string" ? parsed.audioInputId : undefined,
      audioOutputId: typeof parsed.audioOutputId === "string" ? parsed.audioOutputId : undefined,
      videoInputId: typeof parsed.videoInputId === "string" ? parsed.videoInputId : undefined,
    };
  } catch {
    return {};
  }
}

export function saveTeleconsultationDevicePreferences(
  selection: TeleconsultationDeviceSelection,
) {
  try {
    window.localStorage.setItem(DEVICE_PREFS_KEY, JSON.stringify(selection));
  } catch {
    /* localStorage can be blocked; preferences are optional. */
  }
}

export function deviceSetupSessionKey(teleconsultationId: string): string {
  return `mediloop.teleconsultation.deviceSetupComplete.${teleconsultationId}`;
}

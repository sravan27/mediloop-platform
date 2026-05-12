import { cn } from "@/lib/utils";

/** Pastel gradient + text pairs; index chosen from user id hash (stable per user). */
const TONE_CLASS_SUFFIXES = [
  "from-indigo-200 to-indigo-300 text-indigo-950",
  "from-sky-200 to-sky-300 text-sky-950",
  "from-teal-200 to-teal-300 text-teal-950",
  "from-amber-200 to-amber-300 text-amber-950",
  "from-orange-200 to-orange-300 text-orange-950",
  "from-rose-200 to-rose-300 text-rose-950",
  "from-blue-200 to-blue-300 text-blue-950",
  "from-cyan-200 to-cyan-300 text-cyan-950",
  "from-stone-200 to-stone-300 text-stone-900",
  "from-neutral-200 to-neutral-300 text-neutral-900",
  "from-red-200 to-red-300 text-red-950",
  "from-yellow-200 to-yellow-300 text-yellow-950",
] as const;

function hashUserId(userId: string): number {
  let h = 0;
  for (let i = 0; i < userId.length; i++) {
    h = Math.imul(31, h) + userId.charCodeAt(i);
  }
  return h;
}

/** Tailwind classes for avatar circle background + initials color (same for all avatars of that user). */
export function avatarToneClassForUserId(userId: string | null | undefined): string {
  const key = userId?.trim();
  if (!key) {
    return "bg-gradient-to-br from-slate-200 to-slate-300 text-slate-700";
  }
  const idx = Math.abs(hashUserId(key)) % TONE_CLASS_SUFFIXES.length;
  return cn("bg-gradient-to-br", TONE_CLASS_SUFFIXES[idx]);
}

/**
 * Skype-style online dot: reads clearly on any avatar gradient (white ring separates from fill).
 * Size classes should be applied on the element (e.g. h-3.5 w-3.5).
 */
export const avatarPresenceDotClass =
  "rounded-full bg-emerald-500 ring-2 ring-white shadow-sm";

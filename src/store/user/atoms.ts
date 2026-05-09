
import { atom } from 'recoil';

/**
 * Signed-in user “available” / online indicator (green vs gray dot).
 * Drives header `UserAvatar` and every other avatar that represents the current user.
 * Toggle by clicking the status dot on your avatar (see `UserAvatar`).
 */
export const userSelfPresenceAvailableAtom = atom<boolean>({
  key: 'userSelfPresenceAvailable_v1',
  default: true,
});

// User avatar state
export const userAvatarState = atom({
  key: 'userAvatarState_v1', // Updated key to prevent duplicates
  default: null as string | null,
});

// Pharmacy logo state
export const pharmacyLogoState = atom({
  key: 'pharmacyLogoState_v1', // Updated key to prevent duplicates
  default: null as string | null,
});

import { useRecoilValue } from "recoil";
import { useAuth } from "@/hooks/auth/useAuth";
import { userAvatarState } from "@/store/user/atoms";

/** Signed-in user headshot: optimistic Recoil URL after upload, else profile. */
export function useCurrentUserHeadshotUrl(): string | null {
  const { profile } = useAuth();
  const fromAtom = useRecoilValue(userAvatarState);
  return fromAtom ?? profile?.avatar_url ?? null;
}

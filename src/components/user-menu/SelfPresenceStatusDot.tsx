import { useRecoilValue, useSetRecoilState } from "recoil";
import { userSelfPresenceAvailableAtom } from "@/store/user/atoms";
import { cn } from "@/lib/utils";
import { avatarPresenceDotClass } from "@/lib/avatarTone";

const sizeClasses = {
  sm: "h-2.5 w-2.5",
  md: "h-3 w-3",
  lg: "h-3.5 w-3.5",
};

/**
 * Same availability dot as {@link UserAvatar} / header — reads `userSelfPresenceAvailableAtom`.
 * Click toggles availability (syncs everywhere). Use only on the signed-in user’s avatar.
 */
export function SelfPresenceStatusDot({
  size = "md",
  className,
}: {
  size?: keyof typeof sizeClasses;
  className?: string;
}) {
  const available = useRecoilValue(userSelfPresenceAvailableAtom);
  const setAvailable = useSetRecoilState(userSelfPresenceAvailableAtom);
  return (
    <span
      role="presentation"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setAvailable((v) => !v);
      }}
      className={cn(
        "absolute bottom-0 right-0 z-10 cursor-pointer",
        sizeClasses[size],
        avatarPresenceDotClass,
        !available && "!bg-slate-400 !ring-slate-200",
        className,
      )}
      title="Toggle availability"
      data-testid="self-presence-dot"
    />
  );
}

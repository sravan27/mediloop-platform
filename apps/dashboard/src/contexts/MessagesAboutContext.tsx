import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { ClinicalDirectConversation } from "@/types/clinical";

export type MessagesAboutPayload = {
  selected: ClinicalDirectConversation | null;
  pharmacyPatientName: string | null;
};

export const MessagesAboutStateContext = createContext<{
  about: MessagesAboutPayload | null;
  setAbout: (v: MessagesAboutPayload | null) => void;
} | null>(null);

export function MessagesAboutProvider({ children }: { children: ReactNode }) {
  const [about, setAbout] = useState<MessagesAboutPayload | null>(null);
  const value = useMemo(() => ({ about, setAbout }), [about]);
  return (
    <MessagesAboutStateContext.Provider value={value}>{children}</MessagesAboutStateContext.Provider>
  );
}

export function useMessagesAbout(): {
  about: MessagesAboutPayload | null;
  setAbout: (v: MessagesAboutPayload | null) => void;
} {
  const ctx = useContext(MessagesAboutStateContext);
  if (!ctx) {
    throw new Error("useMessagesAbout must be used within MessagesAboutProvider");
  }
  return ctx;
}

export function useOptionalMessagesAboutState(): {
  about: MessagesAboutPayload | null;
} {
  const ctx = useContext(MessagesAboutStateContext);
  return { about: ctx?.about ?? null };
}

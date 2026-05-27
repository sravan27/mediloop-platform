import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Thin outline shield + check (matches access-denied footer reference). */
function FooterTrustShield() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 text-teal-600"
      aria-hidden
    >
      <path
        d="M12 2.5 4.5 5.2v5.1c0 4.1 2.9 7.9 7.5 9.2 4.6-1.3 7.5-5.1 7.5-9.2V5.2L12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M8.5 12.2 11 14.7l4.8-4.8"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const mediloopLockupSrc = () =>
  `${import.meta.env.BASE_URL}images/mediloop-lockup.svg?v=1`;

const accessDeniedHeroSrc = () =>
  `${import.meta.env.BASE_URL}images/access-denied-hero.png`;

function AccessDeniedHero() {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div className="flex justify-center py-4" aria-hidden>
        <svg
          className="h-28 w-28 text-emerald-600/35"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          aria-hidden
        >
          <path d="M12 2.5 4.5 5.2v5.1c0 4.1 2.9 7.9 7.5 9.2 4.6-1.3 7.5-5.1 7.5-9.2V5.2L12 2.5Z" />
        </svg>
      </div>
    );
  }

  return (
    <div className="mb-2 flex justify-center">
      <img
        src={accessDeniedHeroSrc()}
        alt=""
        width={320}
        height={280}
        className="h-auto max-h-64 w-full max-w-sm object-contain select-none"
        decoding="async"
        onError={() => setImgFailed(true)}
      />
    </div>
  );
}

export interface AccessDeniedPageProps {
  title: string;
  description: ReactNode;
  actions: ReactNode;
  testId?: string;
}

/**
 * Shared access-denied shell (hero, lockup, footer). Used by generic RBAC denial
 * and portal-specific entry flows (e.g. supplier portal without membership).
 */
export function AccessDeniedPage({
  title,
  description,
  actions,
  testId = "access-denied",
}: AccessDeniedPageProps) {
  const [lockupFailed, setLockupFailed] = useState(false);

  return (
    <div
      className="relative flex min-h-screen flex-col bg-[#f4faf7] text-slate-900"
      data-testid={testId}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute -right-20 top-0 h-72 w-72 rounded-full bg-teal-200/30 blur-3xl" />
        <div className="absolute -left-16 bottom-0 h-80 w-80 rounded-full bg-emerald-200/25 blur-3xl" />
        <div className="absolute right-1/4 top-24 h-2 w-2 rounded-full bg-teal-400/40" />
        <div className="absolute right-1/3 top-40 h-1.5 w-1.5 rounded-full bg-teal-400/35" />
        <div className="absolute bottom-32 left-1/4 h-2 w-2 rounded-full bg-emerald-400/35" />
      </div>

      <header className="relative z-10 flex justify-center bg-[#f4faf7] pt-10 pb-6">
        {lockupFailed ? (
          <span className="text-xl font-semibold tracking-tight text-slate-800">
            Mediloop
          </span>
        ) : (
          <img
            src={mediloopLockupSrc()}
            alt="Mediloop"
            width={701}
            height={130}
            className="h-10 w-auto max-w-[min(280px,86vw)] object-contain object-center sm:h-11 md:h-12 lg:h-14"
            decoding="async"
            onError={() => setLockupFailed(true)}
          />
        )}
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center px-4 pb-16">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white p-8 shadow-xl shadow-slate-200/60">
          <AccessDeniedHero />
          <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {title}
          </h1>
          <div className="mt-3 text-center text-sm leading-relaxed text-slate-600 sm:text-base">
            {description}
          </div>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            {actions}
          </div>
        </div>
      </main>

      <footer className="relative z-10 mt-auto flex flex-col items-center gap-2 px-4 pb-10 text-center text-xs text-slate-500">
        <FooterTrustShield />
        <p>Your security and privacy are our priority.</p>
        <p>Thank you for helping us keep Mediloop secure.</p>
      </footer>
    </div>
  );
}

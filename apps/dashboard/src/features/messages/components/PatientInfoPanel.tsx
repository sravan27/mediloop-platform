import type { ElementType, ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  X,
  User,
  ShoppingBag,
  FileText,
  History,
  CalendarDays,
  HeartPulse,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { avatarPresenceDotClass, avatarToneClassForUserId } from "@/lib/avatarTone";
import { initialsFromDisplayName } from "../initials";
import type { ConversationContextUi, ConversationSummaryUi } from "../types";

type Props = {
  context: ConversationContextUi;
  conversation: ConversationSummaryUi | null;
  patientUserId?: string | null;
  onClose?: () => void;
  mobile?: boolean;
  /** Right drawer compact mode. */
  narrow?: boolean;
};

function Shortcut({
  icon: Icon,
  label,
  narrow = false,
}: {
  icon: ElementType;
  label: string;
  narrow?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5">
      <button
        type="button"
        aria-label={label}
        className={cn(
          "grid w-full place-items-center rounded-2xl border border-slate-200 bg-white shadow-[0_10px_24px_rgba(15,23,42,0.06)] transition hover:bg-slate-50",
          narrow ? "h-[52px]" : "h-14",
        )}
      >
        <Icon className="h-5 w-5 shrink-0 text-violet-700" />
      </button>
      <span className="w-full text-center text-xs font-semibold leading-tight text-violet-700">
        {label}
      </span>
    </div>
  );
}

function InfoCard({
  title,
  action,
  children,
  narrow = false,
}: {
  title: string;
  action?: string;
  children: ReactNode;
  narrow?: boolean;
}) {
  return (
    <section
      className={cn(
        "rounded-3xl border border-slate-200 bg-white text-left shadow-mediloop-demo-lg",
        narrow ? "p-4" : "p-5",
      )}
    >
      <div className={cn("flex items-center justify-between", narrow ? "mb-3" : "mb-4")}>
        <h3 className={cn("font-bold text-slate-950", narrow ? "text-[1.05rem]" : "text-base")}>
          {title}
        </h3>
        {action ? (
          <button type="button" className="text-sm font-bold text-violet-700">
            {action}
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function InfoLine({
  label,
  value,
  narrow = false,
}: {
  label: string;
  value: string;
  narrow?: boolean;
}) {
  return (
    <div className={cn(narrow ? "mb-3" : "mb-4")}>
      <p className="text-xs font-bold text-slate-600">{label}</p>
      <p
        className={cn(
          "mt-1 whitespace-pre-line text-slate-950",
          narrow ? "text-[0.95rem] leading-5" : "text-sm leading-5",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function MiniRow({
  title,
  subtitle,
  badge,
  amount,
  narrow = false,
}: {
  title: string;
  subtitle: string;
  badge: string;
  amount?: string;
  narrow?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between border-b border-slate-100 text-left last:border-b-0",
        narrow ? "py-2.5" : "py-3",
      )}
    >
      <div className="min-w-0 pr-2">
        <p className={cn("font-bold text-slate-950", narrow ? "text-[0.95rem]" : "text-sm")}>
          {title}
        </p>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      <div className="shrink-0 text-right">
        <span
          className={cn(
            "rounded-full px-3 py-1 text-xs font-bold",
            badge === "Processing"
              ? "bg-orange-100 text-orange-700"
              : "bg-emerald-100 text-emerald-700",
          )}
        >
          {badge}
        </span>
        {amount ? <p className="mt-2 text-sm font-bold">{amount}</p> : null}
      </div>
    </div>
  );
}

/**
 * Right column — classes match the chat-app demo. Placeholder clinical copy until
 * profile/orders APIs are fully wired.
 */
export function PatientInfoPanel({
  context,
  conversation,
  patientUserId,
  onClose,
  mobile = false,
  narrow = false,
}: Props) {
  const isDoctor = context === "doctor_patient";
  if (!conversation) {
    return (
      <aside
        className={cn(
          "flex h-full min-h-0 min-w-0 flex-col border-l border-slate-200 bg-white",
          mobile && "rounded-t-3xl border-l-0",
          narrow && "border-l-0",
        )}
      >
        <p className="p-5 text-sm text-slate-500">Select a conversation.</p>
      </aside>
    );
  }

  const patientsLink =
    patientUserId != null && patientUserId.length > 0
      ? `/dashboard?section=patients&patientId=${encodeURIComponent(patientUserId)}`
      : "/dashboard?section=patients";

  const headerInitials = initialsFromDisplayName(conversation.patientName);

  return (
    <aside
      className={cn(
        "flex h-full min-h-0 min-w-0 flex-col border-l border-slate-200 bg-white",
        mobile && "rounded-t-3xl border-l-0",
        narrow && "border-l-0",
      )}
    >
      <div className={cn("min-h-0 flex-1 overflow-y-auto", narrow ? "p-4" : "p-5")}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div
              className={cn(
                "relative grid h-16 w-16 shrink-0 place-items-center rounded-full text-lg font-semibold",
                avatarToneClassForUserId(conversation.counterpartUserId),
              )}
            >
              {headerInitials}
              {conversation.isOnline ? (
                <span
                  className={cn("absolute bottom-1 right-1 h-3.5 w-3.5", avatarPresenceDotClass)}
                />
              ) : null}
            </div>
            <div>
              <p className="text-lg font-bold text-slate-950">{conversation.patientName}</p>
              <p className="text-sm text-slate-500">
                Patient •{" "}
                {isDoctor ? conversation.patientMeta || "—" : conversation.patientMeta || "—"}
              </p>
            </div>
          </div>
          {onClose ? (
            <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center">
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>
        <div className={cn("mt-6 grid grid-cols-4", narrow ? "gap-2" : "gap-3")}>
          <Shortcut icon={User} label="Profile" narrow={narrow} />
          <Shortcut
            icon={isDoctor ? HeartPulse : ShoppingBag}
            label={isDoctor ? "Records" : "Orders"}
            narrow={narrow}
          />
          <Shortcut icon={FileText} label="Prescriptions" narrow={narrow} />
          <Shortcut
            icon={isDoctor ? CalendarDays : History}
            label={isDoctor ? "Appointments" : "History"}
            narrow={narrow}
          />
        </div>
        <div className="mt-6 flex flex-col gap-8">
        <InfoCard title="About" narrow={narrow}>
          <InfoLine
            label="Phone"
            value={isDoctor ? "+33 6 23 45 67 89" : "+33 6 12 34 56 78"}
            narrow={narrow}
          />
          <InfoLine
            label="Email"
            value={`${conversation.patientName.toLowerCase().replace(/\s+/g, ".")}@email.com`}
            narrow={narrow}
          />
          <InfoLine
            label="Address"
            value={
              isDoctor
                ? "45 Rue de la République,\n69002 Lyon, France"
                : "12 rue de la Paix,\n75002 Paris, France"
            }
            narrow={narrow}
          />
          {isDoctor ? <InfoLine label="Blood Type" value="A+" narrow={narrow} /> : null}
          {isDoctor && patientUserId ? (
            <Link
              to={patientsLink}
              className="mt-4 block text-left text-sm font-bold text-violet-700"
            >
              View full profile →
            </Link>
          ) : (
            <button type="button" className="mt-4 block w-full text-left text-sm font-bold text-violet-700">
              View full profile →
            </button>
          )}
        </InfoCard>
        {isDoctor ? (
          <InfoCard title="Upcoming Appointments" action="View all" narrow={narrow}>
            <MiniRow
              title="Follow-up Consultation"
              subtitle="May 20, 2024 • 10:30 AM"
              badge="Confirmed"
              narrow={narrow}
            />
            <MiniRow
              title="Blood Test Review"
              subtitle="May 27, 2024 • 09:00 AM"
              badge="Scheduled"
              narrow={narrow}
            />
          </InfoCard>
        ) : (
          <InfoCard title="Recent Orders" action="View all" narrow={narrow}>
            <MiniRow title="Order #12345" subtitle="May 10, 2024" badge="Delivered" amount="€42.00" narrow={narrow} />
            <MiniRow title="Order #12312" subtitle="Apr 28, 2024" badge="Delivered" amount="€25.90" narrow={narrow} />
            <MiniRow title="Order #12287" subtitle="Apr 15, 2024" badge="Processing" amount="€18.50" narrow={narrow} />
          </InfoCard>
        )}
        <InfoCard title="Notes" action="+ Add Note" narrow={narrow}>
          <p className={cn("text-slate-700", narrow ? "text-[0.95rem] leading-5" : "text-sm leading-6")}>
            {isDoctor
              ? "Patient has a history of mild asthma. Allergic to penicillin."
              : "Patient is sensitive to penicillin. Prefers natural products."}
          </p>
          <p className={cn("text-left text-xs text-slate-500", narrow ? "mt-4" : "mt-5")}>
            Last updated: Apr 20, 2024
          </p>
        </InfoCard>
        </div>
      </div>
    </aside>
  );
}

import { buildAuthHeaders } from "@/lib/activeContext";
import type { Activity } from "@/hooks/activity/types";
import type {
  ClinicalDirectConversation,
  ClinicalDirectMessage,
  ConnectionStatus,
  Teleconsultation,
  TeleconsultationChatMessage,
  TeleconsultationJitsiAccessResponse,
} from "@/types/clinical";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

async function authHeaders(): Promise<HeadersInit> {
  return buildAuthHeaders({ "Content-Type": "application/json" });
}

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json().catch(() => ({}))) as T;
}

async function requireOk<T extends { error?: string }>(
  res: Response,
  data: T,
): Promise<T> {
  if (!res.ok) {
    throw new Error(data.error || res.statusText);
  }
  return data;
}

export interface ApiPrescriptionRow {
  id: string;
  doctor_id?: string;
  patient_id?: string;
  medication_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  notes?: string | null;
  status?: string;
  created_at: string;
  updated_at?: string;
  doctor_full_name?: string | null;
  patient_full_name?: string | null;
  /** Patient-facing list/detail; omitted for doctor/pharmacist raw rows may still include tenant ids. */
  issued_by_workspace_name?: string | null;
  professional_tenant_id?: string | null;
  created_by_membership_id?: string | null;
}

export interface CreatePrescriptionInput {
  patient_id: string;
  medication_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  notes?: string | null;
  status?: "draft" | "active" | "completed";
}

export type UpdatePrescriptionInput = Partial<{
  medication_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  notes: string | null;
  status: "draft" | "active" | "completed";
}>;

export interface CreateTeleconsultationInput {
  patient_id: string;
  start_time: string;
  end_time: string;
  reason?: string | null;
  room_id?: string | null;
  status?: "pending" | "confirmed" | "cancelled" | "completed";
  /** When the caller is a pharmacist, the doctor in the active workspace this booking is for. */
  doctor_id?: string | null;
}

export interface BankHolidayApiRow {
  id: string;
  country: string;
  holiday_name: string;
  holiday_date: string;
  created_at?: string;
  updated_at?: string;
}

export interface WorkspaceDoctorApiRow {
  id: string;
  full_name: string | null;
}

export type PatchTeleconsultationInput = Partial<{
  status: Teleconsultation["status"];
  reason: string;
  room_id: string;
  start_time: string;
  end_time: string;
}>;

export interface DoctorPatientConnectionRow {
  id: string;
  doctor_id: string;
  patient_id: string;
  status: ConnectionStatus;
  created_at: string;
  updated_at: string;
  /** Patient-designated primary GP among accepted connections. */
  is_primary_gp?: boolean;
  professional_tenant_id?: string | null;
  created_by_membership_id?: string | null;
  doctor?: {
    id: string;
    full_name: string;
    email: string | null;
    license_number?: string | null;
  };
  patient?: {
    id: string;
    full_name: string;
    email: string | null;
  };
}

export interface PlatformClinicalStats {
  prescriptions_count: number;
  teleconsultations_count: number;
  connections_count: number;
  orders_count: number;
  pharmacies_count: number;
  doctors_count: number;
}

/** GET /api/clinical/doctor-home — doctor + active workspace (tenant-scoped clinical aggregates). */
export interface DoctorHomeResponse {
  stats: {
    total_patients: number;
    active_teleconsultations: number;
    active_consultations: number;
    active_prescriptions: number;
    percent_change: number;
  };
  recent_patients: Array<{
    id: string;
    full_name: string;
    avatar_url: string | null;
    created_at: string;
  }>;
  activities: Activity[];
}

export async function fetchDoctorHomeApi(): Promise<DoctorHomeResponse> {
  const res = await fetch(`${API_BASE}/api/clinical/doctor-home`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<DoctorHomeResponse & { error?: string }>(res);
  await requireOk(res, data as { error?: string });
  return {
    stats: {
      total_patients: Number(data.stats?.total_patients ?? 0),
      active_teleconsultations: Number(data.stats?.active_teleconsultations ?? 0),
      active_consultations: Number(data.stats?.active_consultations ?? 0),
      active_prescriptions: Number(data.stats?.active_prescriptions ?? 0),
      percent_change: Number(data.stats?.percent_change ?? 0),
    },
    recent_patients: data.recent_patients ?? [],
    activities: (data.activities ?? []) as Activity[],
  };
}

/** Row shape from GET/PUT doctor-availability (Neon). */
export interface DoctorAvailabilityApiRow {
  id: string;
  doctor_id: string;
  /**
   * Slice 9g — the workplace this row belongs to. Legacy rows are
   * NULL until they're backfilled; the booking surface still treats
   * those as "applies to my primary workplace".
   */
  tenant_id: string | null;
  day_of_week: number;
  start_time: string | null;
  end_time: string | null;
  additional_time_slots: unknown;
  is_available: boolean;
  appointment_type: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Slice 9g — when GET / PUT / bulk-replace return a 409 because the
 * doctor's new schedule overlaps another workplace, the backend
 * sends a structured payload describing the conflicting slot. The
 * Workplaces UI surfaces those details so the doctor knows exactly
 * which workplace to fix.
 */
export interface DoctorAvailabilityConflict {
  rowId: string;
  tenantId: string | null;
  tenantName: string | null;
  dayOfWeek: number | null;
  startTime: string;
  endTime: string;
}

export class DoctorAvailabilityConflictError extends Error {
  conflict: DoctorAvailabilityConflict;
  constructor(message: string, conflict: DoctorAvailabilityConflict) {
    super(message);
    this.name = "DoctorAvailabilityConflictError";
    this.conflict = conflict;
  }
}

async function readAvailabilityErrorOrThrow<TBody>(
  res: Response,
): Promise<TBody> {
  const data = await parseJson<
    TBody & { error?: string; conflict?: DoctorAvailabilityConflict }
  >(res);
  if (!res.ok) {
    if (res.status === 409 && data?.conflict) {
      throw new DoctorAvailabilityConflictError(
        data.error ||
          "This availability overlaps with another workplace's slot for the same day",
        data.conflict,
      );
    }
    await requireOk(res, data as { error?: string });
  }
  return data as TBody;
}

export async function fetchDoctorAvailabilityApi(
  doctorId: string,
  appointmentType: string = "teleconsultation",
  tenantId?: string | null,
): Promise<DoctorAvailabilityApiRow[]> {
  const q = new URLSearchParams();
  q.set("doctor_id", doctorId);
  q.set("appointment_type", appointmentType);
  if (tenantId) q.set("tenant_id", tenantId);
  const res = await fetch(
    `${API_BASE}/api/clinical/doctor-availability?${q.toString()}`,
    { method: "GET", headers: await authHeaders() },
  );
  const data = await readAvailabilityErrorOrThrow<{
    availability?: DoctorAvailabilityApiRow[];
  }>(res);
  return data.availability ?? [];
}

export async function upsertDoctorAvailabilityDayApi(body: {
  id?: string;
  day_of_week: number;
  is_available: boolean;
  start_time: string;
  end_time: string;
  additional_time_slots: Array<{ startTime: string; endTime: string }> | null;
  appointment_type: string;
  /** Slice 9g — workplace this slot belongs to. */
  tenant_id?: string | null;
}): Promise<DoctorAvailabilityApiRow> {
  const res = await fetch(`${API_BASE}/api/clinical/doctor-availability`, {
    method: "PUT",
    headers: await authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await readAvailabilityErrorOrThrow<{
    availability?: DoctorAvailabilityApiRow;
  }>(res);
  if (!data.availability) throw new Error("Missing availability in response");
  return data.availability;
}

export async function bulkReplaceDoctorAvailabilityApi(body: {
  appointment_type: string;
  /** Slice 9g — workplace whose schedule is being replaced. */
  tenant_id?: string | null;
  rows: Array<{
    day_of_week: number;
    is_available: boolean;
    start_time: string;
    end_time: string;
    additional_time_slots: Array<{ startTime: string; endTime: string }> | null;
  }>;
}): Promise<DoctorAvailabilityApiRow[]> {
  const res = await fetch(
    `${API_BASE}/api/clinical/doctor-availability/bulk-replace`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(body),
    },
  );
  const data = await readAvailabilityErrorOrThrow<{
    availability?: DoctorAvailabilityApiRow[];
  }>(res);
  return data.availability ?? [];
}

/** Workspace-scoped pharmacy home metrics (Neon / active tenant). */
export interface PharmacyDashboardStats {
  total_patients: number;
  pending_orders: number;
  monthly_revenue: number;
  total_prescriptions: number;
}

export interface PharmacyPatientRow {
  id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
}

/** Public aggregate counts (no auth). */
export async function fetchPlatformClinicalStatsApi(): Promise<PlatformClinicalStats> {
  const res = await fetch(`${API_BASE}/api/clinical/platform-stats`);
  const data = await parseJson<PlatformClinicalStats & { error?: string }>(res);
  await requireOk(res, data as { error?: string });
  return data;
}

/** GET /api/clinical/pharmacy-dashboard-stats — pharmacist + active workspace context headers. */
export async function fetchPharmacyDashboardStatsApi(): Promise<PharmacyDashboardStats> {
  const res = await fetch(`${API_BASE}/api/clinical/pharmacy-dashboard-stats`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<PharmacyDashboardStats & { error?: string }>(res);
  await requireOk(res, data as { error?: string });
  return {
    total_patients: Number(data.total_patients ?? 0),
    pending_orders: Number(data.pending_orders ?? 0),
    monthly_revenue: Number(data.monthly_revenue ?? 0),
    total_prescriptions: Number(data.total_prescriptions ?? 0),
  };
}

/** GET /api/clinical/pharmacy-patients — distinct patients with Rx in active workspace. */
export async function fetchPharmacyPatientsApi(): Promise<PharmacyPatientRow[]> {
  const res = await fetch(`${API_BASE}/api/clinical/pharmacy-patients`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{ patients?: PharmacyPatientRow[]; error?: string }>(
    res,
  );
  await requireOk(res, data as { error?: string });
  return data.patients ?? [];
}

/** GET /api/clinical/pharmacy-patients/:id — patient row if linked via workspace prescriptions. */
export async function fetchPharmacyPatientByIdApi(
  patientId: string,
): Promise<PharmacyPatientRow> {
  const res = await fetch(
    `${API_BASE}/api/clinical/pharmacy-patients/${encodeURIComponent(patientId)}`,
    { method: "GET", headers: await authHeaders() },
  );
  const data = await parseJson<{ patient?: PharmacyPatientRow; error?: string }>(
    res,
  );
  await requireOk(res, data as { error?: string });
  if (!data.patient?.id) throw new Error("Missing patient in response");
  return data.patient;
}

export async function fetchPrescriptionByIdApi(
  id: string,
): Promise<ApiPrescriptionRow> {
  const res = await fetch(`${API_BASE}/api/clinical/legacy/prescriptions/${encodeURIComponent(id)}`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{ prescription?: ApiPrescriptionRow; error?: string }>(
    res,
  );
  await requireOk(res, data);
  if (!data.prescription) throw new Error("Missing prescription in response");
  return data.prescription;
}

export async function deletePrescriptionApi(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/clinical/legacy/prescriptions/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  const data = await parseJson<{ error?: string }>(res);
  await requireOk(res, data);
}

export async function fetchPrescriptionsApi(): Promise<ApiPrescriptionRow[]> {
  const res = await fetch(`${API_BASE}/api/clinical/legacy/prescriptions`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{ prescriptions?: ApiPrescriptionRow[]; error?: string }>(
    res,
  );
  await requireOk(res, data);
  return data.prescriptions ?? [];
}

/** POST /api/clinical/legacy/prescriptions — doctor; requires active workspace (context headers). */
export async function createPrescriptionApi(
  body: CreatePrescriptionInput,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${API_BASE}/api/clinical/legacy/prescriptions`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson<{ prescription?: Record<string, unknown>; error?: string }>(
    res,
  );
  await requireOk(res, data);
  if (!data.prescription) throw new Error("Missing prescription in response");
  return data.prescription;
}

/** PUT /api/clinical/legacy/prescriptions/:id — doctor; tenant-scoped update. */
export async function updatePrescriptionApi(
  id: string,
  body: UpdatePrescriptionInput,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${API_BASE}/api/clinical/legacy/prescriptions/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: await authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson<{ prescription?: Record<string, unknown>; error?: string }>(
    res,
  );
  await requireOk(res, data);
  if (!data.prescription) throw new Error("Missing prescription in response");
  return data.prescription;
}

/**
 * List teleconsultations. Pass `forDoctorId` for pharmacist/staff calendar views
 * (backend enforces same workspace membership).
 */
/** GET /api/teleconsultations/:id — single row (doctor workspace-scoped or patient own). */
export async function fetchTeleconsultationByIdApi(
  id: string,
): Promise<Teleconsultation> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(id)}`,
    {
      method: "GET",
      headers: await authHeaders(),
    },
  );
  const data = await parseJson<{ consultation?: Teleconsultation; error?: string }>(
    res,
  );
  await requireOk(res, data);
  if (!data.consultation) throw new Error("Missing consultation in response");
  return data.consultation;
}

/** POST /api/teleconsultations/:id/jitsi/access-token — Jitsi JWT + room (backend-owned). */
export async function postTeleconsultationJitsiAccessTokenApi(
  teleconsultationId: string,
): Promise<TeleconsultationJitsiAccessResponse> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/jitsi/access-token`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ client: "web" }),
    },
  );
  const data = await parseJson<
    TeleconsultationJitsiAccessResponse & { error?: string }
  >(res);
  await requireOk(res, data);
  return data as TeleconsultationJitsiAccessResponse;
}

/** GET /api/teleconsultations/:id/chat/messages — Mediloop-hosted thread (HDS path; no Jitsi chat). */
export async function fetchTeleconsultationChatMessagesApi(
  teleconsultationId: string,
  options?: { limit?: number },
): Promise<TeleconsultationChatMessage[]> {
  const q = new URLSearchParams();
  if (options?.limit != null) {
    q.set("limit", String(Math.min(200, Math.max(1, options.limit))));
  }
  const qs = q.toString();
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/chat/messages${
      qs ? `?${qs}` : ""
    }`,
    { method: "GET", headers: await authHeaders() },
  );
  const data = await parseJson<{
    messages?: TeleconsultationChatMessage[];
    error?: string;
  }>(res);
  await requireOk(res, data);
  return data.messages ?? [];
}

/** POST /api/teleconsultations/:id/chat/messages */
export async function postTeleconsultationChatMessageApi(
  teleconsultationId: string,
  body: string,
): Promise<TeleconsultationChatMessage> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/chat/messages`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ body }),
    },
  );
  const data = await parseJson<{
    message?: TeleconsultationChatMessage;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.message) throw new Error("Missing message in response");
  return data.message;
}

/** GET /api/clinical/conversations */
export async function fetchClinicalConversationsApi(options?: {
  q?: string;
  unreadOnly?: boolean;
}): Promise<ClinicalDirectConversation[]> {
  const q = new URLSearchParams();
  if (options?.q?.trim()) q.set("q", options.q.trim());
  if (options?.unreadOnly) q.set("unreadOnly", "true");
  const qs = q.toString();
  const res = await fetch(
    `${API_BASE}/api/clinical/conversations${qs ? `?${qs}` : ""}`,
    { method: "GET", headers: await authHeaders() },
  );
  const data = await parseJson<{
    conversations?: ClinicalDirectConversation[];
    error?: string;
  }>(res);
  await requireOk(res, data);
  return data.conversations ?? [];
}

/** POST /api/clinical/conversations/ensure */
export async function ensureClinicalConversationApi(
  body:
    | { patientId: string }
    | {
        professionalId: string;
        context: "doctor_patient" | "pharmacist_patient";
      },
): Promise<ClinicalDirectConversation> {
  const res = await fetch(`${API_BASE}/api/clinical/conversations/ensure`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson<{
    conversation?: ClinicalDirectConversation;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.conversation) throw new Error("Missing conversation in response");
  return data.conversation;
}

/** GET /api/clinical/conversations/:id/messages */
export async function fetchClinicalConversationMessagesApi(
  conversationId: string,
  options?: { limit?: number; before?: string },
): Promise<ClinicalDirectMessage[]> {
  const q = new URLSearchParams();
  if (options?.limit != null) q.set("limit", String(options.limit));
  if (options?.before) q.set("before", options.before);
  const qs = q.toString();
  const res = await fetch(
    `${API_BASE}/api/clinical/conversations/${encodeURIComponent(conversationId)}/messages${
      qs ? `?${qs}` : ""
    }`,
    { method: "GET", headers: await authHeaders() },
  );
  const data = await parseJson<{ messages?: ClinicalDirectMessage[]; error?: string }>(
    res,
  );
  await requireOk(res, data);
  return data.messages ?? [];
}

/** POST /api/clinical/conversations/:id/messages */
export async function postClinicalConversationMessageApi(
  conversationId: string,
  body: string,
): Promise<ClinicalDirectMessage> {
  const res = await fetch(
    `${API_BASE}/api/clinical/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ body }),
    },
  );
  const data = await parseJson<{ message?: ClinicalDirectMessage; error?: string }>(res);
  await requireOk(res, data);
  if (!data.message) throw new Error("Missing message in response");
  return data.message;
}

/** PATCH /api/clinical/conversations/:id/read */
export async function patchClinicalConversationReadApi(
  conversationId: string,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/clinical/conversations/${encodeURIComponent(conversationId)}/read`,
    {
      method: "PATCH",
      headers: await authHeaders(),
    },
  );
  const data = await parseJson<{ error?: string }>(res);
  await requireOk(res, data);
}

export interface TeleconsultationChatAudioPresignResponse {
  message_id: string;
  key: string;
  put_url: string;
  content_type: string;
  max_bytes: number;
}

export async function postTeleconsultationChatAudioPresignApi(
  teleconsultationId: string,
  body: { content_type?: string },
): Promise<TeleconsultationChatAudioPresignResponse> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/chat/audio/presign`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(body),
    },
  );
  const data = await parseJson<TeleconsultationChatAudioPresignResponse & { error?: string }>(res);
  await requireOk(res, data);
  return data;
}

export async function postTeleconsultationChatAudioCompleteApi(
  teleconsultationId: string,
  body: {
    key: string;
    content_type: string;
    duration_ms?: number;
    waveform?: number[];
  },
): Promise<TeleconsultationChatMessage> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/chat/audio/complete`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(body),
    },
  );
  const data = await parseJson<{
    message?: TeleconsultationChatMessage;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.message) throw new Error("Missing message in response");
  return data.message;
}

export interface TeleconsultationChatFilePresignResponse {
  message_id: string;
  key: string;
  put_url: string;
  content_type: string;
  max_bytes: number;
  filename: string;
}

/** POST /api/teleconsultations/:id/chat/file/presign */
export async function postTeleconsultationChatFilePresignApi(
  teleconsultationId: string,
  body: { content_type: string; filename: string; byte_length: number },
): Promise<TeleconsultationChatFilePresignResponse> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/chat/file/presign`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(body),
    },
  );
  const data = await parseJson<TeleconsultationChatFilePresignResponse & { error?: string }>(res);
  await requireOk(res, data);
  return data;
}

export async function postTeleconsultationChatFileCompleteApi(
  teleconsultationId: string,
  body: { key: string; content_type: string; filename: string; byte_length: number },
): Promise<TeleconsultationChatMessage> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/chat/file/complete`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(body),
    },
  );
  const data = await parseJson<{
    message?: TeleconsultationChatMessage;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.message) throw new Error("Missing message in response");
  return data.message;
}

export interface BusyConsultationSlot {
  id: string;
  start_time: string;
  end_time: string;
  appointment_kind?: "teleconsultation" | "in-person";
}

/** Patient: anonymous busy intervals for a connected doctor (same workspace as connection). */
export async function fetchPatientDoctorBusySlotsApi(
  doctorId: string,
  appointmentType: "teleconsultation" | "in-person" | "both" = "teleconsultation",
): Promise<BusyConsultationSlot[]> {
  const q = new URLSearchParams({
    doctor_id: doctorId,
    appointment_type: appointmentType,
  });
  const res = await fetch(
    `${API_BASE}/api/clinical/patient/doctor-busy-slots?${q.toString()}`,
    { method: "GET", headers: await authHeaders() },
  );
  const data = await parseJson<{ slots?: BusyConsultationSlot[]; error?: string }>(
    res,
  );
  await requireOk(res, data);
  return data.slots ?? [];
}

export interface PatientConsultationBookingInput {
  doctor_id: string;
  start_time: string;
  end_time: string;
  appointment_type: "teleconsultation" | "in-person";
  title: string;
  reason: string;
  duration_minutes: number;
  reminder?: string;
}

export async function createPatientConsultationBookingApi(
  body: PatientConsultationBookingInput,
): Promise<Teleconsultation> {
  const res = await fetch(`${API_BASE}/api/clinical/patient/consultation-bookings`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson<{ consultation?: Teleconsultation; error?: string }>(
    res,
  );
  await requireOk(res, data);
  if (!data.consultation) throw new Error("Missing consultation in response");
  return data.consultation;
}

export async function fetchTeleconsultationsApi(
  forDoctorId?: string,
): Promise<Teleconsultation[]> {
  const q =
    forDoctorId && forDoctorId.length > 0
      ? `?for_doctor_id=${encodeURIComponent(forDoctorId)}`
      : "";
  const res = await fetch(`${API_BASE}/api/teleconsultations${q}`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{ consultations?: Teleconsultation[]; error?: string }>(
    res,
  );
  await requireOk(res, data);
  return data.consultations ?? [];
}

/** POST /api/teleconsultations — doctor; sets attribution from active context. */
export async function createTeleconsultationApi(
  body: CreateTeleconsultationInput,
): Promise<Teleconsultation> {
  const res = await fetch(`${API_BASE}/api/teleconsultations`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await parseJson<{ consultation?: Teleconsultation; error?: string }>(res);
  await requireOk(res, data);
  if (!data.consultation) throw new Error("Missing consultation in response");
  return data.consultation;
}

/** PATCH /api/teleconsultations/:id — doctor (fields below) or patient (status cancelled only). */
export async function patchTeleconsultationApi(
  id: string,
  body: PatchTeleconsultationInput,
): Promise<Teleconsultation> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: await authHeaders(),
      body: JSON.stringify(body),
    },
  );
  const data = await parseJson<{ consultation?: Teleconsultation; error?: string }>(res);
  await requireOk(res, data);
  if (!data.consultation) throw new Error("Missing consultation in response");
  return data.consultation;
}

export interface TeleconsultationRescheduleRequestRow {
  id: string;
  teleconsultation_id: string;
  status: string;
}

/** POST /api/teleconsultations/:id/reschedule-requests — patient or doctor proposes new times. */
export async function postTeleconsultationRescheduleRequestApi(
  teleconsultationId: string,
  body: {
    requested_start_time: string;
    requested_end_time: string;
    reason?: string | null;
  },
): Promise<TeleconsultationRescheduleRequestRow> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/reschedule-requests`,
    {
      method: "POST",
      headers: await authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    },
  );
  const data = await parseJson<{
    reschedule_request?: TeleconsultationRescheduleRequestRow;
    error?: string;
    message?: string;
  }>(res);
  if (!res.ok) {
    const msg =
      (typeof data.message === "string" && data.message.trim()) ||
      data.error ||
      res.statusText;
    throw new Error(msg);
  }
  if (!data.reschedule_request) {
    throw new Error("Missing reschedule_request in response");
  }
  return data.reschedule_request;
}

/** POST .../reschedule-requests/:requestId/approve */
export async function postTeleconsultationRescheduleApproveApi(
  teleconsultationId: string,
  rescheduleRequestId: string,
  body?: { decision_reason?: string | null },
): Promise<Teleconsultation> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/reschedule-requests/${encodeURIComponent(rescheduleRequestId)}/approve`,
    {
      method: "POST",
      headers: await authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body ?? {}),
    },
  );
  const data = await parseJson<{
    consultation?: Teleconsultation;
    error?: string;
    message?: string;
  }>(res);
  if (!res.ok) {
    const msg =
      (typeof data.message === "string" && data.message.trim()) ||
      data.error ||
      res.statusText;
    throw new Error(msg);
  }
  if (!data.consultation) throw new Error("Missing consultation in response");
  return data.consultation;
}

/** POST .../reschedule-requests/:requestId/deny */
export async function postTeleconsultationRescheduleDenyApi(
  teleconsultationId: string,
  rescheduleRequestId: string,
  body?: { decision_reason?: string | null },
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(teleconsultationId)}/reschedule-requests/${encodeURIComponent(rescheduleRequestId)}/deny`,
    {
      method: "POST",
      headers: await authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body ?? {}),
    },
  );
  const data = await parseJson<{ ok?: boolean; error?: string; message?: string }>(res);
  if (!res.ok) {
    const msg =
      (typeof data.message === "string" && data.message.trim()) ||
      data.error ||
      res.statusText;
    throw new Error(msg);
  }
}

/** POST /api/teleconsultations/:id/video-session/start — first Jitsi join (server time). */
export async function postTeleconsultationVideoSessionStartApi(
  id: string,
): Promise<Teleconsultation> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(id)}/video-session/start`,
    { method: "POST", headers: await authHeaders() },
  );
  const data = await parseJson<{ consultation?: Teleconsultation; error?: string }>(res);
  await requireOk(res, data);
  if (!data.consultation) throw new Error("Missing consultation in response");
  return data.consultation;
}

/** POST /api/teleconsultations/:id/video-session/end — scheduled end / hangup (server time). */
export async function postTeleconsultationVideoSessionEndApi(
  id: string,
): Promise<Teleconsultation> {
  const res = await fetch(
    `${API_BASE}/api/teleconsultations/${encodeURIComponent(id)}/video-session/end`,
    { method: "POST", headers: await authHeaders() },
  );
  const data = await parseJson<{ consultation?: Teleconsultation; error?: string }>(res);
  await requireOk(res, data);
  if (!data.consultation) throw new Error("Missing consultation in response");
  return data.consultation;
}

/** GET /api/clinical/bank-holidays?country= — Neon-backed reference data for calendars. */
export async function fetchBankHolidaysApi(
  country: string,
): Promise<BankHolidayApiRow[]> {
  const res = await fetch(
    `${API_BASE}/api/clinical/bank-holidays?country=${encodeURIComponent(country)}`,
    { method: "GET", headers: await authHeaders() },
  );
  const data = await parseJson<{
    holidays?: BankHolidayApiRow[];
    error?: string;
  }>(res);
  await requireOk(res, data);
  return data.holidays ?? [];
}

/** GET /api/clinical/cabinet-planning/feed — doctor + active workspace; calendar events. */
export interface CabinetPlanningFeedEvent {
  id: string;
  resource_type: string;
  title: string;
  start: string;
  end: string;
  status: string;
  patient_name: string;
  appointment_kind: "teleconsultation" | "in-person";
}

export async function fetchCabinetPlanningFeedApi(
  fromIso: string,
  toIso: string,
): Promise<CabinetPlanningFeedEvent[]> {
  const q = new URLSearchParams({ from: fromIso, to: toIso });
  const res = await fetch(
    `${API_BASE}/api/clinical/cabinet-planning/feed?${q.toString()}`,
    { method: "GET", headers: await authHeaders() },
  );
  const data = await parseJson<{
    events?: CabinetPlanningFeedEvent[];
    error?: string;
  }>(res);
  await requireOk(res, data);
  return data.events ?? [];
}

/** GET /api/clinical/workspace-doctors — doctors sharing the active professional tenant. */
export async function fetchWorkspaceDoctorsApi(): Promise<
  WorkspaceDoctorApiRow[]
> {
  const res = await fetch(`${API_BASE}/api/clinical/workspace-doctors`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{
    doctors?: WorkspaceDoctorApiRow[];
    error?: string;
  }>(res);
  await requireOk(res, data);
  return data.doctors ?? [];
}

export async function fetchHasAcceptedDoctorApi(): Promise<boolean> {
  const res = await fetch(`${API_BASE}/api/clinical/has-accepted-doctor`, {
    method: "GET",
    headers: await authHeaders(),
  });
  if (!res.ok) {
    return false;
  }
  const data = (await res.json()) as { hasAcceptedDoctor?: boolean };
  return Boolean(data.hasAcceptedDoctor);
}

/** GET /api/clinical/doctor-patient-connections — scoped by role. */
export async function fetchDoctorPatientConnectionsApi(): Promise<
  DoctorPatientConnectionRow[]
> {
  const res = await fetch(`${API_BASE}/api/clinical/doctor-patient-connections`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{
    connections?: DoctorPatientConnectionRow[];
    error?: string;
  }>(res);
  await requireOk(res, data);
  return data.connections ?? [];
}

/** POST — doctor initiates; active workspace required. */
export async function createDoctorPatientConnectionApi(patientId: string): Promise<
  DoctorPatientConnectionRow
> {
  const res = await fetch(`${API_BASE}/api/clinical/doctor-patient-connections`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ patient_id: patientId }),
  });
  const data = await parseJson<{
    connection?: DoctorPatientConnectionRow;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.connection) throw new Error("Missing connection in response");
  return normalizeConnectionRow(data.connection);
}

/** POST — patient requests link to a doctor (pending). */
export async function requestDoctorConnectionAsPatientApi(
  doctorId: string,
): Promise<DoctorPatientConnectionRow> {
  const res = await fetch(`${API_BASE}/api/clinical/doctor-patient-connections`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ doctor_id: doctorId }),
  });
  const data = await parseJson<{
    connection?: DoctorPatientConnectionRow;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.connection) throw new Error("Missing connection in response");
  return normalizeConnectionRow(data.connection);
}

function normalizeConnectionRow(
  raw: DoctorPatientConnectionRow,
): DoctorPatientConnectionRow {
  const base = raw as Record<string, unknown>;
  const isPrimaryGp =
    typeof base.is_primary_gp === "boolean"
      ? base.is_primary_gp
      : Boolean(base.is_primary_gp);
  const withNested = base.doctor != null && base.patient != null
    ? ({ ...raw, is_primary_gp: isPrimaryGp } as DoctorPatientConnectionRow)
    : ({
        ...raw,
        is_primary_gp: isPrimaryGp,
        doctor: {
          id: raw.doctor_id,
          full_name: "Unknown Doctor",
          email: null,
          license_number: null,
        },
        patient: {
          id: raw.patient_id,
          full_name: "Unknown Patient",
          email: null,
        },
      } as DoctorPatientConnectionRow);
  return withNested;
}

/** PATCH /api/clinical/doctor-patient-connections/:id — patient or doctor; status accepted | rejected. */
export async function patchDoctorPatientConnectionApi(
  id: string,
  status: Extract<ConnectionStatus, "accepted" | "rejected">,
): Promise<DoctorPatientConnectionRow> {
  const res = await fetch(
    `${API_BASE}/api/clinical/doctor-patient-connections/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: await authHeaders(),
      body: JSON.stringify({ status }),
    },
  );
  const data = await parseJson<{
    connection?: DoctorPatientConnectionRow;
    error?: string;
  }>(res);
  await requireOk(res, data as { error?: string });
  if (!data.connection) throw new Error("Missing connection in response");
  return normalizeConnectionRow(data.connection);
}

/** Alias — patient responds to doctor-initiated request. */
export const respondToDoctorPatientConnectionApi = patchDoctorPatientConnectionApi;

/** POST /api/clinical/doctor-patient-connections/:id/primary-gp — patient only. */
export async function setDoctorPatientConnectionPrimaryGpApi(
  id: string,
): Promise<DoctorPatientConnectionRow> {
  const res = await fetch(
    `${API_BASE}/api/clinical/doctor-patient-connections/${encodeURIComponent(id)}/primary-gp`,
    {
      method: "POST",
      headers: await authHeaders(),
    },
  );
  const data = await parseJson<{
    connection?: DoctorPatientConnectionRow;
    error?: string;
  }>(res);
  await requireOk(res, data as { error?: string });
  if (!data.connection) throw new Error("Missing connection in response");
  return normalizeConnectionRow(data.connection);
}

/** DELETE /api/clinical/doctor-patient-connections/:id — patient or doctor (workspace-scoped). */
export async function deleteDoctorPatientConnectionApi(
  id: string,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/clinical/doctor-patient-connections/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: await authHeaders(),
    },
  );
  if (res.status === 204) return;
  if (res.status === 404) {
    const data = await parseJson<{ error?: string }>(res);
    throw new Error(data.error || "Connection not found");
  }
  const data = await parseJson<{ error?: string }>(res);
  await requireOk(res, data);
}

/** GET /api/clinical/patient/default-pharmacy — patient JWT only. */
export interface PatientDefaultPharmacyApiRow {
  id: string;
  name: string;
  address: string;
  city: string;
  postal_code: string;
  phone: string | null;
  hours: string | null;
  email: string | null;
  endorsed: boolean;
  created_at: string | null;
}

export async function fetchPatientDefaultPharmacyApi(): Promise<
  PatientDefaultPharmacyApiRow | null
> {
  const res = await fetch(
    `${API_BASE}/api/clinical/patient/default-pharmacy`,
    {
      method: "GET",
      headers: await authHeaders(),
    },
  );
  const data = await parseJson<{
    pharmacy?: PatientDefaultPharmacyApiRow | null;
    error?: string;
  }>(res);
  await requireOk(res, data);
  return data.pharmacy ?? null;
}

/** PUT /api/clinical/patient/default-pharmacy — `{ pharmacy_id: uuid | null }`. */
export async function putPatientDefaultPharmacyApi(
  pharmacyId: string | null,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/clinical/patient/default-pharmacy`,
    {
      method: "PUT",
      headers: await authHeaders(),
      body: JSON.stringify({ pharmacy_id: pharmacyId }),
    },
  );
  const data = await parseJson<{ ok?: boolean; error?: string }>(res);
  await requireOk(res, data);
}

export interface PatientAddressApiRow {
  id: string;
  user_id: string;
  street: string;
  city: string;
  postal_code: string;
  country: string;
  type: string;
  is_default: boolean;
}

/** Profile addresses (JWT). Route path still says `patient`; allowed roles include doctor/pharmacist. */
export async function fetchPatientAddressesApi(): Promise<
  PatientAddressApiRow[]
> {
  const res = await fetch(`${API_BASE}/api/clinical/patient/addresses`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{
    addresses?: PatientAddressApiRow[];
    error?: string;
  }>(res);
  await requireOk(res, data);
  return data.addresses ?? [];
}

export async function postPatientAddressApi(payload: {
  street: string;
  city: string;
  postal_code: string;
  country: string;
  type: "main" | "secondary" | "work";
  is_default?: boolean;
}): Promise<PatientAddressApiRow> {
  const res = await fetch(`${API_BASE}/api/clinical/patient/addresses`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{
    address?: PatientAddressApiRow;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.address) throw new Error("Missing address in response");
  return data.address;
}

export async function patchPatientAddressSetDefaultApi(
  addressId: string,
): Promise<PatientAddressApiRow> {
  const res = await fetch(
    `${API_BASE}/api/clinical/patient/addresses/${encodeURIComponent(addressId)}`,
    {
      method: "PATCH",
      headers: await authHeaders(),
      body: JSON.stringify({ is_default: true }),
    },
  );
  const data = await parseJson<{
    address?: PatientAddressApiRow;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.address) throw new Error("Missing address in response");
  return data.address;
}

export async function deletePatientAddressApi(
  addressId: string,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/clinical/patient/addresses/${encodeURIComponent(addressId)}`,
    {
      method: "DELETE",
      headers: await authHeaders(),
    },
  );
  if (res.status === 204) return;
  const data = await parseJson<{ error?: string }>(res);
  await requireOk(res, data);
}

/**
 * Next-of-kin for the logged-in user (patient / doctor / pharmacist).
 * Same JWT and `/api/clinical/patient/*` route family as profile addresses.
 */
export interface NextOfKinContactApiRow {
  id: string;
  user_id: string;
  full_name: string;
  phone_number: string;
  relation: string;
  street: string;
  city: string;
  postal_code: string;
  country: string;
  created_at: string;
  updated_at: string;
}

export async function fetchNextOfKinContactsApi(): Promise<
  NextOfKinContactApiRow[]
> {
  const res = await fetch(`${API_BASE}/api/clinical/patient/next-of-kin`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{
    contacts?: NextOfKinContactApiRow[];
    error?: string;
  }>(res);
  await requireOk(res, data);
  return data.contacts ?? [];
}

export async function postNextOfKinContactApi(
  payload: Omit<
    NextOfKinContactApiRow,
    "id" | "user_id" | "created_at" | "updated_at"
  >,
): Promise<NextOfKinContactApiRow> {
  const res = await fetch(`${API_BASE}/api/clinical/patient/next-of-kin`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{
    contact?: NextOfKinContactApiRow;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.contact) throw new Error("Missing contact in response");
  return data.contact;
}

export async function patchNextOfKinContactApi(
  contactId: string,
  payload: Omit<
    NextOfKinContactApiRow,
    "id" | "user_id" | "created_at" | "updated_at"
  >,
): Promise<NextOfKinContactApiRow> {
  const res = await fetch(
    `${API_BASE}/api/clinical/patient/next-of-kin/${encodeURIComponent(contactId)}`,
    {
      method: "PATCH",
      headers: await authHeaders(),
      body: JSON.stringify(payload),
    },
  );
  const data = await parseJson<{
    contact?: NextOfKinContactApiRow;
    error?: string;
  }>(res);
  await requireOk(res, data);
  if (!data.contact) throw new Error("Missing contact in response");
  return data.contact;
}

export async function deleteNextOfKinContactApi(
  contactId: string,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/clinical/patient/next-of-kin/${encodeURIComponent(contactId)}`,
    {
      method: "DELETE",
      headers: await authHeaders(),
    },
  );
  if (res.status === 204) return;
  const data = await parseJson<{ error?: string }>(res);
  await requireOk(res, data);
}

/** POST /api/clinical/patient/practice-invites — invite an OSM-listed practice to register. */
export interface PostPracticeInvitePayload {
  listing_external_id: string;
  listing_source?: string;
  practice_name: string;
  practice_address?: string;
  practice_city?: string;
  practice_phone?: string;
  contact_email?: string;
  contact_phone?: string;
  message?: string;
}

export interface PostPracticeInviteResponse {
  ok: boolean;
  invite_token: string;
  signup_url: string;
  email_sent: boolean;
  email_error?: string | null;
}

export async function postPracticeInviteFromDirectoryApi(
  payload: PostPracticeInvitePayload,
): Promise<PostPracticeInviteResponse> {
  const res = await fetch(`${API_BASE}/api/clinical/patient/practice-invites`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<
    PostPracticeInviteResponse & { error?: string }
  >(res);
  await requireOk(res, data);
  return data;
}

// --- Referral letters (doctors) & medical imaging ---

export interface ReferralLetterRow {
  id: string;
  doctor_id: string;
  patient_id: string;
  professional_tenant_id?: string | null;
  letter_type: string;
  reason?: string | null;
  notes?: string | null;
  body_html?: string | null;
  status: "draft" | "sent";
  created_at: string;
  updated_at: string;
  patient_full_name?: string | null;
  patient_email?: string | null;
  doctor_full_name?: string | null;
  recipient_doctor_name?: string | null;
  recipient_specialty?: string | null;
  author_specialty?: string | null;
}

export async function fetchReferralLettersApi(): Promise<ReferralLetterRow[]> {
  const res = await fetch(`${API_BASE}/api/clinical/referral-letters`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{ letters?: ReferralLetterRow[]; error?: string }>(res);
  await requireOk(res, data);
  return data.letters ?? [];
}

export async function createReferralLetterApi(input: {
  patient_id: string;
  letter_type: string;
  reason?: string;
  notes?: string;
  recipient_doctor_name: string;
  recipient_specialty?: string;
  author_specialty?: string;
}): Promise<ReferralLetterRow> {
  const res = await fetch(`${API_BASE}/api/clinical/referral-letters`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = await parseJson<{ letter?: ReferralLetterRow; error?: string }>(res);
  await requireOk(res, data);
  if (!data.letter) throw new Error("Missing letter");
  return data.letter;
}

export async function patchReferralLetterApi(
  id: string,
  input: {
    letter_type?: string;
    reason?: string;
    notes?: string;
    recipient_doctor_name?: string;
    recipient_specialty?: string;
    author_specialty?: string;
  },
): Promise<ReferralLetterRow> {
  const res = await fetch(
    `${API_BASE}/api/clinical/referral-letters/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: await authHeaders(),
      body: JSON.stringify(input),
    },
  );
  const data = await parseJson<{ letter?: ReferralLetterRow; error?: string }>(res);
  await requireOk(res, data);
  if (!data.letter) throw new Error("Missing letter");
  return data.letter;
}

export async function sendReferralLetterApi(id: string): Promise<ReferralLetterRow> {
  const res = await fetch(
    `${API_BASE}/api/clinical/referral-letters/${encodeURIComponent(id)}/send`,
    { method: "POST", headers: await authHeaders() },
  );
  const data = await parseJson<{ letter?: ReferralLetterRow; error?: string }>(res);
  await requireOk(res, data);
  if (!data.letter) throw new Error("Missing letter");
  return data.letter;
}

export interface MedicalImagingItem {
  id: string;
  patient_id: string;
  created_by_user_id: string;
  content_type: string;
  title?: string | null;
  study_type?: string | null;
  source_date?: string | null;
  byte_length?: number | null;
  created_at: string;
  url?: string | null;
}

export async function fetchMedicalImagingApi(
  patientId?: string,
): Promise<MedicalImagingItem[]> {
  const q = patientId
    ? `?patient_id=${encodeURIComponent(patientId)}`
    : "";
  const res = await fetch(`${API_BASE}/api/clinical/medical-imaging${q}`, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{ items?: MedicalImagingItem[]; error?: string }>(res);
  await requireOk(res, data);
  return data.items ?? [];
}

function messageForBrowserMedicalImagingR2PutFailure(cause: string): string {
  const c = cause.toLowerCase();
  const tlsHint =
    c.includes("failed to fetch") ||
    c.includes("networkerror") ||
    c.includes("load failed");
  return (
    "Could not upload to storage (browser → Cloudflare R2). " +
    "If DevTools shows net::ERR_SSL_VERSION_OR_CIPHER_MISMATCH, that is a TLS problem on this PC or network " +
    "(not CORS): try another network (e.g. phone hotspot), turn off antivirus “HTTPS scanning” / SSL inspection, " +
    "ensure Windows has TLS 1.2+ enabled, or try Firefox/Edge. " +
    (tlsHint
      ? "A generic “Failed to fetch” often means the same TLS block. "
      : "") +
    "If the console shows a CORS error instead, add your app origin and PUT to the R2 bucket CORS policy. " +
    `(${cause})`
  );
}

/**
 * Upload medical imaging via presigned PUT to R2 (browser TLS), then `/complete`.
 * Avoids server-side PutObject when the API cannot negotiate TLS to Cloudflare R2.
 */
export async function uploadMedicalImagingApi(input: {
  patient_id: string;
  file: File;
  title?: string;
  study_type?: string;
  source_date?: string;
}): Promise<MedicalImagingItem> {
  const headers = await authHeaders();
  const base = `${API_BASE}/api/clinical/medical-imaging`;

  const contentType = input.file.type || "image/png";
  const pres = await fetch(`${base}/presign`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      patient_id: input.patient_id,
      contentType,
    }),
  });
  const presData = await parseJson<{
    putUrl?: string;
    key?: string;
    itemId?: string;
    maxBytes?: number;
    contentType?: string;
    error?: string;
  }>(pres);
  if (!pres.ok) {
    throw new Error(presData.error || `Presign failed (${pres.status})`);
  }
  const putUrl = presData.putUrl;
  const key = presData.key;
  const itemId = presData.itemId;
  const maxBytes = presData.maxBytes;
  if (!putUrl || !key || !itemId || maxBytes === undefined) {
    throw new Error("Presign response incomplete");
  }
  const ct = presData.contentType || contentType;
  if (input.file.size > maxBytes) {
    throw new Error(`File must be at most ${maxBytes} bytes`);
  }

  let put: Response;
  try {
    put = await fetch(putUrl, {
      method: "PUT",
      body: input.file,
      headers: { "Content-Type": ct },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(messageForBrowserMedicalImagingR2PutFailure(msg || "unknown error"));
  }
  if (!put.ok) {
    const t = await put.text().catch(() => "");
    throw new Error(
      `Storage returned ${put.status}. ${t ? t.slice(0, 200) : "Check R2 CORS (PUT) and that the presigned URL was not expired."}`,
    );
  }

  const done = await fetch(`${base}/complete`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      patient_id: input.patient_id,
      item_id: itemId,
      key,
      content_type: ct,
      byte_size: input.file.size,
      title: input.title ?? null,
      study_type: input.study_type ?? null,
      source_date: input.source_date ?? null,
    }),
  });
  const data = await parseJson<{ item?: MedicalImagingItem; error?: string }>(done);
  await requireOk(done, data);
  if (!data.item) throw new Error("Missing item");
  return data.item;
}

export async function deleteMedicalImagingApi(id: string): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/clinical/medical-imaging/${encodeURIComponent(id)}`,
    { method: "DELETE", headers: await authHeaders() },
  );
  if (res.status === 204) return;
  const data = await parseJson<{ error?: string }>(res);
  await requireOk(res, data);
}

/** Phase 5A — superadmin read-only legacy / attribution review (requires JWT role superadmin). */
export interface LegacyClinicalReviewRow {
  resource_type: "prescription" | "teleconsultation" | "doctor_patient_connection";
  id: string;
  created_at: string;
  updated_at: string;
  attribution_status: string;
  professional_tenant_id: string | null;
  created_by_membership_id: string | null;
  tenant_display_name: string | null;
  patient: { id: string; display_name: string | null };
  clinician: { id: string; display_name: string | null };
  summary: string | null;
  detail_status: string | null;
}

export interface LegacyClinicalReviewResponse {
  rows: LegacyClinicalReviewRow[];
  count: number;
  limit: number;
  offset: number;
  filters: {
    resource: string;
    attribution_status: string | string[];
  };
}

/** GET /api/admin/legacy-clinical — query: resource, attribution_status, limit, offset */
export async function fetchLegacyClinicalReviewApi(
  query?: Record<string, string | number | undefined>,
): Promise<LegacyClinicalReviewResponse> {
  const q = new URLSearchParams();
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== "") q.set(k, String(v));
    }
  }
  const qs = q.toString();
  const path = `${API_BASE}/api/admin/legacy-clinical${qs ? `?${qs}` : ""}`;
  const res = await fetch(path, {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<LegacyClinicalReviewResponse & { error?: string; message?: string }>(
    res,
  );
  await requireOk(res, data);
  return data;
}

import { resolveJobsApiConfig, type JobsApiConfig } from "./config";
import type { GuestJobApplicationPayload, JobApplicationPayload } from "./types";

export type ApplicationsApiOptions = {
  config?: JobsApiConfig;
  env?: Record<string, string | undefined>;
};

function getConfig(options: ApplicationsApiOptions): JobsApiConfig {
  return options.config ?? resolveJobsApiConfig(options.env);
}

async function recruitmentFetch<T>(
  config: JobsApiConfig,
  path: string,
  body: unknown,
): Promise<T> {
  if (!config.isConfigured || !config.recruitmentApiBase) {
    throw new Error(
      "Recruitment API is not configured (Supabase URL + anon key required)",
    );
  }

  const response = await fetch(`${config.recruitmentApiBase}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.anonKey}`,
    },
    body: JSON.stringify(body),
  });

  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error ?? `Recruitment API ${response.status}`);
  }

  return data;
}

function buildApplicationData(payload: JobApplicationPayload) {
  return {
    jobId: payload.jobId,
    jobTitle: payload.jobTitle,
    firstName: payload.firstName,
    lastName: payload.lastName,
    email: payload.email,
    phone: payload.phone,
    location: payload.location,
    linkedin: payload.linkedin ?? "",
    portfolio: payload.portfolio ?? "",
    coverLetter: payload.coverLetter,
    whyWorkHere: payload.whyWorkHere,
    knowAboutMediloop: payload.knowAboutMediloop ?? "",
    nationality: payload.nationality ?? "",
    isVeteran: payload.isVeteran ?? "",
    hasDisability: payload.hasDisability ?? "",
    ageRange: payload.ageRange ?? "",
    ethnicity: payload.ethnicity ?? "",
    gender: payload.gender ?? "",
    diversityConsent: payload.diversityConsent ?? false,
    cv: payload.cvBase64,
    cvFileName: payload.cvFileName,
    submittedAt: new Date().toISOString(),
  };
}

/** Submit application for an authenticated candidate (session token optional on server). */
export async function submitAuthenticatedJobApplication(
  payload: JobApplicationPayload,
  options: ApplicationsApiOptions = {},
) {
  const config = getConfig(options);
  return recruitmentFetch(config, "/applications", {
    jobId: payload.jobId,
    jobTitle: payload.jobTitle,
    applicationData: buildApplicationData(payload),
  });
}

/** Create account + submit application (guest flow — same as website). */
export async function submitGuestJobApplication(
  payload: GuestJobApplicationPayload,
  options: ApplicationsApiOptions = {},
) {
  const config = getConfig(options);
  return recruitmentFetch(config, "/applications/submit", {
    email: payload.email,
    password: payload.password,
    name: `${payload.firstName} ${payload.lastName}`.trim(),
    jobId: payload.jobId,
    jobTitle: payload.jobTitle,
    applicationData: buildApplicationData(payload),
  });
}

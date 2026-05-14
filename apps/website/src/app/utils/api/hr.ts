import { projectId, publicAnonKey } from '../supabase/info';

const HR_BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/hr`;

// For local development: function is 'server' but routes have /make-server-0d065801/ prefix
const API_BASE = import.meta.env.DEV 
  ? 'http://localhost:54321/functions/v1/server/make-server-0d065801/hr'
  : HR_BASE_URL;

async function hrFetch(endpoint: string, options: RequestInit = {}) {
  const token = localStorage.getItem('access_token'); // Or however you store the auth token
  
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token || publicAnonKey}`,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

// Organization Structure
export const getOrganization = () => hrFetch('/organization');
export const updateOrganization = (data: any) => hrFetch('/organization', {
  method: 'POST',
  body: JSON.stringify(data),
});
export const createTeam = (data: any) => hrFetch('/organization/teams', {
  method: 'POST',
  body: JSON.stringify(data),
});

// Positions & Jobs
export const getPositions = () => hrFetch('/positions');
export const createPosition = (data: any) => hrFetch('/positions', {
  method: 'POST',
  body: JSON.stringify(data),
});
export const updatePosition = (id: string, data: any) => hrFetch(`/positions/${id}`, {
  method: 'PUT',
  body: JSON.stringify(data),
});

export const getJobs = () => hrFetch('/jobs');
export const createJob = (data: any) => hrFetch('/jobs', {
  method: 'POST',
  body: JSON.stringify(data),
});
export const updateJob = (id: string, data: any) => hrFetch(`/jobs/${id}`, {
  method: 'PUT',
  body: JSON.stringify(data),
});
export const publishJob = (id: string) => hrFetch(`/jobs/${id}/publish`, {
  method: 'POST',
});

// Candidates
export const getCandidates = () => hrFetch('/candidates');
export const getCandidateDetails = (id: string) => hrFetch(`/candidates/${id}`);
export const updateCandidateStatus = (id: string, data: { status: string; feedback?: string; nextSteps?: string }) => 
  hrFetch(`/candidates/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
export const sendMessageToCandidate = (id: string, data: { message: string; subject?: string }) =>
  hrFetch(`/candidates/${id}/messages`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
export const convertToEmployee = (id: string, data: any) =>
  hrFetch(`/candidates/${id}/convert-to-employee`, {
    method: 'POST',
    body: JSON.stringify(data),
  });

// Interviews
export const getAvailabilities = () => hrFetch('/availabilities');
export const createAvailability = (data: any) => hrFetch('/availabilities', {
  method: 'POST',
  body: JSON.stringify(data),
});
export const deleteAvailability = (id: string) => hrFetch(`/availabilities/${id}`, {
  method: 'DELETE',
});
export const getAvailableSlots = (positionId: string, stage?: string) => {
  const query = stage ? `?stage=${stage}` : '';
  return hrFetch(`/positions/${positionId}/available-slots${query}`);
};
export const scheduleInterview = (candidateId: string, data: any) =>
  hrFetch(`/candidates/${candidateId}/interviews`, {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const getInterviewSteps = () => hrFetch('/interview-steps');
export const updateInterviewSteps = (data: any) => hrFetch('/interview-steps', {
  method: 'POST',
  body: JSON.stringify(data),
});

// Employees
export const getEmployees = () => hrFetch('/employees');
export const getEmployeeDetails = (id: string) => hrFetch(`/employees/${id}`);

// Dashboard Stats
export const getStats = () => hrFetch('/stats');
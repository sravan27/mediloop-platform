import { projectId, publicAnonKey } from '../supabase/info';

const RECRUITMENT_BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801`;

// For local development: function is 'server' but routes have /make-server-0d065801/ prefix
const API_BASE = import.meta.env.DEV 
  ? 'http://localhost:54321/functions/v1/server/make-server-0d065801'
  : RECRUITMENT_BASE_URL;

async function recruitmentFetch(endpoint: string, options: RequestInit = {}) {
  const token = localStorage.getItem('access_token');
  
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

// User Profile
export const getUserProfile = () => recruitmentFetch('/recruitment/profile');
export const updateUserProfile = (data: any) => recruitmentFetch('/recruitment/profile', {
  method: 'PUT',
  body: JSON.stringify(data),
});

// Applications
export const getMyApplications = () => recruitmentFetch('/recruitment/applications');
export const getApplicationById = (id: string) => recruitmentFetch(`/recruitment/applications/${id}`);
export const submitApplication = (data: any) => recruitmentFetch('/recruitment/applications', {
  method: 'POST',
  body: JSON.stringify(data),
});
export const withdrawApplication = (id: string) => recruitmentFetch(`/recruitment/applications/${id}/withdraw`, {
  method: 'POST',
});

// Documents
export const getMyDocuments = () => recruitmentFetch('/recruitment/documents');
export const uploadDocument = (data: any) => recruitmentFetch('/recruitment/documents', {
  method: 'POST',
  body: JSON.stringify(data),
});
export const deleteDocument = (id: string) => recruitmentFetch(`/recruitment/documents/${id}`, {
  method: 'DELETE',
});

// Interviews
export const getMyInterviews = () => recruitmentFetch('/recruitment/interviews');
export const bookInterview = (data: any) => recruitmentFetch('/recruitment/interviews/book', {
  method: 'POST',
  body: JSON.stringify(data),
});
export const rescheduleInterview = (id: string, data: any) => recruitmentFetch(`/recruitment/interviews/${id}/reschedule`, {
  method: 'POST',
  body: JSON.stringify(data),
});
export const cancelInterview = (id: string) => recruitmentFetch(`/recruitment/interviews/${id}/cancel`, {
  method: 'POST',
});

// Messages
export const getMyMessages = () => recruitmentFetch('/recruitment/messages');
export const getMessageThread = (id: string) => recruitmentFetch(`/recruitment/messages/${id}`);
export const sendMessage = (threadId: string, data: { message: string }) => recruitmentFetch(`/recruitment/messages/${threadId}`, {
  method: 'POST',
  body: JSON.stringify(data),
});
export const markThreadAsRead = (id: string) => recruitmentFetch(`/recruitment/messages/${id}/read`, {
  method: 'POST',
});

// Dashboard Stats
export const getMyStats = () => recruitmentFetch('/recruitment/stats');
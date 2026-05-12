import { projectId, publicAnonKey } from '../supabase/info';

const JOBS_BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/jobs`;

// For local development: function is 'server' but routes have /make-server-0d065801/ prefix
const API_BASE = import.meta.env.DEV 
  ? 'http://localhost:54321/functions/v1/server/make-server-0d065801/jobs'
  : JOBS_BASE_URL;

async function jobsFetch(endpoint: string, options: RequestInit = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${publicAnonKey}`,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

// Get all published jobs (public endpoint)
export const getPublishedJobs = () => jobsFetch('');

// Get job by ID (public endpoint)
export const getJobById = (id: string) => jobsFetch(`/${id}`);

// Submit job application (requires auth)
export const submitJobApplication = (data: any) => {
  const token = localStorage.getItem('access_token');
  
  return fetch(`${API_BASE}/apply`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token || publicAnonKey}`,
    },
    body: JSON.stringify(data),
  }).then(async (res) => {
    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(error.error || `HTTP ${res.status}`);
    }
    return res.json();
  });
};
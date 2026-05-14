import { projectId, publicAnonKey } from '../utils/supabase/info';
import { useAuth } from '../components/AuthContext';

export function useHRAPI() {
  const { user } = useAuth();
  const baseURL = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/hr`;

  const getAuthHeaders = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${user?.accessToken || publicAnonKey}`
  });

  return {
    // Organization Structure
    fetchOrganization: async () => {
      const response = await fetch(`${baseURL}/organization`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch organization');
      return response.json();
    },

    updateOrganization: async (data: any) => {
      const response = await fetch(`${baseURL}/organization`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to update organization');
      return response.json();
    },

    createTeam: async (data: any) => {
      const response = await fetch(`${baseURL}/organization/teams`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to create team');
      return response.json();
    },

    // Positions
    fetchPositions: async () => {
      const response = await fetch(`${baseURL}/positions`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch positions');
      return response.json();
    },

    createPosition: async (data: any) => {
      const response = await fetch(`${baseURL}/positions`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to create position');
      return response.json();
    },

    updatePosition: async (id: string, data: any) => {
      const response = await fetch(`${baseURL}/positions/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to update position');
      return response.json();
    },

    // Jobs
    fetchJobs: async () => {
      const response = await fetch(`${baseURL}/jobs`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch jobs');
      return response.json();
    },

    createJob: async (data: any) => {
      const response = await fetch(`${baseURL}/jobs`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to create job');
      return response.json();
    },

    updateJob: async (id: string, data: any) => {
      const response = await fetch(`${baseURL}/jobs/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to update job');
      return response.json();
    },

    publishJob: async (id: string) => {
      const response = await fetch(`${baseURL}/jobs/${id}/publish`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to publish job');
      return response.json();
    },

    // Candidates
    fetchCandidates: async () => {
      const response = await fetch(`${baseURL}/candidates`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch candidates');
      return response.json();
    },

    fetchCandidateDetails: async (id: string) => {
      const response = await fetch(`${baseURL}/candidates/${id}`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch candidate details');
      return response.json();
    },

    updateCandidateStatus: async (id: string, status: string, feedback?: string, nextSteps?: string) => {
      const response = await fetch(`${baseURL}/candidates/${id}/status`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status, feedback, nextSteps })
      });
      if (!response.ok) throw new Error('Failed to update candidate status');
      return response.json();
    },

    // Interviews
    createInterview: async (candidateId: string, data: any) => {
      const response = await fetch(`${baseURL}/candidates/${candidateId}/interviews`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to create interview');
      return response.json();
    },

    fetchInterviewSteps: async () => {
      const response = await fetch(`${baseURL}/interview-steps`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch interview steps');
      return response.json();
    },

    updateInterviewSteps: async (data: any) => {
      const response = await fetch(`${baseURL}/interview-steps`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to update interview steps');
      return response.json();
    },

    // Convert candidate to employee
    convertToEmployee: async (candidateId: string, data: any) => {
      const response = await fetch(`${baseURL}/candidates/${candidateId}/convert-to-employee`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to convert candidate');
      return response.json();
    },

    // Messaging
    sendMessage: async (candidateId: string, message: string, subject?: string) => {
      const response = await fetch(`${baseURL}/candidates/${candidateId}/messages`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ message, subject })
      });
      if (!response.ok) throw new Error('Failed to send message');
      return response.json();
    },

    // Employees
    fetchEmployees: async () => {
      const response = await fetch(`${baseURL}/employees`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch employees');
      return response.json();
    },

    fetchEmployeeDetails: async (id: string) => {
      const response = await fetch(`${baseURL}/employees/${id}`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch employee details');
      return response.json();
    },

    // Stats
    fetchStats: async () => {
      const response = await fetch(`${baseURL}/stats`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch stats');
      return response.json();
    },

    // Availabilities
    fetchAvailabilities: async () => {
      const response = await fetch(`${baseURL}/availabilities`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch availabilities');
      return response.json();
    },

    createAvailability: async (data: any) => {
      const response = await fetch(`${baseURL}/availabilities`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to create availability');
      return response.json();
    },

    deleteAvailability: async (id: string) => {
      const response = await fetch(`${baseURL}/availabilities/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to delete availability');
      return response.json();
    },

    getAvailableSlots: async (positionId: string, stage: number = 1) => {
      const response = await fetch(`${baseURL}/positions/${positionId}/available-slots?stage=${stage}`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch available slots');
      return response.json();
    }
  };
}
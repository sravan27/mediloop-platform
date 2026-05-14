import { projectId, publicAnonKey } from '../utils/supabase/info';
import { useAuth } from '../components/AuthContext';

export function useRecruitmentAPI() {
  const { user } = useAuth();
  const baseURL = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/recruitment`;

  const getAuthHeaders = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${user?.accessToken || publicAnonKey}`
  });

  return {
    // Applications
    fetchApplications: async () => {
      const response = await fetch(`${baseURL}/applications`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch applications');
      const data = await response.json();
      return data.applications || [];
    },

    // Interviews
    fetchInterviews: async () => {
      const response = await fetch(`${baseURL}/interviews`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch interviews');
      const data = await response.json();
      return data.interviews || [];
    },

    // Documents
    fetchDocuments: async () => {
      const response = await fetch(`${baseURL}/documents`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch documents');
      const data = await response.json();
      return data.documents || [];
    },

    uploadDocument: async (documentData: any) => {
      const response = await fetch(`${baseURL}/documents`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(documentData)
      });
      if (!response.ok) throw new Error('Failed to upload document');
      return response.json();
    },

    deleteDocument: async (id: string) => {
      const response = await fetch(`${baseURL}/documents/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to delete document');
      return response.json();
    },

    // Messages
    fetchMessages: async () => {
      const response = await fetch(`${baseURL}/messages`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch messages');
      const data = await response.json();
      return data.messages || [];
    },

    getMessageThread: async (threadId: string) => {
      const response = await fetch(`${baseURL}/messages/${threadId}`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch thread');
      const data = await response.json();
      return data.thread;
    },

    sendMessage: async (threadId: string, message: string) => {
      const response = await fetch(`${baseURL}/messages/${threadId}`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ message })
      });
      if (!response.ok) throw new Error('Failed to send message');
      return response.json();
    },

    // Stats
    fetchStats: async () => {
      const response = await fetch(`${baseURL}/stats`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch stats');
      const data = await response.json();
      return data.stats || {};
    },

    // Interview Booking
    getAvailableSlotsForApplication: async (applicationId: string) => {
      const response = await fetch(`${baseURL}/applications/${applicationId}/available-slots`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch available slots');
      return response.json();
    },

    bookInterview: async (applicationId: string, slot: any) => {
      const response = await fetch(`${baseURL}/interviews/book`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ applicationId, slot })
      });
      if (!response.ok) throw new Error('Failed to book interview');
      return response.json();
    }
  };
}

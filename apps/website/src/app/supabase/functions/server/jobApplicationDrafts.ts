import * as kv from './kv_store.tsx';

export interface JobApplicationDraft {
  id: string;
  jobId: string;
  jobTitle: string;
  email: string;
  formData: any;
  currentStep: number;
  updatedAt: string;
}

// Get draft for a specific job and email
export async function getDraft(jobId: string, email: string): Promise<JobApplicationDraft | null> {
  const key = `job_application_draft:${jobId}:${email}`;
  const draft = await kv.get(key);
  return draft ? JSON.parse(draft) : null;
}

// Save or update draft
export async function saveDraft(draft: JobApplicationDraft): Promise<JobApplicationDraft> {
  const key = `job_application_draft:${draft.jobId}:${draft.email}`;
  
  // Generate ID if not present
  if (!draft.id) {
    draft.id = `draft_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }
  
  // Update timestamp
  draft.updatedAt = new Date().toISOString();
  
  await kv.set(key, JSON.stringify(draft));
  return draft;
}

// Delete draft
export async function deleteDraft(id: string, email: string): Promise<boolean> {
  // Find the draft by searching through all drafts for this email
  const allKeys = await kv.getByPrefix('job_application_draft:');
  
  for (const item of allKeys) {
    const draft = JSON.parse(item);
    if (draft.id === id && draft.email === email) {
      const key = `job_application_draft:${draft.jobId}:${draft.email}`;
      await kv.del(key);
      return true;
    }
  }
  
  return false;
}

// Get all drafts for a user (by email)
export async function getUserDrafts(email: string): Promise<JobApplicationDraft[]> {
  const allDrafts = await kv.getByPrefix('job_application_draft:');
  
  return allDrafts
    .map(item => JSON.parse(item))
    .filter((draft: JobApplicationDraft) => draft.email === email)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

// Clean up old drafts (older than 30 days)
export async function cleanupOldDrafts(): Promise<number> {
  const allDrafts = await kv.getByPrefix('job_application_draft:');
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  
  let deletedCount = 0;
  
  for (const item of allDrafts) {
    const draft = JSON.parse(item);
    const draftDate = new Date(draft.updatedAt);
    
    if (draftDate < thirtyDaysAgo) {
      const key = `job_application_draft:${draft.jobId}:${draft.email}`;
      await kv.del(key);
      deletedCount++;
    }
  }
  
  return deletedCount;
}
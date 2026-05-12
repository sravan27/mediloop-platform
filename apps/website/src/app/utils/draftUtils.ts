// Utility functions for managing job application drafts

export interface DraftInfo {
  jobId: string | number; // Support both string and number for backward compatibility
  draftId?: string; // Optional draft ID from backend
  jobTitle: string;
  currentStep: number;
  updatedAt: string;
  formData: any;
}

/**
 * Get all drafts from localStorage for anonymous users
 */
export function getAllLocalDrafts(): DraftInfo[] {
  const drafts: DraftInfo[] = [];
  
  // Iterate through all localStorage keys
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('job-application-draft-')) {
      try {
        const draftData = localStorage.getItem(key);
        if (draftData) {
          const draft = JSON.parse(draftData);
          drafts.push(draft);
        }
      } catch (error) {
        console.error(`Error parsing draft from key ${key}:`, error);
      }
    }
  }
  
  // Sort by most recently updated
  return drafts.sort((a, b) => 
    new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

/**
 * Check if a specific job has a draft saved locally
 */
export function hasLocalDraft(jobId: number): boolean {
  const key = `job-application-draft-${jobId}`;
  return localStorage.getItem(key) !== null;
}

/**
 * Get a specific draft for a job
 */
export function getLocalDraft(jobId: number): DraftInfo | null {
  const key = `job-application-draft-${jobId}`;
  const draftData = localStorage.getItem(key);
  
  if (draftData) {
    try {
      return JSON.parse(draftData);
    } catch (error) {
      console.error(`Error parsing draft for job ${jobId}:`, error);
      return null;
    }
  }
  
  return null;
}

/**
 * Format the time elapsed since a draft was saved
 */
export function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const secondsAgo = Math.floor((now.getTime() - date.getTime()) / 1000);
  
  if (secondsAgo < 60) {
    return 'just now';
  } else if (secondsAgo < 3600) {
    const minutes = Math.floor(secondsAgo / 60);
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  } else if (secondsAgo < 86400) {
    const hours = Math.floor(secondsAgo / 3600);
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  } else {
    const days = Math.floor(secondsAgo / 86400);
    return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  }
}

/**
 * Clean up invalid drafts from localStorage
 * This removes drafts where jobId is 0, empty, or invalid
 */
export function cleanupInvalidDrafts(): number {
  let removedCount = 0;
  
  console.log('🧹 Starting invalid draft cleanup...');
  
  try {
    const keysToRemove: string[] = [];
    
    // Check all localStorage keys for invalid drafts
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('job-application-draft-')) {
        const draftJobId = key.replace('job-application-draft-', '');
        
        // Mark invalid drafts for removal
        if (!draftJobId || draftJobId === '0' || draftJobId.trim() === '') {
          keysToRemove.push(key);
          console.warn('⚠️ FOUND INVALID DRAFT - Will be removed:', {
            key,
            draftJobId,
            isEmpty: !draftJobId || draftJobId.trim() === '',
            isZero: draftJobId === '0'
          });
        }
      }
    }
    
    // Remove all invalid drafts
    if (keysToRemove.length > 0) {
      console.log(`🗑️ Removing ${keysToRemove.length} invalid draft(s)...`);
      keysToRemove.forEach(key => {
        localStorage.removeItem(key);
        console.log('   ✅ Removed:', key);
        removedCount++;
      });
      console.log(`✅ Cleanup complete. Removed ${removedCount} invalid draft(s).`);
    } else {
      console.log('✅ No invalid drafts found. All clean!');
    }
  } catch (error) {
    console.error('❌ Error during draft cleanup:', error);
  }
  
  return removedCount;
}
/**
 * Jobs API Utility
 * 
 * Functions to interact with the Jobs API endpoints
 */

import { projectId, publicAnonKey } from '../supabase/info';

const API_BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/jobs`;

export interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  type: string;
  specialty: string;
  description: string;
  aboutRole: string[];
  responsibilities: string[];
  requirements: string[];
  niceToHave: string[];
  benefits: string[];
  hiringProcess: string[];
  teamInfo: string;
  salary: string;
  createdAt: string;
  updatedAt: string;
  status: 'active' | 'paused' | 'closed';
  tags: string[];
  likes: number;
  shares: number;
  views: number;
}

export interface JobFilters {
  specialty?: string;
  location?: string;
  type?: string;
  department?: string;
  search?: string;
  status?: 'active' | 'paused' | 'closed';
  sortBy?: string;
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

/**
 * Fetch all jobs with optional filters
 */
export async function fetchJobs(filters?: JobFilters, signal?: AbortSignal): Promise<{ success: boolean; jobs: Job[]; pagination?: any; error?: string }> {
  try {
    const queryParams = new URLSearchParams();
    
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          queryParams.append(key, value.toString());
        }
      });
    }

    const url = `${API_BASE_URL}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${publicAnonKey}`
      },
      signal // Pass the abort signal to fetch
    });

    // Check if aborted before parsing response
    if (signal?.aborted) {
      return {
        success: false,
        jobs: [],
        error: 'Request aborted'
      };
    }

    const data = await response.json();
    
    // Check again after parsing in case abort happened during json parsing
    if (signal?.aborted) {
      return {
        success: false,
        jobs: [],
        error: 'Request aborted'
      };
    }
    
    if (!response.ok) {
      throw new Error(data.error || 'Failed to fetch jobs');
    }

    return data;
  } catch (error) {
    // Don't log abort errors
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        success: false,
        jobs: [],
        error: 'Request aborted'
      };
    }
    
    // Don't log if signal is aborted
    if (signal?.aborted) {
      return {
        success: false,
        jobs: [],
        error: 'Request aborted'
      };
    }
    
    console.error('Error fetching jobs:', error);
    return {
      success: false,
      jobs: [],
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Fetch a single job by ID
 */
export async function fetchJobById(jobId: string, signal?: AbortSignal): Promise<{ success: boolean; job?: Job; error?: string }> {
  try {
    const response = await fetch(`${API_BASE_URL}/${jobId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${publicAnonKey}`
      },
      signal // Pass the abort signal to fetch
    });

    // Check if aborted before parsing response
    if (signal?.aborted) {
      return {
        success: false,
        error: 'Request aborted'
      };
    }

    const data = await response.json();
    
    // Check again after parsing in case abort happened during json parsing
    if (signal?.aborted) {
      return {
        success: false,
        error: 'Request aborted'
      };
    }
    
    if (!response.ok) {
      throw new Error(data.error || 'Failed to fetch job');
    }

    return data;
  } catch (error) {
    // Don't log abort errors
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        success: false,
        error: 'Request aborted'
      };
    }
    
    // Don't log if signal is aborted
    if (signal?.aborted) {
      return {
        success: false,
        error: 'Request aborted'
      };
    }
    
    console.error('Error fetching job:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Create a new job
 */
export async function createJob(jobData: Partial<Job>): Promise<{ success: boolean; job?: Job; error?: string }> {
  try {
    const response = await fetch(API_BASE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${publicAnonKey}`
      },
      body: JSON.stringify(jobData)
    });

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || 'Failed to create job');
    }

    return data;
  } catch (error) {
    console.error('Error creating job:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Update an existing job
 */
export async function updateJob(jobId: string, updates: Partial<Job>): Promise<{ success: boolean; job?: Job; error?: string }> {
  try {
    const response = await fetch(`${API_BASE_URL}/${jobId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${publicAnonKey}`
      },
      body: JSON.stringify(updates)
    });

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || 'Failed to update job');
    }

    return data;
  } catch (error) {
    console.error('Error updating job:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Delete a job
 */
export async function deleteJob(jobId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch(`${API_BASE_URL}/${jobId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${publicAnonKey}`
      }
    });

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || 'Failed to delete job');
    }

    return data;
  } catch (error) {
    console.error('Error deleting job:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}
/**
 * Recruitment Module - UPDATED TO USE POSTGRESQL
 * Handles job applications, interviews, messages, documents
 */

import * as kv from "./kv_store.tsx"; // Still used for documents temporarily
import { createUser, addRoleToUser, getUserById } from "./users.ts";
import { createOrUpdateCandidate, updateCandidateApplicationCounts } from "./candidates.ts";

// Helper to get database query function
async function getQueryFunction() {
  try {
    const { query } = await import('./db.ts');
    return query;
  } catch (error) {
    console.error('❌ Failed to import db.ts:', error);
    throw new Error(`Database connection failed: ${error.message}`);
  }
}

// ===== USER CREATION & AUTHENTICATION =====

/**
 * Create a candidate user (when applying for a job)
 * Flow: Create user → Add to candidates table → Create application
 */
export async function createCandidateUser(
  email: string,
  password: string,
  name: string,
  applicationData: any
) {
  console.log(`📋 Creating candidate user: ${email}`);
  
  try {
    // 1. Create or update user with 'patient' and 'candidate' roles
    // Everyone who creates an account is a patient by default
    const { userId, userExisted } = await createUser(
      email,
      password,
      name,
      ['patient', 'candidate'], // Default roles for job applicants
      {
        phone: applicationData.phone
      }
    );
    
    console.log(`✅ User created/updated: ${userId} (existed: ${userExisted})`);
    
    // 2. If user already existed, add candidate role if not present
    if (userExisted) {
      await addRoleToUser(userId, 'candidate');
    }
    
    // 3. Create or update candidate profile
    await createOrUpdateCandidate(userId, {
      resume_url: applicationData.cv,
      linkedin_url: applicationData.linkedinUrl,
      portfolio_url: applicationData.portfolioUrl,
      current_role: applicationData.currentRole,
      years_of_experience: applicationData.yearsOfExperience
    });
    
    console.log(`✅ Candidate profile created/updated for user ${userId}`);
    
    // 4. Create the job application
    const query = await getQueryFunction();
    const applicationId = crypto.randomUUID();
    
    // Check if job exists
    const jobCheck = await query('SELECT id FROM jobs WHERE id = $1', [applicationData.jobId]);
    if (jobCheck.rows.length === 0) {
      const allJobs = await query('SELECT id, title FROM jobs LIMIT 5');
      throw new Error(`Job '${applicationData.jobId}' does not exist. Available: ${allJobs.rows.map((j: any) => j.id).join(', ')}`);
    }
    
    await query(
      `INSERT INTO job_applications (
        id, job_id, applicant_id, full_name, email, phone, location,
        linkedin_url, portfolio_url, "current_role", years_of_experience,
        notice_period, expected_salary, cover_letter, resume_url,
        status, current_step, submitted_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
      [
        applicationId,
        applicationData.jobId,
        userId,
        name,
        email,
        applicationData.phone || '',
        applicationData.location || '',
        applicationData.linkedinUrl || null,
        applicationData.portfolioUrl || null,
        applicationData.currentRole || null,
        applicationData.yearsOfExperience || null,
        applicationData.noticePeriod || null,
        applicationData.expectedSalary || null,
        applicationData.coverLetter || null,
        applicationData.cv || null,
        'submitted',
        1,
        new Date().toISOString()
      ]
    );
    
    console.log(`✅ Job application created: ${applicationId}`);
    
    // 5. Create timeline events
    await query(
      `INSERT INTO application_timeline (application_id, stage, event_type, description, is_completed)
       VALUES ($1, $2, $3, $4, $5)`,
      [applicationId, 'Application Submitted', 'status_change', 'Application successfully submitted', true]
    );
    
    await query(
      `INSERT INTO application_timeline (application_id, stage, event_type, is_upcoming)
       VALUES ($1, $2, $3, $4)`,
      [applicationId, 'Resume Screening', 'status_change', true]
    );
    
    // 6. Create welcome message
    const threadId = crypto.randomUUID();
    const messageId = crypto.randomUUID();
    
    await query(
      `INSERT INTO candidate_messages (
        id, candidate_id, application_id, thread_id, subject,
        sender_id, sender_name, sender_type, message_body, is_read
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        messageId,
        userId,
        applicationId,
        threadId,
        `Application for ${applicationData.jobTitle}`,
        'system',
        'HR Team',
        'system',
        `Thank you for applying to the ${applicationData.jobTitle} position! We'll review your application and get back to you soon.`,
        false
      ]
    );
    
    // 7. Store CV in KV store if provided (temporary - will move to Supabase Storage later)
    if (applicationData.cv) {
      const docId = crypto.randomUUID();
      await kv.set(`document:user:${userId}:${docId}`, {
        id: docId,
        userId,
        applicationId,
        name: applicationData.cvFileName || 'Resume.pdf',
        type: 'Resume',
        size: applicationData.cvSize || '245 KB',
        url: applicationData.cv,
        uploadedDate: new Date().toISOString(),
        status: 'active',
        applications: [applicationData.jobTitle]
      });
    }
    
    // 8. Update candidate application counts
    await updateCandidateApplicationCounts(userId);
    
    return { success: true, userId, applicationId, userExisted };
    
  } catch (error) {
    console.error('❌ Error in createCandidateUser:', error);
    throw error;
  }
}

// ===== APPLICATIONS =====

export async function getUserApplications(userId: string) {
  console.log(`🔍 getUserApplications called for user: ${userId}`);
  
  try {
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    if (!dbUrl) {
      console.error('❌ DATABASE_URL not set');
      return [];
    }
    
    const query = await getQueryFunction();
    
    // Check if table exists
    try {
      await query(`SELECT 1 FROM job_applications LIMIT 1`);
    } catch (tableError) {
      console.error('⚠️ job_applications table does not exist');
      return [];
    }
    
    // Get applications
    const result = await query(
      `SELECT 
        ja.*,
        j.title as position,
        j.department,
        j.location as job_location,
        j.type
      FROM job_applications ja
      LEFT JOIN jobs j ON ja.job_id = j.id
      WHERE ja.applicant_id = $1
      ORDER BY ja.submitted_at DESC NULLS LAST, ja.created_at DESC`,
      [userId]
    );
    
    console.log(`📊 Found ${result.rows.length} applications`);
    
    if (result.rows.length === 0) {
      return [];
    }
    
    // Get timeline for each application
    const applications = await Promise.all(result.rows.map(async (row: any) => {
      let timeline = [];
      try {
        const timelineResult = await query(
          `SELECT stage, event_type, description, is_completed, is_upcoming, created_at
           FROM application_timeline
           WHERE application_id = $1
           ORDER BY created_at ASC`,
          [row.id]
        );
        
        timeline = timelineResult.rows.map((t: any) => ({
          stage: t.stage,
          eventType: t.event_type,
          description: t.description,
          completed: t.is_completed,
          upcoming: t.is_upcoming,
          date: t.created_at
        }));
      } catch (timelineError) {
        console.error(`⚠️ Error fetching timeline:`, timelineError);
        timeline = [
          { stage: 'Application Submitted', completed: true, date: row.submitted_at || row.created_at },
          { stage: 'Resume Screening', completed: false, upcoming: true },
          { stage: 'Interview', completed: false },
          { stage: 'Final Decision', completed: false }
        ];
      }
      
      return {
        id: row.id,
        userId: row.applicant_id,
        jobId: row.job_id,
        position: row.position || 'Position',
        department: row.department || 'Department',
        location: row.job_location || row.location || 'Location',
        type: row.type || 'Full-time',
        status: formatStatus(row.status),
        statusType: mapStatusType(row.status),
        appliedDate: row.submitted_at || row.created_at,
        lastUpdate: row.updated_at || row.created_at,
        currentStep: row.current_step || 1,
        timeline: timeline,
        fullName: row.full_name,
        email: row.email,
        phone: row.phone,
        coverLetter: row.cover_letter,
        resumeUrl: row.resume_url
      };
    }));
    
    return applications;
  } catch (error) {
    console.error('❌ Error fetching applications:', error);
    return [];
  }
}

function formatStatus(status: string): string {
  const statusMap: Record<string, string> = {
    'submitted': 'Submitted',
    'under_review': 'Under Review',
    'interviewed': 'Interview Scheduled',
    'offer_extended': 'Offer Extended',
    'accepted': 'Accepted',
    'rejected': 'Rejected',
    'withdrawn': 'Withdrawn'
  };
  return statusMap[status] || status;
}

function mapStatusType(status: string): string {
  const typeMap: Record<string, string> = {
    'submitted': 'submitted',
    'under_review': 'review',
    'interviewed': 'interview',
    'offer_extended': 'offer',
    'accepted': 'success',
    'rejected': 'rejected',
    'withdrawn': 'withdrawn'
  };
  return typeMap[status] || 'pending';
}

export async function submitApplication(userId: string, jobId: string, jobTitle: string, applicationData: any) {
  try {
    const query = await getQueryFunction();
    const applicationId = crypto.randomUUID();
    
    // Check if job exists
    const jobCheck = await query('SELECT id FROM jobs WHERE id = $1', [jobId]);
    if (jobCheck.rows.length === 0) {
      const allJobs = await query('SELECT id, title FROM jobs LIMIT 5');
      throw new Error(`Job '${jobId}' does not exist. Available: ${allJobs.rows.map((j: any) => j.id).join(', ')}`);
    }
    
    await query(
      `INSERT INTO job_applications (
        id, job_id, applicant_id, full_name, email, phone, location,
        linkedin_url, portfolio_url, "current_role", years_of_experience,
        notice_period, expected_salary, cover_letter, resume_url,
        status, current_step, submitted_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
      [
        applicationId,
        jobId,
        userId,
        applicationData.fullName,
        applicationData.email,
        applicationData.phone,
        applicationData.location,
        applicationData.linkedinUrl || null,
        applicationData.portfolioUrl || null,
        applicationData.currentRole || null,
        applicationData.yearsOfExperience || null,
        applicationData.noticePeriod || null,
        applicationData.expectedSalary || null,
        applicationData.coverLetter || null,
        applicationData.resumeUrl || null,
        'submitted',
        1,
        new Date().toISOString()
      ]
    );

    // Create timeline event
    await query(
      `INSERT INTO application_timeline (application_id, stage, event_type, description, is_completed)
       VALUES ($1, $2, $3, $4, $5)`,
      [applicationId, 'Application Submitted', 'status_change', 'Application successfully submitted', true]
    );

    // Update candidate application counts
    await updateCandidateApplicationCounts(userId);

    return { success: true, applicationId };
  } catch (error) {
    console.error('Error submitting application:', error);
    throw error;
  }
}

// ===== INTERVIEWS =====

export async function getUserInterviews(userId: string) {
  try {
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    if (!dbUrl) {
      console.error('❌ DATABASE_URL not set');
      return [];
    }
    
    const query = await getQueryFunction();
    
    // Check if table exists
    try {
      await query(`SELECT 1 FROM interview_schedules LIMIT 1`);
    } catch (tableError) {
      console.error('⚠️ interview_schedules table does not exist');
      return [];
    }
    
    const result = await query(
      `SELECT 
        i.*,
        ja.id as application_id,
        j.title as position
      FROM interview_schedules i
      LEFT JOIN job_applications ja ON i.application_id = ja.id
      LEFT JOIN jobs j ON i.job_id = j.id
      WHERE i.candidate_id = $1
      ORDER BY i.scheduled_date DESC`,
      [userId]
    );
    
    console.log(`📊 Found ${result.rows.length} interviews`);
    
    if (result.rows.length === 0) {
      return [];
    }
    
    const interviews = result.rows.map((row: any) => ({
      id: row.id,
      applicationId: row.application_id,
      userId: row.candidate_id,
      position: row.position,
      type: row.interview_type,
      date: new Date(row.scheduled_date).toLocaleDateString('en-US', { 
        month: 'long', 
        day: 'numeric', 
        year: 'numeric' 
      }),
      time: new Date(row.scheduled_date).toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit' 
      }),
      dateTime: row.scheduled_date,
      duration: row.duration_minutes,
      interviewer: row.interviewer_name || 'Hiring Manager',
      interviewerTitle: row.interviewer_title || 'Recruiter',
      location: row.location,
      link: row.meeting_link,
      status: row.status,
      notes: row.notes,
      stage: row.stage,
      createdAt: row.created_at
    }));
    
    return interviews;
  } catch (error) {
    console.error('❌ Error fetching interviews:', error);
    return [];
  }
}

export async function scheduleInterview(userId: string, applicationId: string, interviewData: any) {
  try {
    const query = await getQueryFunction();
    const interviewId = crypto.randomUUID();
    
    // Get job_id from application
    const appResult = await query(
      `SELECT job_id FROM job_applications WHERE id = $1`,
      [applicationId]
    );
    
    if (!appResult.rows.length) {
      throw new Error('Application not found');
    }
    
    const jobId = appResult.rows[0].job_id;
    
    // Insert interview
    await query(
      `INSERT INTO interview_schedules (
        id, application_id, candidate_id, job_id, interview_type, stage,
        scheduled_date, duration_minutes, interviewer_id, interviewer_name,
        interviewer_title, location, meeting_link, status, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        interviewId,
        applicationId,
        userId,
        jobId,
        interviewData.type || 'video',
        interviewData.stage || 1,
        interviewData.scheduledDate,
        interviewData.duration || 60,
        interviewData.interviewerId || null,
        interviewData.interviewerName || 'Hiring Manager',
        interviewData.interviewerTitle || 'Senior Recruiter',
        interviewData.location || 'Video Call',
        interviewData.meetingLink || null,
        'scheduled',
        interviewData.notes || null
      ]
    );

    // Update application status
    await query(
      `UPDATE job_applications 
       SET status = 'interviewed', current_step = 2, updated_at = NOW()
       WHERE id = $1`,
      [applicationId]
    );

    // Add timeline event
    await query(
      `INSERT INTO application_timeline (application_id, stage, event_type, is_upcoming)
       VALUES ($1, $2, $3, $4)`,
      [applicationId, 'Interview', 'interview_scheduled', true]
    );

    return { success: true, interviewId };
  } catch (error) {
    console.error('Error scheduling interview:', error);
    throw error;
  }
}

// ===== DOCUMENTS (still in KV store temporarily) =====

export async function getUserDocuments(userId: string) {
  try {
    const documents = await kv.getByPrefix(`document:user:${userId}:`);
    return documents.sort((a, b) => 
      new Date(b.uploadedDate).getTime() - new Date(a.uploadedDate).getTime()
    );
  } catch (error) {
    console.error('Error fetching user documents:', error);
    return [];
  }
}

export async function uploadDocument(userId: string, documentData: any) {
  try {
    const documentId = crypto.randomUUID();
    const document = {
      id: documentId,
      userId,
      ...documentData,
      uploadedDate: new Date().toISOString(),
      status: 'active'
    };

    await kv.set(`document:user:${userId}:${documentId}`, document);
    return { success: true, document };
  } catch (error) {
    console.error('Error uploading document:', error);
    throw error;
  }
}

export async function deleteDocument(userId: string, documentId: string) {
  try {
    await kv.del(`document:user:${userId}:${documentId}`);
    return { success: true };
  } catch (error) {
    console.error('Error deleting document:', error);
    throw error;
  }
}

// ===== MESSAGES =====

export async function getUserMessages(userId: string) {
  try {
    console.log(`💬 getUserMessages called for user: ${userId}`);
    
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    if (!dbUrl) {
      console.error('❌ DATABASE_URL not set');
      return [];
    }
    
    const query = await getQueryFunction();
    
    // Check if table exists
    try {
      await query(`SELECT 1 FROM candidate_messages LIMIT 1`);
    } catch (tableError) {
      console.error('⚠️ candidate_messages table does not exist');
      return [];
    }
    
    console.log(`🔍 Querying candidate_messages for user: ${userId}`);
    
    const result = await query(
      `SELECT 
        cm1.thread_id,
        cm1.subject,
        cm1.sender_name as from,
        cm1.message_body as preview,
        cm1.created_at,
        cm1.is_read,
        cm1.application_id
      FROM candidate_messages cm1
      INNER JOIN (
        SELECT thread_id, MAX(created_at) as max_created
        FROM candidate_messages
        WHERE candidate_id = $1
        GROUP BY thread_id
      ) cm2 ON cm1.thread_id = cm2.thread_id AND cm1.created_at = cm2.max_created
      WHERE cm1.candidate_id = $1
      ORDER BY cm1.created_at DESC`,
      [userId]
    );
    
    console.log(`📊 Found ${result.rows.length} message threads`);
    
    if (result.rows.length === 0) {
      return [];
    }
    
    const messages = result.rows.map((row: any) => ({
      id: row.thread_id,
      from: row.from,
      subject: row.subject,
      preview: row.preview,
      date: new Date(row.created_at).toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric' 
      }),
      unread: !row.is_read,
      applicationId: row.application_id
    }));
    
    console.log(`✅ Returning ${messages.length} formatted message threads`);
    return messages;
  } catch (error) {
    console.error('❌ Error fetching messages:', error);
    return [];
  }
}

export async function getMessageThread(userId: string, threadId: string) {
  try {
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    if (!dbUrl) {
      console.error('❌ DATABASE_URL not set');
      return getDemoThread(threadId);
    }
    
    const query = await getQueryFunction();
    
    // Check if table exists
    try {
      await query(`SELECT 1 FROM candidate_messages LIMIT 1`);
    } catch (tableError) {
      console.error('⚠️ candidate_messages table does not exist');
      return getDemoThread(threadId);
    }
    
    const result = await query(
      `SELECT * FROM candidate_messages
       WHERE candidate_id = $1 AND thread_id = $2
       ORDER BY created_at ASC`,
      [userId, threadId]
    );
    
    if (!result.rows.length) {
      return getDemoThread(threadId);
    }
    
    const messages = result.rows.map((row: any) => ({
      id: row.id,
      sender: row.sender_name,
      senderType: row.sender_type,
      message: row.message_body,
      timestamp: row.created_at,
      isRecruiter: row.sender_type !== 'candidate',
      senderAvatar: row.sender_name.split(' ').map((n: string) => n[0]).join('').toUpperCase()
    }));
    
    const firstMessage = result.rows[0];
    
    return {
      id: threadId,
      userId,
      name: firstMessage.sender_name,
      avatar: firstMessage.sender_name.split(' ').map((n: string) => n[0]).join('').toUpperCase(),
      position: firstMessage.subject,
      starred: false,
      subject: firstMessage.subject,
      applicationId: firstMessage.application_id,
      messages
    };
  } catch (error) {
    console.error('Error fetching message thread:', error);
    return getDemoThread(threadId);
  }
}

// Demo thread fallback
function getDemoThread(threadId: string) {
  return {
    id: threadId,
    name: 'HR Team',
    avatar: 'HR',
    position: 'Application Status',
    starred: false,
    subject: 'Your Application',
    messages: [
      {
        id: '1',
        sender: 'HR Team',
        senderType: 'system',
        message: 'Thank you for your application!',
        timestamp: new Date().toISOString(),
        isRecruiter: true,
        senderAvatar: 'HR'
      }
    ]
  };
}

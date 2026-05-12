import { Hono } from 'npm:hono';
import * as kv from './kv_store.tsx';
import * as db from './db.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const app = new Hono();

// Get Supabase client
function getSupabaseClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL') || '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );
}

// Middleware to check if user is superadmin/HR
async function checkHRPermissions(c: any, next: any) {
  const authHeader = c.req.header('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ code: 401, message: 'Missing authorization header' }, 401);
  }
  
  const accessToken = authHeader.split(' ')[1];
  const supabase = getSupabaseClient();
  
  const { data: { user }, error } = await supabase.auth.getUser(accessToken);
  
  if (!user || error) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  
  // Check if user has HR or superadmin role
  const roles = user.user_metadata?.roles || [];
  if (!roles.includes('hr') && !roles.includes('superadmin')) {
    return c.json({ error: 'Insufficient permissions' }, 403);
  }
  
  c.set('userId', user.id);
  c.set('userRoles', roles);
  await next();
}

// Apply HR permissions check to all routes
app.use('*', checkHRPermissions);

// ============================================================
// ORGANIZATION STRUCTURE
// ============================================================

// Get organization structure
app.get('/organization', async (c) => {
  try {
    const structure = await kv.get('hr:organization:structure') || {
      groups: [],
      divisions: [],
      departments: [],
      teams: []
    };
    return c.json(structure);
  } catch (error) {
    console.error('Error fetching organization structure:', error);
    return c.json({ error: 'Failed to fetch organization structure' }, 500);
  }
});

// Create/Update organization structure
app.post('/organization', async (c) => {
  try {
    const body = await c.req.json();
    await kv.set('hr:organization:structure', body);
    return c.json({ success: true, data: body });
  } catch (error) {
    console.error('Error updating organization structure:', error);
    return c.json({ error: 'Failed to update organization structure' }, 500);
  }
});

// Create team
app.post('/organization/teams', async (c) => {
  try {
    const body = await c.req.json();
    const teamId = crypto.randomUUID();
    const team = {
      id: teamId,
      ...body,
      createdAt: new Date().toISOString()
    };
    
    await kv.set(`hr:team:${teamId}`, team);
    
    // Add to structure
    const structure = await kv.get('hr:organization:structure') || { teams: [] };
    structure.teams = structure.teams || [];
    structure.teams.push(team);
    await kv.set('hr:organization:structure', structure);
    
    return c.json({ success: true, data: team });
  } catch (error) {
    console.error('Error creating team:', error);
    return c.json({ error: 'Failed to create team' }, 500);
  }
});

// ============================================================
// POSITIONS & JOBS
// ============================================================

// Get all positions
app.get('/positions', async (c) => {
  try {
    const positions = await kv.getByPrefix('hr:position:');
    return c.json(positions);
  } catch (error) {
    console.error('Error fetching positions:', error);
    return c.json({ error: 'Failed to fetch positions' }, 500);
  }
});

// Create position
app.post('/positions', async (c) => {
  try {
    const body = await c.req.json();
    const positionId = crypto.randomUUID();
    const position = {
      id: positionId,
      ...body,
      createdAt: new Date().toISOString()
    };
    
    await kv.set(`hr:position:${positionId}`, position);
    return c.json({ success: true, data: position });
  } catch (error) {
    console.error('Error creating position:', error);
    return c.json({ error: 'Failed to create position' }, 500);
  }
});

// Update position
app.put('/positions/:id', async (c) => {
  try {
    const positionId = c.req.param('id');
    const body = await c.req.json();
    const existing = await kv.get(`hr:position:${positionId}`);
    
    if (!existing) {
      return c.json({ error: 'Position not found' }, 404);
    }
    
    const updated = {
      ...existing,
      ...body,
      updatedAt: new Date().toISOString()
    };
    
    await kv.set(`hr:position:${positionId}`, updated);
    return c.json({ success: true, data: updated });
  } catch (error) {
    console.error('Error updating position:', error);
    return c.json({ error: 'Failed to update position' }, 500);
  }
});

// ============================================================
// JOB ADVERTISEMENTS
// ============================================================

// Get all job advertisements (from PostgreSQL)
app.get('/jobs', async (c) => {
  console.log('🔍 HR /jobs endpoint called');
  try {
    // Check if database is configured
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    
    if (!dbUrl) {
      console.error('❌ DATABASE_URL is not set for HR jobs endpoint');
      return c.json({ 
        success: false,
        jobs: [],
        error: 'Database not configured'
      }, 200);
    }

    const result = await db.getAll('SELECT * FROM jobs ORDER BY created_at DESC');
    console.log(`✅ HR jobs fetched: ${result.length} jobs`);
    return c.json(result);
  } catch (error) {
    console.error('❌ Error fetching jobs in HR endpoint:', error);
    return c.json({ error: 'Failed to fetch jobs' }, 500);
  }
});

// Create job advertisement (to PostgreSQL)
app.post('/jobs', async (c) => {
  console.log('➕ HR create job endpoint called');
  try {
    const body = await c.req.json();
    console.log('📝 Creating job with data:', body);
    
    // Check if database is configured
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    
    if (!dbUrl) {
      console.error('❌ DATABASE_URL is not set for HR jobs endpoint');
      return c.json({ 
        success: false,
        error: 'Database not configured'
      }, 200);
    }

    // Generate job ID
    const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    
    // Create job in PostgreSQL with all required fields
    const newJob = await db.insertOne(`
      INSERT INTO jobs 
      (id, title, department, location, type, specialty, description, about_role, 
       responsibilities, requirements, nice_to_have, benefits, hiring_process, 
       team_info, salary, status, tags)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      RETURNING *
    `, [
      jobId,
      body.title,
      body.department || 'General',
      body.location || 'Remote',
      body.type || 'Full-time',
      body.specialty || 'General',
      body.description || '',
      JSON.stringify(body.aboutRole || []),
      JSON.stringify(body.responsibilities || []),
      JSON.stringify(body.requirements || []),
      JSON.stringify(body.niceToHave || []),
      JSON.stringify(body.benefits || []),
      JSON.stringify(body.hiringProcess || []),
      body.teamInfo || '',
      body.salary || 'Competitive',
      'draft', // Always start as draft
      JSON.stringify(body.tags || [])
    ]);
    
    console.log('✅ Job created successfully:', jobId);
    return c.json({ success: true, data: newJob });
  } catch (error) {
    console.error('❌ Error creating job in HR endpoint:', error);
    return c.json({ error: 'Failed to create job', details: error.message }, 500);
  }
});

// Update job advertisement (in PostgreSQL)
app.put('/jobs/:id', async (c) => {
  console.log('✏️ HR update job endpoint called');
  try {
    const jobId = c.req.param('id');
    const body = await c.req.json();
    console.log(`📝 Updating job ${jobId} with data:`, body);
    
    // Check if database is configured
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    
    if (!dbUrl) {
      console.error('❌ DATABASE_URL is not set for HR jobs endpoint');
      return c.json({ 
        success: false,
        error: 'Database not configured'
      }, 200);
    }

    const existingJob = await db.getOne('SELECT * FROM jobs WHERE id = $1', [jobId]);
    
    if (!existingJob) {
      return c.json({ error: 'Job not found' }, 404);
    }
    
    // Build update query dynamically
    const fields = [];
    const values = [];
    let paramCount = 1;

    const allowedFields = [
      'title', 'department', 'location', 'type', 'specialty', 'description',
      'about_role', 'responsibilities', 'requirements', 'nice_to_have',
      'benefits', 'hiring_process', 'team_info', 'salary', 'status', 'tags'
    ];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        fields.push(`${field} = $${paramCount}`);
        // Handle arrays as JSON
        if (Array.isArray(body[field])) {
          values.push(JSON.stringify(body[field]));
        } else {
          values.push(body[field]);
        }
        paramCount++;
      }
    }

    if (fields.length === 0) {
      return c.json({ error: 'No valid fields to update' }, 400);
    }

    values.push(jobId);
    const updated = await db.updateOne(`
      UPDATE jobs 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `, values);
    
    console.log('✅ Job updated successfully:', jobId);
    return c.json({ success: true, data: updated });
  } catch (error) {
    console.error('❌ Error updating job in HR endpoint:', error);
    return c.json({ error: 'Failed to update job', details: error.message }, 500);
  }
});

// Publish job advertisement (in PostgreSQL)
app.post('/jobs/:id/publish', async (c) => {
  console.log('📢 HR publish job endpoint called');
  try {
    const jobId = c.req.param('id');
    console.log(`📝 Publishing job ${jobId}`);
    
    // Check if database is configured
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    
    if (!dbUrl) {
      console.error('❌ DATABASE_URL is not set for HR jobs endpoint');
      return c.json({ 
        success: false,
        error: 'Database not configured'
      }, 200);
    }

    const job = await db.getOne('SELECT * FROM jobs WHERE id = $1', [jobId]);
    
    if (!job) {
      return c.json({ error: 'Job not found' }, 404);
    }
    
    // Update job status to active (published)
    const updated = await db.updateOne(
      'UPDATE jobs SET status = $1 WHERE id = $2 RETURNING *',
      ['active', jobId]
    );
    
    console.log('✅ Job published successfully:', jobId);
    return c.json({ success: true, data: updated });
  } catch (error) {
    console.error('❌ Error publishing job in HR endpoint:', error);
    return c.json({ error: 'Failed to publish job', details: error.message }, 500);
  }
});

// ============================================================
// CANDIDATES
// ============================================================

// Get all candidates
app.get('/candidates', async (c) => {
  try {
    const applications = await kv.getByPrefix('application:');
    return c.json(applications);
  } catch (error) {
    console.error('Error fetching candidates:', error);
    return c.json({ error: 'Failed to fetch candidates' }, 500);
  }
});

// Get candidate details
app.get('/candidates/:id', async (c) => {
  try {
    const candidateId = c.req.param('id');
    const application = await kv.get(`application:${candidateId}`);
    
    if (!application) {
      return c.json({ error: 'Candidate not found' }, 404);
    }
    
    // Get user profile
    const profile = await kv.get(`user:${application.userId}:profile`);
    
    // Get documents
    const documents = await kv.getByPrefix(`document:user:${application.userId}:`);
    
    // Get interviews
    const interviews = await kv.getByPrefix(`interview:application:${candidateId}:`);
    
    return c.json({
      application,
      profile,
      documents,
      interviews
    });
  } catch (error) {
    console.error('Error fetching candidate details:', error);
    return c.json({ error: 'Failed to fetch candidate details' }, 500);
  }
});

// Update candidate status
app.put('/candidates/:id/status', async (c) => {
  try {
    const candidateId = c.req.param('id');
    const { status, feedback, nextSteps } = await c.req.json();
    
    const application = await kv.get(`application:${candidateId}`);
    if (!application) {
      return c.json({ error: 'Candidate not found' }, 404);
    }
    
    application.status = status;
    application.statusType = status;
    application.feedback = feedback;
    application.nextSteps = nextSteps;
    application.lastUpdate = new Date().toISOString();
    
    // Update timeline
    if (!application.timeline) {
      application.timeline = [];
    }
    
    application.timeline.push({
      stage: status,
      date: new Date().toISOString(),
      feedback,
      completed: true
    });
    
    await kv.set(`application:${candidateId}`, application);
    
    return c.json({ success: true, data: application });
  } catch (error) {
    console.error('Error updating candidate status:', error);
    return c.json({ error: 'Failed to update candidate status' }, 500);
  }
});

// ============================================================
// INTERVIEWS
// ============================================================

// Get all recruiter availabilities
app.get('/availabilities', async (c) => {
  try {
    const userId = c.get('userId');
    const availabilities = await kv.getByPrefix(`hr:availability:${userId}:`);
    return c.json(availabilities);
  } catch (error) {
    console.error('Error fetching availabilities:', error);
    return c.json({ error: 'Failed to fetch availabilities' }, 500);
  }
});

// Set recruiter availability
app.post('/availabilities', async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json();
    
    const availabilityId = crypto.randomUUID();
    const availability = {
      id: availabilityId,
      recruiterId: userId,
      ...body,
      createdAt: new Date().toISOString()
    };
    
    await kv.set(`hr:availability:${userId}:${availabilityId}`, availability);
    return c.json({ success: true, data: availability });
  } catch (error) {
    console.error('Error creating availability:', error);
    return c.json({ error: 'Failed to create availability' }, 500);
  }
});

// Delete availability
app.delete('/availabilities/:id', async (c) => {
  try {
    const userId = c.get('userId');
    const availabilityId = c.req.param('id');
    await kv.del(`hr:availability:${userId}:${availabilityId}`);
    return c.json({ success: true });
  } catch (error) {
    console.error('Error deleting availability:', error);
    return c.json({ error: 'Failed to delete availability' }, 500);
  }
});

// Get available time slots for a position/stage
app.get('/positions/:positionId/available-slots', async (c) => {
  try {
    const positionId = c.req.param('positionId');
    const stage = c.req.query('stage') || '1';
    
    // Get position to find assigned interviewer
    const position = await kv.get(`hr:position:${positionId}`);
    if (!position || !position.interviewPipeline) {
      return c.json({ error: 'Position or interview pipeline not found' }, 404);
    }
    
    const stageConfig = position.interviewPipeline.find((s: any) => s.stage === parseInt(stage));
    if (!stageConfig) {
      return c.json({ error: 'Stage not found' }, 404);
    }
    
    // Get interviewer's availabilities
    const availabilities = await kv.getByPrefix(`hr:availability:${stageConfig.interviewerId}:`);
    
    // Get existing interviews to filter out booked slots
    const interviews = await kv.getByPrefix('interview:');
    const bookedSlots = interviews
      .filter((i: any) => i.interviewerId === stageConfig.interviewerId)
      .map((i: any) => i.dateTime);
    
    // Generate available slots from availability patterns
    const slots = generateTimeSlots(availabilities, bookedSlots);
    
    return c.json({ 
      slots, 
      interviewer: stageConfig.interviewer,
      interviewerId: stageConfig.interviewerId 
    });
  } catch (error) {
    console.error('Error fetching available slots:', error);
    return c.json({ error: 'Failed to fetch available slots' }, 500);
  }
});

// Helper function to generate time slots
function generateTimeSlots(availabilities: any[], bookedSlots: string[]) {
  const slots = [];
  const now = new Date();
  const maxDays = 30; // Generate slots for next 30 days
  
  for (let day = 0; day < maxDays; day++) {
    const date = new Date(now);
    date.setDate(date.getDate() + day);
    const dayOfWeek = date.toLocaleDateString('en-US', { weekday: 'long' });
    
    // Find availabilities for this day
    const dayAvailabilities = availabilities.filter(a => 
      a.recurring && a.daysOfWeek?.includes(dayOfWeek)
    );
    
    for (const avail of dayAvailabilities) {
      const startTime = avail.startTime; // e.g., "09:00"
      const endTime = avail.endTime; // e.g., "17:00"
      const duration = avail.slotDuration || 60; // minutes
      
      // Generate slots between start and end time
      let currentTime = startTime;
      while (currentTime < endTime) {
        const dateTime = `${date.toISOString().split('T')[0]}T${currentTime}:00`;
        
        if (!bookedSlots.includes(dateTime) && new Date(dateTime) > now) {
          slots.push({
            dateTime,
            date: date.toISOString().split('T')[0],
            time: currentTime,
            displayDate: date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
            displayTime: formatTime(currentTime),
            duration
          });
        }
        
        // Increment by duration
        currentTime = addMinutes(currentTime, duration);
      }
    }
  }
  
  return slots.slice(0, 50); // Limit to 50 slots
}

function addMinutes(time: string, minutes: number) {
  const [hours, mins] = time.split(':').map(Number);
  const totalMins = hours * 60 + mins + minutes;
  const newHours = Math.floor(totalMins / 60);
  const newMins = totalMins % 60;
  return `${String(newHours).padStart(2, '0')}:${String(newMins).padStart(2, '0')}`;
}

function formatTime(time: string) {
  const [hours, mins] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${String(mins).padStart(2, '0')} ${period}`;
}

// Create interview for candidate
app.post('/candidates/:id/interviews', async (c) => {
  try {
    const candidateId = c.req.param('id');
    const body = await c.req.json();
    
    const application = await kv.get(`application:${candidateId}`);
    if (!application) {
      return c.json({ error: 'Candidate not found' }, 404);
    }
    
    const interviewId = crypto.randomUUID();
    const interview = {
      id: interviewId,
      applicationId: candidateId,
      userId: application.userId,
      ...body,
      status: 'scheduled',
      createdAt: new Date().toISOString()
    };
    
    await kv.set(`interview:application:${candidateId}:${interviewId}`, interview);
    
    // Also store in user's interviews
    await kv.set(`interview:user:${application.userId}:${interviewId}`, interview);
    
    return c.json({ success: true, data: interview });
  } catch (error) {
    console.error('Error creating interview:', error);
    return c.json({ error: 'Failed to create interview' }, 500);
  }
});

// Get interview steps template
app.get('/interview-steps', async (c) => {
  try {
    const steps = await kv.get('hr:interview:steps') || [];
    return c.json(steps);
  } catch (error) {
    console.error('Error fetching interview steps:', error);
    return c.json({ error: 'Failed to fetch interview steps' }, 500);
  }
});

// Create/Update interview steps template
app.post('/interview-steps', async (c) => {
  try {
    const body = await c.req.json();
    await kv.set('hr:interview:steps', body);
    return c.json({ success: true, data: body });
  } catch (error) {
    console.error('Error updating interview steps:', error);
    return c.json({ error: 'Failed to update interview steps' }, 500);
  }
});

// ============================================================
// CANDIDATE TO EMPLOYEE TRANSITION
// ============================================================

// Convert candidate to employee
app.post('/candidates/:id/convert-to-employee', async (c) => {
  try {
    const candidateId = c.req.param('id');
    const body = await c.req.json();
    
    const application = await kv.get(`application:${candidateId}`);
    if (!application) {
      return c.json({ error: 'Candidate not found' }, 404);
    }
    
    // Update user profile to add employee role
    const profile = await kv.get(`user:${application.userId}:profile`);
    if (!profile.roles.includes('employee')) {
      profile.roles.push('employee');
    }
    
    // Create employee record
    const employeeId = crypto.randomUUID();
    const employee = {
      id: employeeId,
      userId: application.userId,
      applicationId: candidateId,
      ...body,
      status: 'active',
      hireDate: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };
    
    await kv.set(`employee:${employeeId}`, employee);
    await kv.set(`user:${application.userId}:profile`, profile);
    
    // Update application status
    application.status = 'hired';
    application.statusType = 'hired';
    application.employeeId = employeeId;
    await kv.set(`application:${candidateId}`, application);
    
    return c.json({ success: true, data: employee });
  } catch (error) {
    console.error('Error converting candidate to employee:', error);
    return c.json({ error: 'Failed to convert candidate to employee' }, 500);
  }
});

// ============================================================
// MESSAGING
// ============================================================

// Send message to candidate
app.post('/candidates/:id/messages', async (c) => {
  try {
    const candidateId = c.req.param('id');
    const { message, subject } = await c.req.json();
    
    const application = await kv.get(`application:${candidateId}`);
    if (!application) {
      return c.json({ error: 'Candidate not found' }, 404);
    }
    
    // Find or create message thread
    const threads = await kv.getByPrefix(`message:thread:user:${application.userId}:`);
    let thread = threads.find(t => t.applicationId === candidateId);
    
    if (!thread) {
      const threadId = crypto.randomUUID();
      thread = {
        id: threadId,
        userId: application.userId,
        applicationId: candidateId,
        name: 'HR Team',
        avatar: 'H',
        position: application.jobTitle,
        messages: []
      };
    }
    
    // Add message
    const messageId = crypto.randomUUID();
    const newMessage = {
      id: messageId,
      sender: 'HR Team',
      senderAvatar: 'H',
      message,
      subject,
      timestamp: new Date().toISOString(),
      isRecruiter: true
    };
    
    thread.messages.push(newMessage);
    thread.lastMessage = message;
    thread.lastMessageTime = new Date().toISOString();
    thread.timestamp = 'Just now';
    thread.unread = true;
    
    await kv.set(`message:thread:user:${application.userId}:${thread.id}`, thread);
    
    return c.json({ success: true, data: newMessage });
  } catch (error) {
    console.error('Error sending message:', error);
    return c.json({ error: 'Failed to send message' }, 500);
  }
});

// ============================================================
// EMPLOYEES
// ============================================================

// Get all employees
app.get('/employees', async (c) => {
  try {
    const employees = await kv.getByPrefix('employee:');
    return c.json(employees);
  } catch (error) {
    console.error('Error fetching employees:', error);
    return c.json({ error: 'Failed to fetch employees' }, 500);
  }
});

// Get employee details
app.get('/employees/:id', async (c) => {
  try {
    const employeeId = c.req.param('id');
    const employee = await kv.get(`employee:${employeeId}`);
    
    if (!employee) {
      return c.json({ error: 'Employee not found' }, 404);
    }
    
    // Get user profile
    const profile = await kv.get(`user:${employee.userId}:profile`);
    
    return c.json({
      employee,
      profile
    });
  } catch (error) {
    console.error('Error fetching employee details:', error);
    return c.json({ error: 'Failed to fetch employee details' }, 500);
  }
});

// ============================================================
// DASHBOARD STATS
// ============================================================

app.get('/stats', async (c) => {
  try {
    // Check if database is configured
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    
    let jobs = [];
    let jobsFromDB = false;
    
    if (dbUrl) {
      try {
        // Try to get jobs from PostgreSQL
        jobs = await db.getAll('SELECT * FROM jobs');
        jobsFromDB = true;
        console.log(`✅ Stats: fetched ${jobs.length} jobs from PostgreSQL`);
      } catch (error) {
        console.error('⚠️ Stats: Failed to fetch jobs from PostgreSQL, using empty array:', error);
        jobs = [];
      }
    } else {
      console.log('⚠️ Stats: DATABASE_URL not set, using empty jobs array');
    }
    
    const [
      applications,
      employees,
      positions
    ] = await Promise.all([
      kv.getByPrefix('application:'),
      kv.getByPrefix('employee:'),
      kv.getByPrefix('hr:position:')
    ]);
    
    // Calculate stats
    const activeApplications = applications.filter(a => 
      ['submitted', 'screening', 'interview'].includes(a.status)
    ).length;
    
    const publishedJobs = jobsFromDB 
      ? jobs.filter(j => j.status === 'active').length  // PostgreSQL uses 'active' for published
      : 0;
    
    const activeEmployees = employees.filter(e => e.status === 'active').length;
    
    // Interviews scheduled today
    const today = new Date().toISOString().split('T')[0];
    const allInterviews = await kv.getByPrefix('interview:');
    const todayInterviews = allInterviews.filter(i => 
      i.date?.startsWith(today) && i.status === 'scheduled'
    ).length;
    
    return c.json({
      activeApplications,
      publishedJobs,
      activeEmployees,
      totalPositions: positions.length,
      todayInterviews,
      totalApplications: applications.length,
      totalJobs: jobs.length
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    return c.json({ error: 'Failed to fetch stats' }, 500);
  }
});

export default app;
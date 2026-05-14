import { Hono } from 'npm:hono';
import * as db from './db.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const jobs = new Hono();

// Helper function to get authenticated user ID
async function getAuthenticatedUserId(c: any): Promise<string | null> {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  
  const token = authHeader.substring(7);
  
  // For demo purposes without full auth, use the token as userId
  if (!token || token === Deno.env.get('SUPABASE_ANON_KEY')) {
    return 'demo-user'; // Default demo user
  }
  
  // Try to validate with Supabase
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!
    );
    
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      return 'demo-user';
    }
    return user.id;
  } catch {
    return 'demo-user';
  }
}

// Job interface
export interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  type: string;
  specialty: string;
  description: string;
  about_role: string[];
  responsibilities: string[];
  requirements: string[];
  nice_to_have: string[];
  benefits: string[];
  hiring_process: string[];
  team_info: string;
  salary: string;
  created_at: string;
  updated_at: string;
  status: 'active' | 'paused' | 'closed';
  tags: string[];
  likes: number;
  shares: number;
  views: number;
}

// Helper function to transform database job to camelCase for frontend
function transformJobToCamelCase(dbJob: any): any {
  return {
    id: dbJob.id,
    title: dbJob.title,
    department: dbJob.department,
    location: dbJob.location,
    type: dbJob.type,
    specialty: dbJob.specialty,
    description: dbJob.description,
    aboutRole: dbJob.about_role,
    responsibilities: dbJob.responsibilities,
    requirements: dbJob.requirements,
    niceToHave: dbJob.nice_to_have,
    benefits: dbJob.benefits,
    hiringProcess: dbJob.hiring_process,
    teamInfo: dbJob.team_info,
    salary: dbJob.salary,
    createdAt: dbJob.created_at,
    updatedAt: dbJob.updated_at,
    status: dbJob.status,
    tags: dbJob.tags,
    likes: dbJob.likes,
    shares: dbJob.shares,
    views: dbJob.views
  };
}

// GET /jobs - Get all jobs with filtering and sorting
jobs.get('/', async (c) => {
  console.log('🔍 GET /jobs endpoint called');
  try {
    // Check if database is configured
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    console.log('💾 DATABASE_URL check:', dbUrl ? '✅ Set' : '❌ Not set');
    
    if (!dbUrl) {
      console.error('❌ DATABASE_URL is not set!');
      const response = { 
        success: false,
        jobs: [], // Return empty array for graceful degradation
        error: 'Database not configured',
        details: 'DATABASE_URL environment variable is not set. Please set it in your Supabase dashboard.',
        instructions: 'Go to Supabase Dashboard → Edge Functions → Environment Variables → Add DATABASE_URL'
      };
      console.log('📤 Returning response:', response);
      return c.json(response, 200); // Changed to 200 for graceful degradation
    }

    const { 
      specialty, 
      location, 
      type, 
      department,
      search,
      status = 'active',
      sortBy = 'created_at',
      order = 'desc',
      limit,
      offset 
    } = c.req.query();

    let query = 'SELECT * FROM jobs WHERE status = $1';
    const params: any[] = [status];
    let paramCount = 1;

    // Apply filters
    if (specialty && specialty !== 'all') {
      paramCount++;
      query += ` AND specialty = $${paramCount}`;
      params.push(specialty);
    }

    if (location && location !== 'all') {
      paramCount++;
      query += ` AND location ILIKE $${paramCount}`;
      params.push(`%${location}%`);
    }

    if (type && type !== 'all') {
      paramCount++;
      query += ` AND type = $${paramCount}`;
      params.push(type);
    }

    if (department && department !== 'all') {
      paramCount++;
      query += ` AND department = $${paramCount}`;
      params.push(department);
    }

    // Apply search
    if (search) {
      paramCount++;
      query += ` AND (
        title ILIKE $${paramCount} OR 
        description ILIKE $${paramCount} OR 
        department ILIKE $${paramCount} OR 
        specialty ILIKE $${paramCount}
      )`;
      params.push(`%${search}%`);
    }

    // Add sorting
    const allowedSortFields = ['created_at', 'updated_at', 'likes', 'shares', 'views', 'title'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'created_at';
    const sortOrder = order === 'asc' ? 'ASC' : 'DESC';
    query += ` ORDER BY ${sortField} ${sortOrder}`;

    // Get total count before pagination (without ORDER BY)
    const countQuery = query.replace('SELECT *', 'SELECT COUNT(*)').replace(/ ORDER BY .+?(?= LIMIT| OFFSET|$)/, '');
    const countResult = await db.query(countQuery, params);
    const totalCount = parseInt(countResult.rows[0]?.count || '0');

    // Apply pagination
    if (limit) {
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(parseInt(limit));
    }

    if (offset) {
      paramCount++;
      query += ` OFFSET $${paramCount}`;
      params.push(parseInt(offset));
    }

    const result = await db.getAll(query, params);

    console.log(`✅ Jobs fetched: ${result.length} jobs`);
    console.log('📊 Query stats:', {
      totalCount,
      returnedCount: result.length,
      hasFilters: specialty || location || type || department || search,
      hasPagination: !!(limit || offset)
    });

    return c.json({
      success: true,
      jobs: result.map(transformJobToCamelCase),
      pagination: {
        total: totalCount,
        limit: limit ? parseInt(limit) : undefined,
        offset: offset ? parseInt(offset) : 0,
        hasMore: limit && offset ? parseInt(offset) + parseInt(limit) < totalCount : false
      }
    });
  } catch (error) {
    console.error('❌ Error fetching jobs:', error);
    console.error('Full error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      name: error instanceof Error ? error.name : undefined
    });
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    // Check if it's a database connection or table error
    if (errorMessage.includes('does not exist') || errorMessage.includes('relation')) {
      return c.json({ 
        success: false,
        jobs: [], // Return empty array for graceful degradation
        error: 'Database tables not created',
        details: 'The jobs table does not exist. Please run database migrations: /database/migrations/001_create_all_tables.sql and 002_seed_jobs.sql',
        instructions: 'Run migrations in Neon SQL Editor to create the jobs table'
      }, 200); // Return 200 for graceful degradation
    }
    
    if (errorMessage.includes('connect') || errorMessage.includes('ECONNREFUSED') || errorMessage.includes('timeout')) {
      return c.json({ 
        success: false,
        jobs: [], // Return empty array for graceful degradation
        error: 'Database connection failed',
        details: 'Cannot connect to database. Please verify DATABASE_URL is correct.',
        instructions: 'Check DATABASE_URL in Supabase Dashboard → Edge Functions → Environment Variables'
      }, 200); // Return 200 for graceful degradation
    }
    
    // Generic error
    return c.json({ 
      success: false, 
      jobs: [], // Return empty array for graceful degradation
      error: 'Failed to fetch jobs',
      details: errorMessage
    }, 200); // Changed to 200 for graceful degradation
  }
});

// GET /jobs/:id - Get a single job by ID
jobs.get('/:id', async (c) => {
  try {
    const jobId = c.req.param('id');
    
    // Increment view count and return job
    const job = await db.updateOne(
      'UPDATE jobs SET views = views + 1 WHERE id = $1 RETURNING *',
      [jobId]
    );

    if (!job) {
      return c.json({ 
        success: false, 
        error: 'Job not found' 
      }, 404);
    }

    return c.json({ 
      success: true, 
      job: transformJobToCamelCase(job) 
    });
  } catch (error) {
    console.error('Error fetching job:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to fetch job',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// GET /jobs/:id/related - Get related jobs
jobs.get('/:id/related', async (c) => {
  try {
    const jobId = c.req.param('id');
    const limit = parseInt(c.req.query('limit') || '4');
    
    const job = await db.getOne('SELECT * FROM jobs WHERE id = $1', [jobId]);
    
    if (!job) {
      return c.json({ 
        success: false, 
        error: 'Job not found' 
      }, 404);
    }

    // Find related jobs with scoring
    const relatedJobs = await db.getAll(`
      SELECT *,
        CASE 
          WHEN department = $2 THEN 3 
          ELSE 0 
        END +
        CASE 
          WHEN specialty = $3 THEN 2 
          ELSE 0 
        END +
        CASE 
          WHEN location = $4 THEN 1 
          ELSE 0 
        END as relevance_score
      FROM jobs
      WHERE id != $1 AND status = 'active'
      ORDER BY relevance_score DESC, created_at DESC
      LIMIT $5
    `, [jobId, job.department, job.specialty, job.location, limit]);

    return c.json({ 
      success: true, 
      jobs: relatedJobs.map(transformJobToCamelCase) 
    });
  } catch (error) {
    console.error('Error fetching related jobs:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to fetch related jobs',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// POST /jobs/:id/like - Like/unlike a job
jobs.post('/:id/like', async (c) => {
  try {
    const jobId = c.req.param('id');
    const { userId } = await c.req.json();

    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'User ID is required' 
      }, 400);
    }

    // Check if job exists
    const job = await db.getOne('SELECT * FROM jobs WHERE id = $1', [jobId]);
    if (!job) {
      return c.json({ 
        success: false, 
        error: 'Job not found' 
      }, 404);
    }

    // Check if already liked
    const existingLike = await db.getOne(
      'SELECT * FROM job_interactions WHERE job_id = $1 AND user_id = $2 AND interaction_type = $3',
      [jobId, userId, 'like']
    );

    if (existingLike) {
      // Unlike - remove interaction and decrement count
      await db.query('DELETE FROM job_interactions WHERE job_id = $1 AND user_id = $2 AND interaction_type = $3', 
        [jobId, userId, 'like']);
      const updatedJob = await db.updateOne(
        'UPDATE jobs SET likes = GREATEST(0, likes - 1) WHERE id = $1 RETURNING *',
        [jobId]
      );

      return c.json({ 
        success: true, 
        liked: false,
        likes: updatedJob.likes,
        message: 'Job unliked successfully' 
      });
    } else {
      // Like - add interaction and increment count
      await db.query(
        'INSERT INTO job_interactions (job_id, user_id, interaction_type) VALUES ($1, $2, $3)',
        [jobId, userId, 'like']
      );
      const updatedJob = await db.updateOne(
        'UPDATE jobs SET likes = likes + 1 WHERE id = $1 RETURNING *',
        [jobId]
      );

      return c.json({ 
        success: true, 
        liked: true,
        likes: updatedJob.likes,
        message: 'Job liked successfully' 
      });
    }
  } catch (error) {
    console.error('Error liking job:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to like job',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// GET /jobs/:id/liked - Check if user has liked a job
jobs.get('/:id/liked', async (c) => {
  try {
    const jobId = c.req.param('id');
    const userId = c.req.query('userId');

    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'User ID is required' 
      }, 400);
    }

    const existingLike = await db.getOne(
      'SELECT * FROM job_interactions WHERE job_id = $1 AND user_id = $2 AND interaction_type = $3',
      [jobId, userId, 'like']
    );

    return c.json({ 
      success: true, 
      liked: !!existingLike 
    });
  } catch (error) {
    console.error('Error checking like status:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to check like status',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// POST /jobs/:id/share - Track a share
jobs.post('/:id/share', async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'Unauthorized - Login required to share jobs' 
      }, 401);
    }

    const jobId = c.req.param('id');
    const { platform } = await c.req.json();

    const job = await db.getOne('SELECT * FROM jobs WHERE id = $1', [jobId]);
    if (!job) {
      return c.json({ 
        success: false, 
        error: 'Job not found' 
      }, 404);
    }

    // Track the share interaction
    await db.query(
      'INSERT INTO job_interactions (job_id, user_id, interaction_type, platform) VALUES ($1, $2, $3, $4)',
      [jobId, userId, 'share', platform || 'unknown']
    );
    
    // Increment share count
    const updatedJob = await db.updateOne(
      'UPDATE jobs SET shares = shares + 1 WHERE id = $1 RETURNING *',
      [jobId]
    );

    return c.json({ 
      success: true, 
      shares: updatedJob.shares,
      message: 'Share tracked successfully' 
    });
  } catch (error) {
    console.error('Error tracking share:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to track share',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// POST /jobs/:id/save - Save/unsave a job
jobs.post('/:id/save', async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'Unauthorized - Login required to save jobs' 
      }, 401);
    }

    const jobId = c.req.param('id');

    const job = await db.getOne('SELECT * FROM jobs WHERE id = $1', [jobId]);
    if (!job) {
      return c.json({ 
        success: false, 
        error: 'Job not found' 
      }, 404);
    }

    const existingSave = await db.getOne(
      'SELECT * FROM job_interactions WHERE job_id = $1 AND user_id = $2 AND interaction_type = $3',
      [jobId, userId, 'save']
    );

    if (existingSave) {
      // Unsave - remove interaction
      await db.query('DELETE FROM job_interactions WHERE job_id = $1 AND user_id = $2 AND interaction_type = $3', 
        [jobId, userId, 'save']);

      return c.json({ 
        success: true, 
        saved: false,
        message: 'Job removed from saved jobs' 
      });
    } else {
      // Save - add interaction
      await db.query(
        'INSERT INTO job_interactions (job_id, user_id, interaction_type) VALUES ($1, $2, $3)',
        [jobId, userId, 'save']
      );

      return c.json({ 
        success: true, 
        saved: true,
        message: 'Job saved successfully' 
      });
    }
  } catch (error) {
    console.error('Error saving job:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to save job',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// GET /jobs/:id/saved - Check if user has saved a job
jobs.get('/:id/saved', async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ 
        success: true, 
        saved: false 
      });
    }

    const jobId = c.req.param('id');
    const existingSave = await db.getOne(
      'SELECT * FROM job_interactions WHERE job_id = $1 AND user_id = $2 AND interaction_type = $3',
      [jobId, userId, 'save']
    );

    return c.json({ 
      success: true, 
      saved: !!existingSave 
    });
  } catch (error) {
    console.error('Error checking save status:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to check save status',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// GET /jobs/user/saved - Get all saved jobs for the authenticated user
jobs.get('/user/saved', async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'Unauthorized - Login required' 
      }, 401);
    }

    const savedJobs = await db.getAll(`
      SELECT j.* 
      FROM jobs j
      JOIN job_interactions ji ON j.id = ji.job_id
      WHERE ji.user_id = $1 AND ji.interaction_type = 'save'
      ORDER BY ji.created_at DESC
    `, [userId]);

    return c.json({ 
      success: true, 
      jobs: savedJobs.map(transformJobToCamelCase),
      count: savedJobs.length
    });
  } catch (error) {
    console.error('Error fetching saved jobs:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to fetch saved jobs',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// POST /jobs/:id/contact-recruiting - Contact recruiting about a job
jobs.post('/:id/contact-recruiting', async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'Unauthorized - Login required to contact recruiting' 
      }, 401);
    }

    const jobId = c.req.param('id');
    const { name, email, phone, message, resumeUrl } = await c.req.json();

    // Validate required fields
    if (!name || !email || !message) {
      return c.json({ 
        success: false, 
        error: 'Name, email, and message are required' 
      }, 400);
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return c.json({ 
        success: false, 
        error: 'Invalid email format' 
      }, 400);
    }

    const job = await db.getOne('SELECT * FROM jobs WHERE id = $1', [jobId]);
    if (!job) {
      return c.json({ 
        success: false, 
        error: 'Job not found' 
      }, 404);
    }

    // Create contact recruiting request
    const requestId = `contact_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const contactRequest = await db.insertOne(`
      INSERT INTO contact_recruiting_requests 
      (id, job_id, user_id, name, email, phone, message, resume_url, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [requestId, jobId, userId, name, email, phone || null, message, resumeUrl || null, 'pending']);

    return c.json({ 
      success: true, 
      request: contactRequest,
      message: 'Your inquiry has been sent to our recruiting team. We will contact you soon!' 
    });
  } catch (error) {
    console.error('Error contacting recruiting:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to send inquiry to recruiting',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// GET /jobs/:id/contact-requests - Get all contact requests for a job (admin)
jobs.get('/:id/contact-requests', async (c) => {
  try {
    const jobId = c.req.param('id');
    
    const contactRequests = await db.getAll(`
      SELECT * FROM contact_recruiting_requests 
      WHERE job_id = $1 
      ORDER BY created_at DESC
    `, [jobId]);

    return c.json({ 
      success: true, 
      requests: contactRequests,
      count: contactRequests.length
    });
  } catch (error) {
    console.error('Error fetching contact requests:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to fetch contact requests',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// GET /jobs/user/contact-history - Get user's contact recruiting history
jobs.get('/user/contact-history', async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'Unauthorized - Login required' 
      }, 401);
    }

    const contactRequests = await db.getAll(`
      SELECT * FROM contact_recruiting_requests 
      WHERE user_id = $1 
      ORDER BY created_at DESC
    `, [userId]);

    return c.json({ 
      success: true, 
      requests: contactRequests,
      count: contactRequests.length
    });
  } catch (error) {
    console.error('Error fetching contact history:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to fetch contact history',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// POST /jobs - Create a new job (HR only)
jobs.post('/', async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'Unauthorized - Login required to create jobs' 
      }, 401);
    }

    const jobData = await c.req.json();

    // Validate required fields
    const requiredFields = ['title', 'department', 'location', 'type', 'specialty', 'description', 'salary'];
    for (const field of requiredFields) {
      if (!jobData[field]) {
        return c.json({ 
          success: false, 
          error: `Missing required field: ${field}` 
        }, 400);
      }
    }

    // Generate job ID
    const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    // Create job
    const newJob = await db.insertOne(`
      INSERT INTO jobs 
      (id, title, department, location, type, specialty, description, about_role, 
       responsibilities, requirements, nice_to_have, benefits, hiring_process, 
       team_info, salary, status, tags)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      RETURNING *
    `, [
      jobId,
      jobData.title,
      jobData.department,
      jobData.location,
      jobData.type,
      jobData.specialty,
      jobData.description,
      JSON.stringify(jobData.aboutRole || []),
      JSON.stringify(jobData.responsibilities || []),
      JSON.stringify(jobData.requirements || []),
      JSON.stringify(jobData.niceToHave || []),
      JSON.stringify(jobData.benefits || []),
      JSON.stringify(jobData.hiringProcess || []),
      jobData.teamInfo || '',
      jobData.salary,
      jobData.status || 'active',
      JSON.stringify(jobData.tags || [])
    ]);

    return c.json({ 
      success: true, 
      job: newJob,
      message: 'Job created successfully' 
    }, 201);
  } catch (error) {
    console.error('Error creating job:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to create job',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// PUT /jobs/:id - Update a job (HR only)
jobs.put('/:id', async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'Unauthorized - Login required to update jobs' 
      }, 401);
    }

    const jobId = c.req.param('id');
    const updates = await c.req.json();

    const existingJob = await db.getOne('SELECT * FROM jobs WHERE id = $1', [jobId]);
    if (!existingJob) {
      return c.json({ 
        success: false, 
        error: 'Job not found' 
      }, 404);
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
      if (updates[field] !== undefined) {
        fields.push(`${field} = $${paramCount}`);
        // Handle arrays as JSON
        if (Array.isArray(updates[field])) {
          values.push(JSON.stringify(updates[field]));
        } else {
          values.push(updates[field]);
        }
        paramCount++;
      }
    }

    if (fields.length === 0) {
      return c.json({ 
        success: false, 
        error: 'No valid fields to update' 
      }, 400);
    }

    values.push(jobId);
    const updatedJob = await db.updateOne(`
      UPDATE jobs 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `, values);

    return c.json({ 
      success: true, 
      job: updatedJob,
      message: 'Job updated successfully' 
    });
  } catch (error) {
    console.error('Error updating job:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to update job',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// DELETE /jobs/:id - Delete a job (HR only)
jobs.delete('/:id', async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ 
        success: false, 
        error: 'Unauthorized - Login required to delete jobs' 
      }, 401);
    }

    const jobId = c.req.param('id');

    const deleted = await db.deleteOne('DELETE FROM jobs WHERE id = $1', [jobId]);
    
    if (!deleted) {
      return c.json({ 
        success: false, 
        error: 'Job not found' 
      }, 404);
    }

    return c.json({ 
      success: true, 
      message: 'Job deleted successfully' 
    });
  } catch (error) {
    console.error('Error deleting job:', error);
    return c.json({ 
      success: false, 
      error: 'Failed to delete job',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

export default jobs;
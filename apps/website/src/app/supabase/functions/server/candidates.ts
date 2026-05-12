/**
 * Candidates Management Module
 * Handles candidate profiles in PostgreSQL
 */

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

/**
 * Candidate type definition
 */
export interface Candidate {
  id: string;
  user_id: string;
  resume_url?: string;
  linkedin_url?: string;
  portfolio_url?: string;
  current_role?: string;
  years_of_experience?: number;
  total_applications: number;
  active_applications: number;
  status: string;
  created_at: string;
  updated_at: string;
}

/**
 * Create or update candidate profile
 * This is called when a user applies for a job
 */
export async function createOrUpdateCandidate(
  userId: string,
  candidateData?: {
    resume_url?: string;
    linkedin_url?: string;
    portfolio_url?: string;
    current_role?: string;
    years_of_experience?: number;
  }
) {
  console.log(`📋 Creating/updating candidate profile for user: ${userId}`);
  
  try {
    const query = await getQueryFunction();
    
    // Check if candidate already exists
    const existing = await query(
      'SELECT * FROM candidates WHERE user_id = $1',
      [userId]
    );
    
    if (existing.rows.length > 0) {
      console.log(`ℹ️ Candidate profile already exists for user ${userId}`);
      
      // Update existing candidate
      const updateFields: string[] = [];
      const values: any[] = [];
      let paramCount = 1;
      
      if (candidateData?.resume_url) {
        updateFields.push(`resume_url = $${paramCount++}`);
        values.push(candidateData.resume_url);
      }
      
      if (candidateData?.linkedin_url) {
        updateFields.push(`linkedin_url = $${paramCount++}`);
        values.push(candidateData.linkedin_url);
      }
      
      if (candidateData?.portfolio_url) {
        updateFields.push(`portfolio_url = $${paramCount++}`);
        values.push(candidateData.portfolio_url);
      }
      
      if (candidateData?.current_role) {
        updateFields.push(`"current_role" = $${paramCount++}`);
        values.push(candidateData.current_role);
      }
      
      if (candidateData?.years_of_experience !== undefined) {
        updateFields.push(`years_of_experience = $${paramCount++}`);
        values.push(candidateData.years_of_experience);
      }
      
      if (updateFields.length > 0) {
        updateFields.push('updated_at = NOW()');
        values.push(userId);
        
        await query(
          `UPDATE candidates SET ${updateFields.join(', ')} WHERE user_id = $${paramCount}`,
          values
        );
        
        console.log(`✅ Updated candidate profile for user ${userId}`);
      }
      
      return existing.rows[0];
    }
    
    // Create new candidate
    const result = await query(
      `INSERT INTO candidates (
        user_id, resume_url, linkedin_url, portfolio_url, 
        "current_role", years_of_experience, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [
        userId,
        candidateData?.resume_url || null,
        candidateData?.linkedin_url || null,
        candidateData?.portfolio_url || null,
        candidateData?.current_role || null,
        candidateData?.years_of_experience || null,
        'active'
      ]
    );
    
    console.log(`✅ Created candidate profile for user ${userId}`);
    return result.rows[0];
    
  } catch (error) {
    console.error('❌ Error creating/updating candidate:', error);
    throw error;
  }
}

/**
 * Get candidate by user ID
 */
export async function getCandidateByUserId(userId: string): Promise<Candidate | null> {
  try {
    const query = await getQueryFunction();
    const result = await query(
      'SELECT * FROM candidates WHERE user_id = $1',
      [userId]
    );
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error getting candidate:', error);
    return null;
  }
}

/**
 * Get candidate with user info
 */
export async function getCandidateWithUserInfo(userId: string) {
  try {
    const query = await getQueryFunction();
    const result = await query(
      `SELECT 
        c.*,
        u.email,
        u.full_name,
        u.phone,
        u.created_at as user_created_at
      FROM candidates c
      JOIN users u ON c.user_id = u.id
      WHERE c.user_id = $1`,
      [userId]
    );
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error getting candidate with user info:', error);
    return null;
  }
}

/**
 * Update candidate application counts
 */
export async function updateCandidateApplicationCounts(userId: string) {
  try {
    const query = await getQueryFunction();
    
    // Count total and active applications
    const counts = await query(
      `SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN status IN ('submitted', 'under_review', 'interviewed') THEN 1 END) as active
      FROM job_applications
      WHERE applicant_id = $1`,
      [userId]
    );
    
    const total = parseInt(counts.rows[0]?.total || '0');
    const active = parseInt(counts.rows[0]?.active || '0');
    
    // Update candidate record
    await query(
      `UPDATE candidates 
       SET total_applications = $1, 
           active_applications = $2,
           updated_at = NOW()
       WHERE user_id = $3`,
      [total, active, userId]
    );
    
    console.log(`✅ Updated application counts for candidate ${userId}: ${total} total, ${active} active`);
  } catch (error) {
    console.error('❌ Error updating candidate application counts:', error);
    // Don't throw - this is not critical
  }
}

/**
 * Update candidate status
 */
export async function updateCandidateStatus(userId: string, status: 'active' | 'inactive' | 'hired' | 'rejected') {
  try {
    const query = await getQueryFunction();
    
    await query(
      `UPDATE candidates SET status = $1, updated_at = NOW() WHERE user_id = $2`,
      [status, userId]
    );
    
    console.log(`✅ Updated candidate status to '${status}' for user ${userId}`);
  } catch (error) {
    console.error('❌ Error updating candidate status:', error);
    throw error;
  }
}

/**
 * Get all candidates (for HR portal)
 */
export async function getAllCandidates(filters?: {
  status?: string;
  limit?: number;
  offset?: number;
}) {
  try {
    const query = await getQueryFunction();
    
    let whereClause = '';
    const params: any[] = [];
    let paramCount = 1;
    
    if (filters?.status) {
      whereClause = `WHERE c.status = $${paramCount++}`;
      params.push(filters.status);
    }
    
    const limit = filters?.limit || 50;
    const offset = filters?.offset || 0;
    
    params.push(limit, offset);
    
    const result = await query(
      `SELECT 
        c.*,
        u.email,
        u.full_name,
        u.phone,
        u.created_at as user_created_at
      FROM candidates c
      JOIN users u ON c.user_id = u.id
      ${whereClause}
      ORDER BY c.created_at DESC
      LIMIT $${paramCount++} OFFSET $${paramCount++}`,
      params
    );
    
    return result.rows;
  } catch (error) {
    console.error('❌ Error getting all candidates:', error);
    return [];
  }
}

/**
 * Delete candidate profile
 */
export async function deleteCandidate(userId: string) {
  try {
    const query = await getQueryFunction();
    
    await query('DELETE FROM candidates WHERE user_id = $1', [userId]);
    
    console.log(`✅ Deleted candidate profile for user ${userId}`);
  } catch (error) {
    console.error('❌ Error deleting candidate:', error);
    throw error;
  }
}
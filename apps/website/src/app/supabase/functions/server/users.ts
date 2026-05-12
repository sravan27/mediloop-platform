/**
 * User Management Module
 * Handles user profiles in PostgreSQL (replaces KV store)
 */

import { createClient } from "npm:@supabase/supabase-js@2";

// Helper function to create Supabase client
function getSupabaseClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );
}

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
 * User type definition
 */
export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  roles: string[];
  active_role: string;
  created_at: string;
  updated_at: string;
  last_login?: string;
  profile_completed: boolean;
  metadata?: Record<string, any>;
}

/**
 * Create a new user in both Supabase Auth and users table
 */
export async function createUser(
  email: string,
  password: string,
  fullName: string,
  roles: string[] = ['patient'],
  additionalData?: {
    phone?: string;
    metadata?: Record<string, any>;
  }
) {
  console.log(`👤 Creating user: ${email} with roles: ${roles.join(', ')}`);
  
  const supabase = getSupabaseClient();
  
  try {
    // 1. Check if user already exists in Supabase Auth
    const { data: existingUsers } = await supabase.auth.admin.listUsers();
    const existingAuthUser = existingUsers?.users?.find(u => u.email === email);
    
    let authUserId: string;
    
    if (existingAuthUser) {
      console.log(`ℹ️ User already exists in Supabase Auth: ${email}`);
      authUserId = existingAuthUser.id;
      
      // Update user_metadata with new roles
      const currentRoles = existingAuthUser.user_metadata?.roles || [];
      const mergedRoles = Array.from(new Set([...currentRoles, ...roles]));
      
      await supabase.auth.admin.updateUserById(authUserId, {
        user_metadata: {
          ...existingAuthUser.user_metadata,
          name: fullName,
          roles: mergedRoles,
          activeRole: roles[0] // Use first role as active
        }
      });
    } else {
      // Create new user in Supabase Auth
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password,
        user_metadata: {
          name: fullName,
          roles: roles,
          activeRole: roles[0]
        },
        email_confirm: true // Auto-confirm since no email server configured
      });
      
      if (error) {
        console.error('❌ Error creating user in Supabase Auth:', error);
        throw error;
      }
      
      authUserId = data.user.id;
      console.log(`✅ Created user in Supabase Auth: ${authUserId}`);
    }
    
    // 2. Check if user exists in users table
    const query = await getQueryFunction();
    const existingUser = await query(
      'SELECT * FROM users WHERE id = $1',
      [authUserId]
    );
    
    if (existingUser.rows.length > 0) {
      console.log(`ℹ️ User already exists in users table: ${authUserId}`);
      
      // Update roles if new ones were added
      const currentRoles = existingUser.rows[0].roles || [];
      const mergedRoles = Array.from(new Set([...currentRoles, ...roles]));
      
      await query(
        `UPDATE users 
         SET roles = $1, 
             full_name = $2,
             phone = COALESCE($3, phone),
             updated_at = NOW()
         WHERE id = $4
         RETURNING *`,
        [mergedRoles, fullName, additionalData?.phone, authUserId]
      );
      
      return { userId: authUserId, userExisted: true };
    }
    
    // 3. Create new user in users table
    await query(
      `INSERT INTO users (
        id, email, full_name, phone, roles, active_role, metadata, profile_completed
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        authUserId,
        email,
        fullName,
        additionalData?.phone || null,
        roles,
        roles[0], // First role is active by default
        JSON.stringify(additionalData?.metadata || {}),
        false
      ]
    );
    
    console.log(`✅ Created user in users table: ${authUserId}`);
    
    return { userId: authUserId, userExisted: false };
    
  } catch (error) {
    console.error('❌ Error in createUser:', error);
    throw error;
  }
}

/**
 * Get user by ID
 */
export async function getUserById(userId: string): Promise<User | null> {
  try {
    const query = await getQueryFunction();
    const result = await query(
      'SELECT * FROM users WHERE id = $1',
      [userId]
    );
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error getting user by ID:', error);
    throw error;
  }
}

/**
 * Get user by email
 */
export async function getUserByEmail(email: string): Promise<User | null> {
  try {
    const query = await getQueryFunction();
    const result = await query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error getting user by email:', error);
    throw error;
  }
}

/**
 * Update user profile
 */
export async function updateUser(
  userId: string,
  updates: {
    full_name?: string;
    phone?: string;
    active_role?: string;
    metadata?: Record<string, any>;
    profile_completed?: boolean;
  }
) {
  try {
    const query = await getQueryFunction();
    
    // Build dynamic update query
    const updateFields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;
    
    if (updates.full_name !== undefined) {
      updateFields.push(`full_name = $${paramCount++}`);
      values.push(updates.full_name);
    }
    
    if (updates.phone !== undefined) {
      updateFields.push(`phone = $${paramCount++}`);
      values.push(updates.phone);
    }
    
    if (updates.active_role !== undefined) {
      updateFields.push(`active_role = $${paramCount++}`);
      values.push(updates.active_role);
    }
    
    if (updates.metadata !== undefined) {
      updateFields.push(`metadata = $${paramCount++}`);
      values.push(JSON.stringify(updates.metadata));
    }
    
    if (updates.profile_completed !== undefined) {
      updateFields.push(`profile_completed = $${paramCount++}`);
      values.push(updates.profile_completed);
    }
    
    // Always update updated_at
    updateFields.push('updated_at = NOW()');
    
    values.push(userId);
    
    const result = await query(
      `UPDATE users SET ${updateFields.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      values
    );
    
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error updating user:', error);
    throw error;
  }
}

/**
 * Add role to user
 */
export async function addRoleToUser(userId: string, role: string) {
  try {
    const query = await getQueryFunction();
    
    // Get current roles
    const user = await getUserById(userId);
    if (!user) {
      throw new Error('User not found');
    }
    
    // Add role if not already present
    if (!user.roles.includes(role)) {
      const newRoles = [...user.roles, role];
      
      await query(
        `UPDATE users SET roles = $1, updated_at = NOW() WHERE id = $2`,
        [newRoles, userId]
      );
      
      // Also update Supabase Auth user_metadata
      const supabase = getSupabaseClient();
      const { data: authUser } = await supabase.auth.admin.getUserById(userId);
      
      if (authUser) {
        await supabase.auth.admin.updateUserById(userId, {
          user_metadata: {
            ...authUser.user.user_metadata,
            roles: newRoles
          }
        });
      }
      
      console.log(`✅ Added role '${role}' to user ${userId}`);
    }
  } catch (error) {
    console.error('❌ Error adding role to user:', error);
    throw error;
  }
}

/**
 * Remove role from user
 */
export async function removeRoleFromUser(userId: string, role: string) {
  try {
    const query = await getQueryFunction();
    
    // Get current roles
    const user = await getUserById(userId);
    if (!user) {
      throw new Error('User not found');
    }
    
    // Remove role
    const newRoles = user.roles.filter(r => r !== role);
    
    // Can't remove all roles
    if (newRoles.length === 0) {
      throw new Error('Cannot remove all roles from user');
    }
    
    // If active role is being removed, switch to first remaining role
    const newActiveRole = user.active_role === role ? newRoles[0] : user.active_role;
    
    await query(
      `UPDATE users SET roles = $1, active_role = $2, updated_at = NOW() WHERE id = $3`,
      [newRoles, newActiveRole, userId]
    );
    
    // Also update Supabase Auth user_metadata
    const supabase = getSupabaseClient();
    const { data: authUser } = await supabase.auth.admin.getUserById(userId);
    
    if (authUser) {
      await supabase.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...authUser.user.user_metadata,
          roles: newRoles,
          activeRole: newActiveRole
        }
      });
    }
    
    console.log(`✅ Removed role '${role}' from user ${userId}`);
  } catch (error) {
    console.error('❌ Error removing role from user:', error);
    throw error;
  }
}

/**
 * Switch active role
 */
export async function switchActiveRole(userId: string, newRole: string) {
  try {
    const query = await getQueryFunction();
    
    // Verify user has this role
    const user = await getUserById(userId);
    if (!user) {
      throw new Error('User not found');
    }
    
    if (!user.roles.includes(newRole)) {
      throw new Error(`User does not have role: ${newRole}`);
    }
    
    await query(
      `UPDATE users SET active_role = $1, updated_at = NOW() WHERE id = $2`,
      [newRole, userId]
    );
    
    // Also update Supabase Auth user_metadata
    const supabase = getSupabaseClient();
    await supabase.auth.admin.updateUserById(userId, {
      user_metadata: {
        activeRole: newRole
      }
    });
    
    console.log(`✅ Switched active role to '${newRole}' for user ${userId}`);
  } catch (error) {
    console.error('❌ Error switching active role:', error);
    throw error;
  }
}

/**
 * Update last login timestamp
 */
export async function updateLastLogin(userId: string) {
  try {
    const query = await getQueryFunction();
    await query(
      `UPDATE users SET last_login = NOW() WHERE id = $1`,
      [userId]
    );
  } catch (error) {
    console.error('❌ Error updating last login:', error);
    // Don't throw - this is not critical
  }
}

/**
 * Delete user (soft delete by removing from users table, but keep in Supabase Auth)
 */
export async function deleteUser(userId: string) {
  try {
    const query = await getQueryFunction();
    
    // Delete from users table (cascades to candidates, etc.)
    await query('DELETE FROM users WHERE id = $1', [userId]);
    
    console.log(`✅ Deleted user ${userId} from users table`);
    
    // Optionally delete from Supabase Auth
    // const supabase = getSupabaseClient();
    // await supabase.auth.admin.deleteUser(userId);
  } catch (error) {
    console.error('❌ Error deleting user:', error);
    throw error;
  }
}

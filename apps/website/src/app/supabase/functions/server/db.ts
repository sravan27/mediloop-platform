/**
 * PostgreSQL Database Connection Utility
 * Connects to Neon database for Mediloop application
 */

import pg from "npm:pg@8.11.3";

const { Pool } = pg;

// Database connection pool
let pool: any | null = null;

/**
 * Get or create database connection pool
 */
export function getPool(): any {
  if (!pool) {
    const connectionString = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    
    if (!connectionString) {
      throw new Error('DATABASE_URL or SUPABASE_DB_URL environment variable is required');
    }
    
    pool = new Pool({
      connectionString,
      max: 20, // Maximum number of clients in the pool
      idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
      connectionTimeoutMillis: 10000, // Timeout after 10 seconds
      ssl: {
        rejectUnauthorized: false, // Required for Neon and most cloud databases
      },
    });
    
    console.log('PostgreSQL connection pool created');
  }
  
  return pool;
}

/**
 * Execute a query with parameters
 */
export async function query(text: string, params?: any[]) {
  const pool = getPool();
  const start = Date.now();
  
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    
    console.log('Executed query', { 
      query: text.substring(0, 100), 
      duration: `${duration}ms`, 
      rows: result.rowCount 
    });
    
    return result;
  } catch (error) {
    console.error('Database query error:', {
      error: error.message,
      query: text.substring(0, 100),
      params,
    });
    throw error;
  }
}

/**
 * Get a single row from the database
 */
export async function getOne(text: string, params?: any[]) {
  const result = await query(text, params);
  return result.rows[0] || null;
}

/**
 * Get all rows from the database
 */
export async function getAll(text: string, params?: any[]) {
  const result = await query(text, params);
  return result.rows;
}

/**
 * Execute an insert and return the inserted row
 */
export async function insertOne(text: string, params?: any[]) {
  const result = await query(text, params);
  return result.rows[0] || null;
}

/**
 * Execute an update and return the updated row
 */
export async function updateOne(text: string, params?: any[]) {
  const result = await query(text, params);
  return result.rows[0] || null;
}

/**
 * Execute a delete and return success boolean
 */
export async function deleteOne(text: string, params?: any[]): Promise<boolean> {
  const result = await query(text, params);
  return (result.rowCount || 0) > 0;
}

/**
 * Begin a transaction
 */
export async function beginTransaction() {
  const client = await getPool().connect();
  await client.query('BEGIN');
  return client;
}

/**
 * Commit a transaction
 */
export async function commitTransaction(client: any) {
  await client.query('COMMIT');
  client.release();
}

/**
 * Rollback a transaction
 */
export async function rollbackTransaction(client: any) {
  await client.query('ROLLBACK');
  client.release();
}

/**
 * Close the database pool
 * Only use this when shutting down the server
 */
export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    console.log('PostgreSQL connection pool closed');
  }
}

/**
 * Test database connection
 */
export async function testConnection(): Promise<boolean> {
  try {
    const connectionString = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    console.log('🔍 Testing connection with URL format:', connectionString?.replace(/:([^@]+)@/, ':***HIDDEN***@'));
    
    const result = await query('SELECT NOW() as now, version() as version');
    console.log('✅ Database connection successful:', result.rows[0]);
    return true;
  } catch (error: any) {
    console.error('❌ Database connection failed:');
    console.error('Error message:', error.message);
    console.error('Error code:', error.code);
    console.error('Error detail:', error.detail);
    console.error('Full error:', error);
    return false;
  }
}
# Migration Guide: KV Store → PostgreSQL

This guide explains the server code migration from KV store to PostgreSQL database.

## Overview

We've successfully migrated all major features from the KV store to PostgreSQL tables:

### ✅ Completed Migrations:

1. **Jobs & Recruitment (5 tables)** - `/supabase/functions/server/jobs.ts`
   - jobs
   - job_interactions
   - job_applications
   - contact_recruiting_requests
   - application_status_history

2. **E-commerce / Pharmacy (5 tables)** - `/supabase/functions/server/products.ts`
   - products
   - product_reviews
   - review_helpfulness
   - shopping_lists
   - list_items

3. **Healthcare (4 tables)** - `/supabase/functions/server/healthcare.ts`
   - healthcare_providers
   - provider_reviews
   - appointments
   - prescriptions

4. **Content Management (3 tables)** - `/supabase/functions/server/content.ts`
   - articles
   - article_feedback
   - press_releases

## New Files Created

### 1. Database Utility (`/supabase/functions/server/db.ts`)
PostgreSQL connection pool and query helpers:
- `getPool()` - Get database connection pool
- `query()` - Execute SQL queries
- `getOne()` - Get single row
- `getAll()` - Get all rows
- `insertOne()` - Insert and return row
- `updateOne()` - Update and return row
- `deleteOne()` - Delete and return success
- `testConnection()` - Test database connectivity

### 2. Updated Modules

#### Jobs Module (`jobs.ts`)
**Changed:**
- ❌ `kv.getByPrefix('job:')` 
- ✅ `db.getAll('SELECT * FROM jobs WHERE...')`

**Benefits:**
- Better filtering with SQL WHERE clauses
- Faster queries with indexes
- Proper relationships with foreign keys
- Built-in pagination with LIMIT/OFFSET

#### Products Module (`products.ts`)
**New Features:**
- Full CRUD for products
- Product reviews with approval workflow
- Shopping lists with proper relationships
- Stock management
- Rating calculations

#### Healthcare Module (`healthcare.ts`)
**New Features:**
- Healthcare provider directory
- Provider reviews
- Appointment scheduling
- Prescription management
- Telehealth support

#### Content Module (`content.ts`)
**New Features:**
- Article management
- Press releases
- Helpful/not helpful feedback
- View tracking
- Category filtering

## What to Keep in KV Store

Some data types are better suited for KV store and should remain there:

### 1. **Session Data**
```typescript
// Good use of KV store
await kv.set(`session:${userId}`, sessionData);
```

### 2. **Temporary Cache**
```typescript
// API response caching
await kv.set(`cache:weather:${city}`, weatherData, { ttl: 3600 });
```

### 3. **Feature Flags**
```typescript
// Simple boolean flags
await kv.set('feature:new_ui', true);
```

### 4. **Job Application Drafts** (already using KV)
The `jobApplicationDrafts.ts` module uses KV store appropriately because:
- Drafts are temporary
- User-specific
- Frequently updated
- Don't need complex queries

### 5. **Rate Limiting**
```typescript
// Track API rate limits
await kv.set(`ratelimit:${ip}:${endpoint}`, count, { ttl: 60 });
```

## Migration Checklist

- [x] Create PostgreSQL tables in Neon
- [x] Run migration scripts (001 and 002)
- [x] Create database utility module (`db.ts`)
- [x] Migrate jobs module to PostgreSQL
- [x] Create products module for e-commerce
- [x] Create healthcare module for appointments/prescriptions
- [x] Create content module for articles/press
- [ ] Update frontend to use new API responses
- [ ] Test all API endpoints
- [ ] Remove old KV store data (optional)

## API Response Format Changes

### Old KV Store Format:
```json
{
  "success": true,
  "jobs": [...],
  "pagination": {
    "total": 100,
    "hasMore": true
  }
}
```

### New PostgreSQL Format (same!):
```json
{
  "success": true,
  "jobs": [...],
  "pagination": {
    "total": 100,
    "limit": 20,
    "offset": 0,
    "hasMore": true
  }
}
```

✅ **The response format is intentionally kept the same to avoid breaking the frontend!**

## Environment Variables Needed

Make sure you have set:

```bash
# Neon Database Connection
DATABASE_URL="postgresql://user:password@host/database?sslmode=require"

# OR use Supabase DB URL if you have it
SUPABASE_DB_URL="postgresql://..."

# Keep these for Auth
SUPABASE_URL="..."
SUPABASE_ANON_KEY="..."
SUPABASE_SERVICE_ROLE_KEY="..."
```

## Testing the Migration

### 1. Test Database Connection
```typescript
import { testConnection } from './db.ts';
await testConnection(); // Should log success message
```

### 2. Test Jobs Endpoint
```bash
curl https://your-project.supabase.co/functions/v1/make-server-0d065801/jobs \
  -H "Authorization: Bearer YOUR_ANON_KEY"
```

Should return 10 jobs from the database.

### 3. Test Individual Job
```bash
curl https://your-project.supabase.co/functions/v1/make-server-0d065801/jobs/job_001_fullstack_dev \
  -H "Authorization: Bearer YOUR_ANON_KEY"
```

### 4. Test Like Functionality
```bash
curl -X POST https://your-project.supabase.co/functions/v1/make-server-0d065801/jobs/job_001_fullstack_dev/like \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"userId": "test-user"}'
```

## Performance Improvements

### Before (KV Store):
- Get all jobs: Load all, filter in memory
- Search jobs: Full scan of all records
- Related jobs: Calculate scores for all jobs
- No indexes

### After (PostgreSQL):
- Get all jobs: SQL WHERE clause (indexed)
- Search jobs: ILIKE queries (indexed)
- Related jobs: SQL scoring query
- All queries use indexes

**Expected improvements:**
- 10-100x faster queries with indexes
- Better memory usage (no loading all data)
- Complex queries are now possible
- Built-in aggregations (COUNT, AVG, etc.)

## Common Patterns

### Pattern 1: Filtering
```typescript
// OLD: KV Store
const allJobs = await kv.getByPrefix('job:');
const filtered = allJobs.filter(j => j.value.department === 'Engineering');

// NEW: PostgreSQL
const jobs = await db.getAll(
  'SELECT * FROM jobs WHERE department = $1',
  ['Engineering']
);
```

### Pattern 2: Pagination
```typescript
// OLD: KV Store
const allJobs = await kv.getByPrefix('job:');
const page = allJobs.slice(offset, offset + limit);

// NEW: PostgreSQL
const jobs = await db.getAll(
  'SELECT * FROM jobs LIMIT $1 OFFSET $2',
  [limit, offset]
);
```

### Pattern 3: Counters
```typescript
// OLD: KV Store
const job = await kv.get(`job:${id}`);
job.likes++;
await kv.set(`job:${id}`, job);

// NEW: PostgreSQL
await db.query(
  'UPDATE jobs SET likes = likes + 1 WHERE id = $1',
  [id]
);
```

## Rollback Plan

If you need to rollback to KV store:

1. The old code is saved in git history
2. KV store data hasn't been deleted (unless you manually deleted it)
3. You can revert the module files and everything will work as before

## Next Steps

1. ✅ Run database migrations in Neon
2. ✅ Set DATABASE_URL environment variable
3. ⏳ Deploy the updated server code
4. ⏳ Test all endpoints
5. ⏳ Monitor logs for any errors
6. ⏳ Update frontend if needed (should work as-is)

## Support

If you encounter issues:

1. Check database connection: `SELECT NOW()`
2. Verify tables exist: `SELECT * FROM jobs LIMIT 1`
3. Check server logs for SQL errors
4. Verify environment variables are set
5. Test with curl/Postman before frontend

Happy migrating! 🚀

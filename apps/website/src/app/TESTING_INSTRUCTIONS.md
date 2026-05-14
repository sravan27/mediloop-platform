# 🧪 Testing Instructions - Jobs API Fix

## What Was Fixed

The "Failed to fetch jobs" error was caused by a **conflict between PostgreSQL and KV store**:

- **Before Fix**: HR Portal created jobs in KV store, but Careers page looked for them in PostgreSQL ❌
- **After Fix**: Both HR Portal and Careers page now use PostgreSQL ✅

## How to Test

### Option 1: Use the Diagnostic Test Page (Recommended)

1. **Open the diagnostic page**:
   - Save the file `/TEST_JOBS_DIAGNOSTIC.html` locally or serve it
   - Open it in your browser
   - It will automatically run all tests

2. **What the tests check**:
   - ✅ **Database Status**: Verifies DATABASE_URL is set and tables exist
   - ✅ **Public Jobs API**: Tests `/careers` page endpoint
   - ✅ **HR Jobs API**: Tests HR portal endpoint (expects auth error, which is normal)

3. **Expected Results**:
   - If database is configured: Tests should pass with job counts
   - If database is NOT configured: You'll see helpful error messages with setup instructions

### Option 2: Test Directly in the App

1. **Open your app** at `http://localhost:5173` (or your deployment URL)

2. **Navigate to Careers Page**:
   - Go to `/#/careers`
   - Open browser console (F12 or Cmd+Option+I)
   - Look for detailed logging:
     ```
     🔍 CareersPage: Starting to fetch jobs...
     📍 Calling fetchJobs API with filter: { status: "active" }
     📥 CareersPage: Received response: {...}
     ✅ CareersPage: Successfully loaded X jobs
     ```

3. **Check for errors**:
   - **No errors**: Jobs should display correctly! ✅
   - **"Database not configured"**: You need to set DATABASE_URL environment variable
   - **"Database tables not created"**: You need to run migrations

### Option 3: Test API Endpoints Directly

You can test the endpoints directly using curl or your browser:

#### Test Database Status:
```bash
curl https://nguyubyinkhkrqbhkbrd.supabase.co/functions/v1/make-server-0d065801/db-status \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5ndXl1Ynlpbmtoa3JxYmhrYnJkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQ1NDE5MDksImV4cCI6MjA1MDExNzkwOX0.mUPZXlZRBi2KrRsKa_sJnAYuGSqZnE0sKGQpnSqJqfk"
```

#### Test Jobs API:
```bash
curl https://nguyubyinkhkrqbhkbrd.supabase.co/functions/v1/make-server-0d065801/jobs?status=active \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5ndXl1Ynlpbmtoa3JxYmhrYnJkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQ1NDE5MDksImV4cCI6MjA1MDExNzkwOX0.mUPZXlZRBi2KrRsKa_sJnAYuGSqZnE0sKGQpnSqJqfk"
```

## Common Issues and Solutions

### ❌ Issue: "Database not configured"

**Solution**: Set the `DATABASE_URL` environment variable in Supabase:

1. Go to Supabase Dashboard → Edge Functions
2. Click on Environment Variables
3. Add `DATABASE_URL` (or `SUPABASE_DB_URL`)
4. Redeploy your Edge Function

### ❌ Issue: "Database tables not created"

**Solution**: Run the migration files:

1. Go to your Neon or Supabase SQL Editor
2. Run the migration file: `/database/migrations/001_create_all_tables.sql`
3. Run the seed file: `/database/migrations/002_seed_jobs.sql`

### ❌ Issue: "No active jobs found"

**Solutions**:
- **Option A**: Seed jobs using migration file `/database/migrations/002_seed_jobs.sql`
- **Option B**: Create jobs manually through HR Portal at `/#/hr/jobs`

### ❌ Issue: Still getting errors

**Debug Steps**:
1. Check browser console for detailed logs (we added extensive logging)
2. Check Supabase Edge Function logs
3. Verify DATABASE_URL is set correctly
4. Make sure Edge Function is deployed
5. Run the diagnostic test page for detailed analysis

## Backend Logging

I added extensive logging to help debug. Check these logs:

### Frontend (Browser Console):
```
🔍 CareersPage: Starting to fetch jobs...
📍 Calling fetchJobs API with filter: { status: "active" }
📥 CareersPage: Received response: {...}
✅ CareersPage: Successfully loaded X jobs
```

### Backend (Supabase Logs):
```
🔍 GET /jobs endpoint called
💾 DATABASE_URL check: ✅ Set
✅ Jobs fetched: X jobs
```

## Files Changed

1. **`/supabase/functions/server/hr.ts`**:
   - Imported `db` module
   - Updated GET `/jobs` to use PostgreSQL
   - Updated POST `/jobs` to create in PostgreSQL
   - Updated PUT `/jobs/:id` to update in PostgreSQL
   - Updated POST `/jobs/:id/publish` to update in PostgreSQL
   - Updated GET `/stats` to count jobs from PostgreSQL

2. **`/components/CareersPage.tsx`**:
   - Added detailed console logging
   - Added specific error messages based on error type
   - Better error handling and reporting

3. **`/TEST_JOBS_DIAGNOSTIC.html`**:
   - New comprehensive diagnostic test page
   - Tests all endpoints
   - Provides detailed results and instructions

## Next Steps

1. **Run the tests** using one of the methods above
2. **Check the results** - if everything is green, you're all set! ✅
3. **If you see errors**, follow the solutions in the "Common Issues" section
4. **Share the results** with me so I can help further if needed

## Quick Health Check

Visit this URL in your browser to check database status:
```
https://nguyubyinkhkrqbhkbrd.supabase.co/functions/v1/make-server-0d065801/db-status
```

This will tell you exactly what's configured and what's missing.

---

**Need Help?** Share the output from the diagnostic test page or browser console logs!

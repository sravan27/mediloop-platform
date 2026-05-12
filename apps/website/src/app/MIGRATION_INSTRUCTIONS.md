# 🚀 Migration Instructions: KV Store → PostgreSQL

## ⚠️ CRITICAL: You Must Run This SQL Manually

The Figma Make environment cannot auto-run migrations. You need to:

1. Open your Supabase Dashboard
2. Go to **SQL Editor**
3. Copy and paste the SQL below
4. Click **RUN**

---

## 📋 Step 1: Create the SQL Schema

Go to Supabase Dashboard → SQL Editor and run this:

```sql
-- ============================================
-- MEDILOOP USER & CANDIDATE TABLES
-- Run this in Supabase SQL Editor
-- ============================================

-- 1. USERS TABLE (replaces user profiles in KV store)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,  -- Links to Supabase Auth user.id
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  
  -- Role management
  roles TEXT[] DEFAULT ARRAY['patient']::TEXT[],  -- Array: ['patient', 'doctor', 'pharmacist', 'candidate']
  active_role TEXT DEFAULT 'patient',
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  last_login TIMESTAMPTZ,
  
  -- Profile completion
  profile_completed BOOLEAN DEFAULT false,
  
  -- Metadata
  metadata JSONB DEFAULT '{}'::JSONB,  -- Flexible field for role-specific data
  
  CONSTRAINT valid_active_role CHECK (active_role = ANY(roles))
);

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_roles ON users USING GIN(roles);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC);

-- ============================================

-- 2. CANDIDATES TABLE (for job applicants)
CREATE TABLE IF NOT EXISTS candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Candidate-specific info
  resume_url TEXT,
  linkedin_url TEXT,
  portfolio_url TEXT,
  "current_role" TEXT,  -- ✅ QUOTED because it's a reserved keyword in PostgreSQL
  years_of_experience INTEGER,
  
  -- Application tracking
  total_applications INTEGER DEFAULT 0,
  active_applications INTEGER DEFAULT 0,
  
  -- Status
  status TEXT DEFAULT 'active',  -- active, inactive, hired, rejected
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Ensure one candidate record per user
  CONSTRAINT unique_user_candidate UNIQUE(user_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_candidates_user_id ON candidates(user_id);
CREATE INDEX IF NOT EXISTS idx_candidates_status ON candidates(status);
CREATE INDEX IF NOT EXISTS idx_candidates_created_at ON candidates(created_at DESC);

-- ============================================

-- 3. AUTO-UPDATE TIMESTAMPS (trigger function)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to users table
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Apply to candidates table
DROP TRIGGER IF EXISTS update_candidates_updated_at ON candidates;
CREATE TRIGGER update_candidates_updated_at
  BEFORE UPDATE ON candidates
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================

-- 4. VIEWS FOR EASY QUERYING

-- View: All candidates with user info
CREATE OR REPLACE VIEW candidates_with_user_info AS
SELECT 
  c.*,
  u.email,
  u.full_name,
  u.phone,
  u.created_at as user_created_at
FROM candidates c
JOIN users u ON c.user_id = u.id;

-- ============================================

-- 5. ROW LEVEL SECURITY (RLS) - Optional but recommended

-- Enable RLS on users table
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Users can read their own data
CREATE POLICY users_select_own ON users
  FOR SELECT
  USING (auth.uid() = id);

-- Users can update their own data
CREATE POLICY users_update_own ON users
  FOR UPDATE
  USING (auth.uid() = id);

-- Enable RLS on candidates table
ALTER TABLE candidates ENABLE ROW LEVEL SECURITY;

-- Candidates can read their own data
CREATE POLICY candidates_select_own ON candidates
  FOR SELECT
  USING (auth.uid() = user_id);

-- Candidates can update their own data
CREATE POLICY candidates_update_own ON candidates
  FOR UPDATE
  USING (auth.uid() = user_id);

-- ============================================

-- DONE! ✅
-- Now the server code can use these tables instead of KV store
```

---

## 📋 Step 2: Verify Tables Were Created

After running the SQL, check in Supabase Dashboard:

1. Go to **Table Editor**
2. You should see:
   - ✅ `users` table
   - ✅ `candidates` table
   - ✅ `job_applications` (if it exists from before)
   - ✅ `jobs` (if it exists from before)
   - ✅ `interview_schedules` (if it exists from before)
   - ✅ `candidate_messages` (if it exists from before)
   - ✅ `application_timeline` (if it exists from before)

---

## 📋 Step 3: Migrate Existing Data (Optional)

If you have existing users in KV store, you can migrate them:

```sql
-- This is just a placeholder - actual migration would need custom code
-- to read from kv_store_0d065801 and insert into users table
-- 
-- You may want to do this manually or with a one-time script
```

---

## 🎯 New User Flow After Migration

### Scenario 1: User Applies for Job (No Account)
1. **Create user in Supabase Auth** → Get `userId`
2. **Insert into `users` table** → `roles = ['patient', 'candidate']`, `active_role = 'candidate'`
3. **Insert into `candidates` table** → Link to `user_id`
4. **Insert into `job_applications` table** → Track the application

### Scenario 2: User Creates Account (Signup Page)
1. **Create user in Supabase Auth** → Get `userId`
2. **Insert into `users` table** → `roles = ['patient']` (or whatever they selected), `active_role = 'patient'`
3. **No candidate record** until they apply for a job

### Scenario 3: Existing User Applies for Job
1. **Check if user exists** in `users` table
2. **Update `roles`** → Add 'candidate' if not present
3. **Insert into `candidates` table** (if not exists)
4. **Insert into `job_applications` table**

---

## 🔧 What I'm Updating in the Code

I will now update:
1. ✅ `/supabase/functions/server/recruitment.ts` - Use PostgreSQL instead of KV store
2. ✅ `/supabase/functions/server/index.tsx` - Update signup endpoint
3. ✅ Create `/supabase/functions/server/users.ts` - User management functions
4. ✅ Update all references to use new tables

---

## ⚠️ IMPORTANT REMINDERS

1. **Run the SQL in Supabase Dashboard** - The code won't work until you do!
2. **Row Level Security** - The SQL includes RLS policies. You can disable them if needed.
3. **KV Store Migration** - Existing user profiles in KV store won't auto-migrate. You may need to manually migrate or recreate accounts.
4. **Backward Compatibility** - Old code using KV store will break. Make sure to update all references.

---

## 📞 Next Steps

After running the SQL:
1. ✅ I'll update the server code
2. ✅ Test with the Auth Test Tool (`#/debug/auth-test`)
3. ✅ Test job application flow
4. ✅ Test signup flow
5. ✅ Verify data is in PostgreSQL tables

---

Ready to proceed? **Make sure you run the SQL in Supabase first!**
# Mediloop Database Architecture Explained - THE REAL TRUTH

## 🚨 IMPORTANT CORRECTION

**There is NO "candidates" table in PostgreSQL!** I was wrong before. Here's what ACTUALLY exists:

## 📊 Where is the data REALLY stored?

Your Mediloop application uses **THREE separate storage systems**:

### 1. **Supabase Auth** (User Authentication)
This is Supabase's built-in authentication system - NOT a table!

**What it stores:**
- ✅ User accounts (email, password, id)
- ✅ User metadata (name, roles, activeRole)
- ✅ Authentication tokens
- ✅ Email confirmation status

**Where to find it:**
- In Supabase Dashboard → Authentication → Users
- NOT in the SQL Editor or Table Editor
- You access it via `supabase.auth.admin` API, not SQL queries

---

### 2. **KV Store (Key-Value Store)** - PostgreSQL table `kv_store_0d065801`
This is where most candidate data is ACTUALLY stored!

**What it stores:**
- ✅ **User profiles**: `user:${userId}:profile` (roles, name, etc.)
- ✅ **Documents/CVs**: `document:user:${userId}:${docId}`
- ✅ Other key-value data

**Example profile stored in KV:**
```json
Key: "user:abc123:profile"
Value: {
  "id": "abc123",
  "email": "candidate@email.com",
  "name": "John Doe",
  "roles": ["candidate"],
  "activeRole": "candidate",
  "profiles": {
    "candidate": {
      "applicationCount": 1,
      "createdAt": "2024-01-01T00:00:00.000Z"
    }
  }
}
```

---

### 3. **PostgreSQL Tables** (Application Data ONLY)
These are REAL PostgreSQL tables you should see in Table Editor:

**Tables that SHOULD exist:**
- ✅ `job_applications` - Job application submissions
- ✅ `jobs` - Job postings
- ✅ `interview_schedules` - Interview appointments
- ✅ `application_timeline` - Application progress tracking
- ✅ `candidate_messages` - Messages between candidates and HR
- ✅ `kv_store_0d065801` - The key-value store table

**Tables that DON'T exist (because candidates are in KV Store):**
- ❌ `candidates` - Does NOT exist!
- ❌ `users` - Does NOT exist (users are in Supabase Auth)

---

## 🔍 How to Verify What Tables Exist

### Go to Supabase Dashboard:
1. Open your Supabase project
2. Click **Table Editor** (left sidebar)
3. You should see these tables:
   - `kv_store_0d065801`
   - `job_applications`
   - `jobs`
   - `interview_schedules`
   - `application_timeline`
   - `candidate_messages`

### If you DON'T see these tables:
**Then they haven't been created yet!** The migration hasn't actually happened.

---

## 🤔 The Real Storage Layout:

### When a Candidate Applies for a Job:

**Step 1: Create Auth User**
```typescript
// Stored in Supabase Auth (not a table)
await supabase.auth.admin.createUser({
  email: 'candidate@email.com',
  password: 'password',
  user_metadata: {
    name: 'John Doe',
    roles: ['candidate'],
    activeRole: 'candidate'
  },
  email_confirm: true
})
```
→ Creates user in **Supabase Auth** system

**Step 2: Store Profile in KV Store**
```typescript
// Stored in kv_store_0d065801 table
await kv.set(`user:${userId}:profile`, {
  id: userId,
  email: 'candidate@email.com',
  name: 'John Doe',
  roles: ['candidate'],
  activeRole: 'candidate',
  profiles: {
    candidate: {
      applicationCount: 1,
      createdAt: new Date().toISOString()
    }
  }
})
```
→ Stored in **KV Store** with key `user:${userId}:profile`

**Step 3: Store Application in PostgreSQL**
```typescript
// Stored in job_applications table
await query(
  `INSERT INTO job_applications (
    id, job_id, applicant_id, full_name, email, phone, 
    status, submitted_at
  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
  [applicationId, jobId, userId, name, email, phone, 'submitted', new Date()]
)
```
→ Stored in **PostgreSQL `job_applications` table**

**Step 4: Store Resume in KV Store**
```typescript
// Stored in kv_store_0d065801 table
await kv.set(`document:user:${userId}:${docId}`, {
  id: docId,
  userId: userId,
  name: 'Resume.pdf',
  url: 'https://...',
  uploadedDate: new Date().toISOString()
})
```
→ Stored in **KV Store** with key `document:user:${userId}:${docId}`

---

## 📋 REAL Summary Table:

| What | Where Stored | How to Access |
|------|-------------|---------------|
| **User email/password** | Supabase Auth | Dashboard → Authentication → Users |
| **User metadata (basic)** | Supabase Auth | `user.user_metadata` in Auth |
| **User profile (detailed)** | KV Store | Key: `user:${userId}:profile` |
| **Candidate roles** | Both Auth & KV Store | `user_metadata.roles` + KV profile |
| **Job applications** | PostgreSQL `job_applications` | `SELECT * FROM job_applications` |
| **Jobs** | PostgreSQL `jobs` | `SELECT * FROM jobs` |
| **Interviews** | PostgreSQL `interview_schedules` | `SELECT * FROM interview_schedules` |
| **Application timeline** | PostgreSQL `application_timeline` | `SELECT * FROM application_timeline` |
| **Messages** | PostgreSQL `candidate_messages` | `SELECT * FROM candidate_messages` |
| **Documents/CVs** | KV Store | Key: `document:user:${userId}:${docId}` |

---

## ⚠️ Why This is Confusing:

1. **"Candidates" are NOT in a table** - They're split between:
   - Supabase Auth (authentication)
   - KV Store (profile data)
   - PostgreSQL (application data)

2. **No single "candidates" table exists** - Candidate info is distributed across multiple systems

3. **The "migration from KV store to PostgreSQL"** only moved:
   - Job applications → `job_applications` table
   - Interviews → `interview_schedules` table
   - Messages → `candidate_messages` table
   - Jobs → `jobs` table
   
   **But it did NOT move:**
   - User profiles (still in KV Store)
   - Documents (still in KV Store)

---

## 🔧 How to Check Your Database:

### Option 1: Check KV Store
In Supabase Dashboard:
1. Table Editor → `kv_store_0d065801`
2. Look for rows where `key` starts with:
   - `user:` (user profiles)
   - `document:user:` (documents)

### Option 2: Check PostgreSQL Tables
In Supabase Dashboard:
1. Table Editor → Look for these tables:
   - `job_applications`
   - `jobs`
   - `interview_schedules`
   - `candidate_messages`

### Option 3: Run SQL Query
In Supabase Dashboard → SQL Editor:
```sql
-- See all tables
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public';

-- See what's in KV store
SELECT key, value 
FROM kv_store_0d065801 
WHERE key LIKE 'user:%' 
LIMIT 10;

-- See job applications
SELECT * FROM job_applications LIMIT 10;
```

---

## 💡 Next Steps:

1. **Verify PostgreSQL tables exist**:
   - Go to Supabase → Table Editor
   - Check if `job_applications`, `jobs`, etc. exist

2. **Check KV Store for user data**:
   - Go to Table Editor → `kv_store_0d065801`
   - Look for keys like `user:abc123:profile`

3. **If tables don't exist**:
   - The schema needs to be created manually in Supabase
   - OR you're still using KV store for everything

---

## 🚀 TL;DR - The REAL Answer:

**Q: Where are candidates stored?**
**A:** 
- Authentication: **Supabase Auth**
- Profile data: **KV Store** (key: `user:${userId}:profile`)
- Applications: **PostgreSQL** (`job_applications` table)
- Documents: **KV Store** (key: `document:user:${userId}:${docId}`)

**Q: Is there a candidates table?**
**A:** **NO!** There is no `candidates` table. Candidate data is split across Supabase Auth, KV Store, and the `job_applications` table.

**Q: What tables exist in PostgreSQL?**
**A:** Check your Supabase Table Editor. You should see:
- `kv_store_0d065801`
- `job_applications`
- `jobs`
- `interview_schedules`
- `application_messages`
- `application_timeline`

If you DON'T see these (except kv_store), they haven't been created yet!
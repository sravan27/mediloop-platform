# Testing HR Backend Endpoints

## The Problem
All HR endpoints require authentication with an HR role. The public anon key won't work because the middleware checks for HR permissions.

## 3 Options to Test

### Option 1: Frontend Test Page (EASIEST - DONE! ✅)
Visit: `http://localhost:3000/#/hr/jobs-public`

This page will attempt to fetch jobs and show you a nice error message explaining that HR auth is required.

---

### Option 2: Create an HR User and Get Access Token

#### Step 1: Create an HR user via console
Open your browser console (F12) on the Mediloop app and run:

```javascript
await window.createHRUser({
  email: 'hr@mediloop.com',
  password: 'Test1234!',
  fullName: 'HR Manager'
})
```

#### Step 2: Sign in to get access token

```javascript
// Create Supabase client
const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
const supabase = createClient(
  'https://reaeyxplttbuejktjrdh.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlYWV5eHBsdHRidWVqa3RqcmRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDg0NjEwMzEsImV4cCI6MjA2NDAzNzAzMX0.7fYR9pUSjfSvLZx9WaFrz31Pr33Lsp10zYckoWbhTTo'
);

// Sign in
const { data, error } = await supabase.auth.signInWithPassword({
  email: 'hr@mediloop.com',
  password: 'Test1234!'
});

if (data.session) {
  console.log('Access Token:', data.session.access_token);
  // Copy this token for curl commands
}
```

#### Step 3: Use access token in curl

```bash
curl https://reaeyxplttbuejktjrdh.supabase.co/functions/v1/make-server-0d065801/hr/jobs \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN_HERE"
```

---

### Option 3: Modify Backend to Allow Public Access (for testing)

You can temporarily remove auth from specific routes. Edit `/supabase/functions/server/hr.ts`:

```typescript
// Comment out line 38:
// app.use('*', checkHRPermissions);

// And add it only to specific routes:
app.get('/jobs', checkHRPermissions, async (c) => {
  // ... existing code
});
```

**⚠️ Warning:** Don't forget to restore auth after testing!

---

## Quick Test Commands

### Test with Browser (Option 1)
```
http://localhost:3000/#/hr/jobs-public
```

### Test with curl (needs token from Option 2)
```bash
# Get all jobs
curl https://reaeyxplttbuejktjrdh.supabase.co/functions/v1/make-server-0d065801/hr/jobs \
  -H "Authorization: Bearer YOUR_TOKEN"

# Get stats
curl https://reaeyxplttbuejktjrdh.supabase.co/functions/v1/make-server-0d065801/hr/stats \
  -H "Authorization: Bearer YOUR_TOKEN"

# Create a job (POST)
curl -X POST https://reaeyxplttbuejktjrdh.supabase.co/functions/v1/make-server-0d065801/hr/jobs \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Senior Developer",
    "department": "Engineering",
    "location": "Luxembourg",
    "type": "Full-time",
    "salary": "€60,000 - €80,000"
  }'
```

---

## Current Status

✅ **Option 1 is ready!** Go to `http://localhost:3000/#/hr/jobs-public` to see the test page.

The page will show:
- Loading state while fetching
- Error message with explanation (since auth is required)
- Debug information showing the endpoint and auth being used
- A nice UI consistent with your Mediloop design

For **Options 2 & 3**, follow the instructions above if you need direct API access.

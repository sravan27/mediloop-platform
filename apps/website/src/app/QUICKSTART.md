# 🚀 Mediloop Quickstart Guide

## Complete Setup in 5 Minutes

This guide will get you up and running with both the multi-portal login system and local Supabase development.

---

## 📦 What You're Getting

✅ **Three Separate Login Systems:**
- Healthcare Login (`/#/login`) - For patients, doctors, pharmacists
- Recruitment Login (`/#/recruitment/login`) - For job applicants
- HR Login (`/#/hr/login`) - For HR staff

✅ **Local Supabase Development:**
- Work offline with local database
- Test emails without sending
- Free unlimited usage
- Instant API responses

---

## 🏁 Setup (First Time Only)

### Step 1: Make Sure Docker is Running

- **Mac/Windows:** Start Docker Desktop
- **Linux:** `sudo systemctl start docker`

Wait for Docker to fully start (check the whale icon in your taskbar).

### Step 2: Install & Start Supabase

**Option A: Automated (Recommended)**
```bash
npm run supabase:setup
```

**Option B: Manual**
```bash
npm install -g supabase
supabase start
```

### Step 3: Start Your App

```bash
npm install  # If you haven't already
npm run dev
```

### Step 4: Verify Setup

Open browser console (F12) and look for:
```
🔧 Supabase Environment: 🏠 LOCAL
   URL: http://localhost:54321
```

✅ **Done! You're ready to develop!**

---

## 🎮 Daily Usage

### Morning Routine (Starting Work)

```bash
# 1. Start Supabase (if not running)
npm run supabase:start

# 2. Start your app
npm run dev
```

### Evening Routine (Ending Work)

```bash
# Stop Supabase (keeps data)
npm run supabase:stop
```

---

## 🧪 Testing the Login Systems

### Test 1: Healthcare User Signup

```bash
# 1. Open app
http://localhost:5173/#/signup

# 2. Create account
# - Choose role: Patient/Doctor/Pharmacist
# - Fill in details
# - Submit

# 3. Check email (Inbucket)
http://localhost:54324

# 4. Login
http://localhost:5173/#/login
```

### Test 2: Job Application & Candidate Login

```bash
# 1. Browse jobs
http://localhost:5173/#/careers

# 2. Apply to a job
# - Click "Apply Now"
# - Fill 7-step application
# - Create account at final step

# 3. Check email (Inbucket)
http://localhost:54324

# 4. Login to candidate portal
http://localhost:5173/#/recruitment/login
```

### Test 3: HR User Login

```bash
# 1. Create HR user (in browser console)
await window.createHRUser('hr@mediloop.com', 'Password123!', 'Test HR User')

# 2. Login to HR portal
http://localhost:5173/#/hr/login
```

---

## 🔗 Important URLs

### Your App
- **Main Site:** http://localhost:5173
- **Healthcare Login:** http://localhost:5173/#/login
- **Recruitment Login:** http://localhost:5173/#/recruitment/login
- **HR Login:** http://localhost:5173/#/hr/login

### Supabase Services
- **Studio (Database UI):** http://localhost:54323
- **Inbucket (Email Testing):** http://localhost:54324
- **API:** http://localhost:54321

---

## 🛠️ Useful Commands

```bash
# Supabase
npm run supabase:start    # Start all services
npm run supabase:stop     # Stop all services
npm run supabase:status   # Check status
npm run supabase:studio   # Open Studio UI
npm run supabase:reset    # Reset database (⚠️ deletes data)

# Development
npm run dev               # Start dev server
npm run build            # Build for production
npm run preview          # Preview production build

# Console Utilities (in browser console)
window.useLocalSupabase()       # Force local Supabase
window.useProductionSupabase()  # Force production Supabase
window.createHRUser(...)        # Create HR user
```

---

## 🎯 Common Tasks

### Switch Between Local and Production

**Automatic (Default):**
- On `localhost` → Uses local Supabase
- On deployed domain → Uses production Supabase

**Manual:**
```javascript
// In browser console
window.useLocalSupabase()
// Refresh page
```

### View Database Tables

1. Open Studio: http://localhost:54323
2. Click "Table Editor"
3. Browse your tables

### Test Email Verification

1. Sign up a new user
2. Open Inbucket: http://localhost:54324
3. Click the email
4. Click verification link
5. User is now verified!

### Create Test Users

```javascript
// In browser console

// Healthcare user (via signup page)
// Just use /#/signup

// Candidate (via job application)
// Apply to a job at /#/careers

// HR user (via console)
await window.createHRUser('hr@test.com', 'Password123!', 'HR Person')
```

---

## 📚 Documentation

### New Features (What's Changed)
- **[LOGIN_SYSTEM_GUIDE.md](./LOGIN_SYSTEM_GUIDE.md)** - Complete guide to 3-portal login system
- **[SUPABASE_LOCAL_SETUP.md](./SUPABASE_LOCAL_SETUP.md)** - Comprehensive Supabase setup guide
- **[PORTAL_ACCESS_GUIDE.md](./PORTAL_ACCESS_GUIDE.md)** - How to access each portal

### Existing Documentation
- **[MULTI_ROLE_ARCHITECTURE.md](./MULTI_ROLE_ARCHITECTURE.md)** - Role system architecture
- **[MONOREPO_QUICKSTART.md](./MONOREPO_QUICKSTART.md)** - Monorepo structure
- **[QUICK_START.md](./QUICK_START.md)** - Original quickstart (now updated)

---

## 🐛 Troubleshooting

### "Cannot connect to Supabase"

**Check 1:** Is Supabase running?
```bash
npm run supabase:status
```

**Check 2:** Is Docker running?
```bash
docker ps
```

**Fix:** Start Supabase
```bash
npm run supabase:start
```

### "Port already in use"

**Fix 1:** Stop conflicting service
```bash
# Find what's using port 54321
lsof -i :54321

# Kill it
kill -9 <PID>
```

**Fix 2:** Change port in `/supabase/config.toml`

### App Still Using Production

**Fix:** Force local environment
```javascript
// In browser console
window.useLocalSupabase()
// Refresh page
```

### Can't Login to Recruitment Portal

**Check:** Did you create account via job application?
- Recruitment accounts are created when applying for jobs
- Can't signup directly at recruitment login
- Apply to a job at `/#/careers` first

### Can't Login to HR Portal

**Check:** Did you create HR account via console?
```javascript
await window.createHRUser('hr@test.com', 'Password123!', 'HR User')
```

---

## ✅ Verification Checklist

Before starting development, verify:

- [ ] Docker Desktop is running
- [ ] `npm run supabase:status` shows all services
- [ ] Studio opens at http://localhost:54323
- [ ] Inbucket opens at http://localhost:54324
- [ ] App runs with `npm run dev`
- [ ] Console shows "🏠 LOCAL" environment
- [ ] Can signup healthcare user
- [ ] Can apply for job and create candidate account
- [ ] Can create and login as HR user
- [ ] Emails appear in Inbucket

---

## 🎉 You're All Set!

Your Mediloop development environment is ready! Here's what you can do:

✅ **Develop offline** - Local Supabase works without internet
✅ **Test emails** - All captured in Inbucket
✅ **Multiple portals** - Healthcare, Recruitment, HR
✅ **Fast iteration** - Instant local database
✅ **Safe testing** - Won't affect production

**Start building amazing features!** 🚀

---

## 📞 Need Help?

- Check the documentation files listed above
- Look at the troubleshooting section
- Search existing GitHub issues
- Ask the team on Slack/Discord

**Happy coding!** 💙

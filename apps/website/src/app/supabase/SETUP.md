# 🚀 Local Supabase Setup Guide

This guide will help you set up and run Supabase locally using Docker.

---

## 📋 Prerequisites

1. **Docker Desktop** installed and running
   - Download from: https://www.docker.com/products/docker-desktop
   - Make sure Docker is running before proceeding

2. **Node.js** (v18 or higher)
   - You should already have this installed

3. **Supabase CLI**
   ```bash
   npm install -g supabase
   ```

---

## 🏁 Quick Start (First Time Setup)

### Step 1: Start Local Supabase

```bash
# In your project root directory
supabase start
```

**Expected output:**
```
Started supabase local development setup.

         API URL: http://localhost:54321
     GraphQL URL: http://localhost:54321/graphql/v1
          DB URL: postgresql://postgres:postgres@localhost:54322/postgres
      Studio URL: http://localhost:54323
    Inbucket URL: http://localhost:54324
      JWT secret: super-secret-jwt-token-with-at-least-32-characters-long
        anon key: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
service_role key: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Step 2: Update Local Configuration (Optional)

If the local anon key shown above is different from the default, update `/utils/supabase/environment.tsx`:

```typescript
const LOCAL_CONFIG = {
  projectId: "local-project",
  publicAnonKey: "YOUR_LOCAL_ANON_KEY_FROM_SUPABASE_START", // Replace this
  url: "http://localhost:54321"
};
```

### Step 3: Start Your App

```bash
npm run dev
```

Your app will **automatically use local Supabase** when running on localhost! 🎉

---

## 🔄 Daily Usage

### Start Supabase (Every Time)

```bash
# Start all Supabase services
supabase start
```

### Start Your App

```bash
# In a separate terminal
npm run dev
```

### Stop Supabase (When Done)

```bash
# Stop all services but keep data
supabase stop

# OR stop and reset all data
supabase stop --no-backup
```

---

## 🎛️ Switching Between Local and Production

### Automatic Detection ✨

The app **automatically detects** which environment to use:

- `localhost` or `127.0.0.1` → **Local Supabase**
- Any other domain → **Production Supabase**

### Manual Override

You can force a specific environment using the browser console:

```javascript
// Use local Supabase
window.useLocalSupabase()

// Use production Supabase
window.useProductionSupabase()

// Then refresh the page
```

### Check Current Environment

Open browser console and look for:
```
🔧 Supabase Environment: 🏠 LOCAL
   URL: http://localhost:54321
```

or

```
🔧 Supabase Environment: ☁️ PRODUCTION
   URL: https://reaeyxplttbuejktjrdh.supabase.co
```

---

## 🛠️ Useful Commands

### Check Supabase Status

```bash
supabase status
```

Shows all service URLs and keys.

### View Logs

```bash
# All logs
supabase logs

# Just API logs
supabase logs api

# Just database logs
supabase logs db
```

### Reset Database

```bash
# ⚠️ WARNING: This deletes all local data!
supabase db reset
```

### Create Migration

```bash
# Create a new migration file
supabase migration new create_something

# Edit the migration in /supabase/migrations/
# Then apply it:
supabase db push
```

### Access Services

- **Studio (Database UI):** http://localhost:54323
- **API:** http://localhost:54321
- **Inbucket (Email Testing):** http://localhost:54324
- **Database:** `postgresql://postgres:postgres@localhost:54322/postgres`

---

## 📧 Testing Emails Locally

All emails are captured by **Inbucket** (local email testing):

1. Open http://localhost:54324
2. Click on any email to view it
3. See verification links, password resets, etc.

**Example:** When a candidate signs up, check Inbucket to see the verification email!

---

## 🗄️ Database Management

### View Data in Studio

```bash
# Open Studio in browser
open http://localhost:54323
```

Navigate to:
- **Table Editor** → View/edit table data
- **SQL Editor** → Run custom queries
- **Authentication** → Manage users
- **Storage** → View uploaded files

### Direct Database Access

```bash
# Connect with psql
psql postgresql://postgres:postgres@localhost:54322/postgres

# Or use any database tool with:
# Host: localhost
# Port: 54322
# Database: postgres
# Username: postgres
# Password: postgres
```

---

## 🐛 Troubleshooting

### "Supabase not found" error

**Solution:** Make sure Supabase is started
```bash
supabase start
```

### Port already in use

**Solution:** Stop any conflicting services or change ports in `config.toml`
```bash
# Check what's using the port
lsof -i :54321

# Or use different ports in /supabase/config.toml
```

### Docker not running

**Solution:** Start Docker Desktop and wait for it to fully start

### Can't connect to local Supabase

**Solution 1:** Check if services are running
```bash
supabase status
```

**Solution 2:** Restart Supabase
```bash
supabase stop
supabase start
```

### App still using production

**Solution:** Force local environment
```javascript
// In browser console
window.useLocalSupabase()
// Refresh page
```

---

## 🔐 Service Role Key (For Backend)

For server-side operations, you need the **service_role key**.

Get it from:
```bash
supabase status
```

Then update your server code if needed (usually stored in environment variables).

---

## 📦 Data Sync (Optional)

### Pull Production Schema to Local

```bash
# Link to your production project
supabase link --project-ref reaeyxplttbuejktjrdh

# Pull schema
supabase db pull
```

### Push Local Schema to Production

```bash
# Create migration from local changes
supabase db diff -f migration_name

# Push to production
supabase db push
```

⚠️ **Be careful** pushing to production!

---

## ✅ Verification Checklist

- [ ] Docker Desktop is installed and running
- [ ] Supabase CLI is installed (`supabase --version`)
- [ ] `supabase start` runs without errors
- [ ] Studio opens at http://localhost:54323
- [ ] Your app runs with `npm run dev`
- [ ] Console shows "🔧 Supabase Environment: 🏠 LOCAL"
- [ ] You can sign up and receive emails in Inbucket

---

## 🎉 You're All Set!

Your Mediloop app now seamlessly works with both local and production Supabase!

**Development:** Local Supabase (fast, offline, free)
**Production:** Cloud Supabase (deployed, scalable)

No code changes needed - it just works! ✨

---

## 📚 Additional Resources

- [Supabase Local Development](https://supabase.com/docs/guides/cli/local-development)
- [Supabase CLI Reference](https://supabase.com/docs/reference/cli/introduction)
- [Docker Documentation](https://docs.docker.com/)

**Need help?** Check the Supabase Discord or GitHub issues.
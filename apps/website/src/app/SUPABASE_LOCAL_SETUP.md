# 🐳 Supabase Local Development Setup

## Quick Start (TL;DR)

```bash
# 1. Make sure Docker Desktop is running

# 2. Run setup script
# On Mac/Linux:
chmod +x supabase/setup.sh
./supabase/setup.sh

# On Windows:
supabase\setup.bat

# 3. Start your app
npm run dev

# ✅ Done! Your app now uses local Supabase automatically
```

---

## 📋 What This Setup Does

Your Mediloop app now has **seamless dual-environment support**:

| Environment | When | Uses |
|------------|------|------|
| **Development** | Running on `localhost` | 🏠 Local Supabase (Docker) |
| **Production** | Deployed or explicit override | ☁️ Cloud Supabase |

**No manual switching required!** The app detects the environment automatically.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Your Mediloop App                        │
│                    (React + TypeScript)                      │
└────────────────────┬────────────────────────────────────────┘
                     │
                     │ Auto-detects environment
                     │
        ┌────────────┴────────────┐
        │                         │
   ┌────▼────┐              ┌────▼────┐
   │ 🏠 LOCAL │              │☁️ PROD  │
   │ Docker  │              │  Cloud  │
   └─────────┘              └─────────┘
   localhost                 Internet
```

**Smart Detection:**
- `http://localhost:*` → Local Supabase
- `https://yourdomain.com` → Production Supabase
- Manual override available via console

---

## 📦 What Gets Installed

When you run the setup script, you get:

### Docker Containers (Managed by Supabase CLI)
- **PostgreSQL** - Your local database
- **PostgREST** - Auto-generated REST API
- **GoTrue** - Authentication service
- **Realtime** - WebSocket server
- **Storage** - File storage service
- **Studio** - Database management UI
- **Inbucket** - Email testing (catches all emails)

### Configuration Files
```
/supabase/
├── config.toml          # Supabase configuration
├── .gitignore          # Ignore temp files
├── setup.sh            # Mac/Linux setup script
├── setup.bat           # Windows setup script
└── SETUP.md            # Detailed guide

/utils/supabase/
├── config.tsx          # Smart environment switcher
└── info.tsx           # Re-exports config values
```

---

## 🚀 Getting Started

### Prerequisites

1. **Docker Desktop** (Required)
   - Mac: https://docs.docker.com/desktop/install/mac-install/
   - Windows: https://docs.docker.com/desktop/install/windows-install/
   - Linux: https://docs.docker.com/desktop/install/linux-install/
   
   ⚠️ **Important:** Start Docker Desktop before proceeding!

2. **Node.js v18+** (You already have this)

### Installation

#### Option 1: Automated Setup (Recommended) ⭐

**Mac/Linux:**
```bash
chmod +x supabase/setup.sh
./supabase/setup.sh
```

**Windows:**
```bash
supabase\setup.bat
```

The script will:
- ✅ Check if Docker is running
- ✅ Install Supabase CLI (if needed)
- ✅ Initialize Supabase project
- ✅ Start all services
- ✅ Display access URLs

#### Option 2: Manual Setup

```bash
# 1. Install Supabase CLI
npm install -g supabase

# 2. Initialize Supabase
cd /path/to/mediloop
supabase init

# 3. Start Supabase
supabase start
```

---

## 🎮 Usage

### Daily Workflow

```bash
# Morning: Start Supabase
supabase start

# Start your app (in another terminal)
npm run dev

# Evening: Stop Supabase
supabase stop
```

### First Time Running

1. **Start Supabase:**
   ```bash
   supabase start
   ```
   
   You'll see output like:
   ```
   Started supabase local development setup.
   
            API URL: http://localhost:54321
        Studio URL: http://localhost:54323
      Inbucket URL: http://localhost:54324
           anon key: eyJhbGc...
   service_role key: eyJhbGc...
   ```

2. **Start Your App:**
   ```bash
   npm run dev
   ```
   
   Check the browser console - you should see:
   ```
   🔧 Supabase Environment: 🏠 LOCAL
      URL: http://localhost:54321
   ```

3. **Open Services:**
   - **App:** http://localhost:5173
   - **Studio:** http://localhost:54323
   - **Inbucket:** http://localhost:54324

---

## 🎛️ Environment Switching

### Automatic (Default)

The app automatically detects your environment:

```typescript
// When running on localhost → Local Supabase
window.location.hostname === 'localhost' // → 🏠 LOCAL

// When deployed → Production Supabase  
window.location.hostname === 'mediloop.com' // → ☁️ PRODUCTION
```

### Manual Override

Use browser console commands:

```javascript
// Force local Supabase (useful for testing)
window.useLocalSupabase()
// Refresh page

// Force production Supabase
window.useProductionSupabase()
// Refresh page

// Check current environment
// Look for console message: 🔧 Supabase Environment: ...
```

---

## 🔍 Verification

### Check Supabase Status

```bash
supabase status
```

Expected output:
```
         API URL: http://localhost:54321
          DB URL: postgresql://postgres:postgres@localhost:54322/postgres
      Studio URL: http://localhost:54323
    Inbucket URL: http://localhost:54324
        anon key: eyJhbGc...
service_role key: eyJhbGc...
```

### Check App Environment

1. Open your app in browser
2. Open DevTools console (F12)
3. Look for: `🔧 Supabase Environment: 🏠 LOCAL`

### Test Database Connection

1. Open Studio: http://localhost:54323
2. Go to **Table Editor**
3. You should see the `kv_store_0d065801` table

---

## 📧 Email Testing with Inbucket

All emails sent by your app are captured locally!

### Access Inbucket

1. Open http://localhost:54324
2. Click on any email in the list
3. View the email content

### Test Email Flow

1. **Sign up a new user** in your app
2. Check Inbucket - you'll see the verification email
3. Click the verification link directly from Inbucket
4. No need to actually send emails during development! 🎉

---

## 🗄️ Database Management

### Using Studio (GUI)

1. Open http://localhost:54323
2. Navigate sections:
   - **Table Editor**: View/edit data
   - **SQL Editor**: Run queries
   - **Authentication**: Manage users
   - **Storage**: View files

### Using CLI

```bash
# Run SQL commands
supabase db execute "SELECT * FROM kv_store_0d065801"

# Reset database (⚠️ deletes all data)
supabase db reset

# Create migration
supabase migration new add_new_table

# Apply migrations
supabase db push
```

### Direct Database Access

Connect any SQL client:
```
Host: localhost
Port: 54322
Database: postgres
Username: postgres
Password: postgres
```

---

## 🧪 Testing Different Scenarios

### Test User Signup (Healthcare)

1. Go to http://localhost:5173/#/signup
2. Fill out signup form
3. Check Inbucket for verification email
4. Click verification link
5. Login at http://localhost:5173/#/login

### Test Job Application (Candidate)

1. Go to http://localhost:5173/#/careers
2. Click "Apply Now" on any job
3. Fill application form
4. Create account at final step
5. Check Inbucket for verification email
6. Login at http://localhost:5173/#/recruitment/login

### Test HR User Creation

```javascript
// In browser console
await window.createHRUser('hr@mediloop.com', 'Password123!', 'Test HR User')
// Login at http://localhost:5173/#/hr/login
```

---

## 🔧 Advanced Configuration

### Custom Ports

Edit `/supabase/config.toml`:

```toml
[api]
port = 54321  # Change if needed

[db]
port = 54322  # Change if needed

[studio]
port = 54323  # Change if needed
```

Then restart:
```bash
supabase stop
supabase start
```

### Update Local Keys

If your local anon key changes, update `/utils/supabase/config.tsx`:

```typescript
const LOCAL_CONFIG = {
  projectId: "local-project",
  publicAnonKey: "YOUR_NEW_LOCAL_KEY", // Update this
  url: "http://localhost:54321"
};
```

---

## 🐛 Troubleshooting

### "Cannot connect to Docker"

**Solution:** Start Docker Desktop and wait 30 seconds

### "Port already in use"

**Solution:** 
```bash
# Find what's using the port
lsof -i :54321

# Kill the process or change port in config.toml
```

### "Supabase not found"

**Solution:**
```bash
# Reinstall Supabase CLI
npm install -g supabase

# Verify installation
supabase --version
```

### App Still Using Production

**Solution:**
```javascript
// In browser console
window.useLocalSupabase()
// Refresh page
```

### Database Connection Error

**Solution:**
```bash
# Restart Supabase
supabase stop
supabase start

# Check status
supabase status
```

### Edge Functions Not Working

**Solution:**
```bash
# Deploy functions locally
supabase functions deploy server

# Or restart with functions
supabase stop
supabase start
```

---

## 📊 Local vs Production Comparison

| Feature | Local (Development) | Production (Cloud) |
|---------|--------------------|--------------------|
| **Speed** | ⚡ Instant | ~100ms latency |
| **Cost** | 💰 Free | Pay-as-you-go |
| **Internet** | 🔌 Works offline | 🌐 Requires internet |
| **Data** | 🏠 Your machine | ☁️ Supabase cloud |
| **Emails** | 📧 Inbucket (test) | 📬 Real emails |
| **Security** | 🔓 Open (localhost) | 🔒 Production keys |
| **Scalability** | 📉 Limited | 📈 Auto-scales |

**Recommendation:** Use local for development, production for deployed app

---

## 📝 Best Practices

### DO ✅

- Use local Supabase for all development
- Commit migrations to git
- Test email flows in Inbucket
- Reset database when testing breaking changes
- Use Studio for quick data inspection

### DON'T ❌

- Commit local Supabase keys (they're public anyway)
- Use production database for testing
- Push untested migrations to production
- Forget to start Docker before Supabase
- Run `supabase db reset` in production (no seriously, don't!)

---

## 🆘 Getting Help

### Documentation
- [Supabase Local Development](https://supabase.com/docs/guides/cli/local-development)
- [Supabase CLI Reference](https://supabase.com/docs/reference/cli)

### Commands Reference
```bash
supabase start       # Start all services
supabase stop        # Stop all services
supabase status      # Check what's running
supabase db reset    # Reset database
supabase logs        # View logs
supabase --help      # Full command list
```

### Community
- [Supabase Discord](https://discord.supabase.com/)
- [GitHub Issues](https://github.com/supabase/supabase/issues)

---

## ✅ Success Checklist

- [ ] Docker Desktop installed and running
- [ ] Supabase CLI installed (`supabase --version` works)
- [ ] `supabase start` runs without errors
- [ ] Studio opens at http://localhost:54323
- [ ] Inbucket opens at http://localhost:54324
- [ ] App starts with `npm run dev`
- [ ] Console shows "🏠 LOCAL" environment
- [ ] Can create users and see them in Studio
- [ ] Emails appear in Inbucket
- [ ] Can switch between local/production in console

---

## 🎉 You're Ready!

Your Mediloop app now has a complete local development environment! 

**Benefits:**
- ⚡ Faster development (no network lag)
- 💰 Free (no API usage costs)
- 🔌 Work offline
- 🧪 Safe testing (won't affect production)
- 📧 Email testing built-in
- 🔍 Full database access

**Happy coding!** 🚀

---

## 📞 Support

Need help? Check the troubleshooting section or reach out to the team!

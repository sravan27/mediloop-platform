# Mediloop Database Setup - Quick Start

## 📋 What You Have

I've created a complete PostgreSQL database schema for your Mediloop application with:

- **17 tables** covering all aspects of your application
- **10 pre-seeded jobs** ready to display
- **Proper indexes** for performance
- **Foreign key relationships** for data integrity
- **Automatic triggers** for timestamp updates

## 🚀 Quick Setup (3 Steps)

### Step 1: Open Neon Console
1. Go to https://console.neon.tech
2. Select your project
3. Click "SQL Editor"

### Step 2: Run Migration 1
1. Open `/database/migrations/001_create_all_tables.sql`
2. Copy all the contents
3. Paste into Neon SQL Editor
4. Click **Run**
5. Wait for "Success" message

### Step 3: Run Migration 2
1. Open `/database/migrations/002_seed_jobs.sql`
2. Copy all the contents
3. Paste into Neon SQL Editor
4. Click **Run**
5. Wait for "Success" message

## ✅ Verify Setup

Run this in the SQL Editor:
```sql
SELECT COUNT(*) FROM jobs;
```
You should see **10** jobs.

## 📁 Files Created

| File | Purpose |
|------|---------|
| `001_create_all_tables.sql` | Creates all 17 tables with indexes and triggers |
| `002_seed_jobs.sql` | Seeds 10 initial job listings |
| `verify_setup.sql` | Checks everything is set up correctly |
| `common_queries.sql` | Reference for frequent operations |
| `rollback.sql` | Resets database if needed |
| `README.md` | Detailed documentation |
| `SETUP_SUMMARY.md` | This file |

## 📊 Tables Created

### Jobs & Recruitment (5 tables)
- `jobs` - Job listings
- `job_interactions` - Likes, shares, views, saves
- `job_applications` - Full applications
- `contact_recruiting_requests` - Quick inquiries
- `application_status_history` - Status audit trail

### Content Management (3 tables)
- `articles` - Help articles
- `article_feedback` - Article ratings
- `press_releases` - Press releases & news

### E-commerce / Pharmacy (5 tables)
- `products` - Medications & health products
- `product_reviews` - Product reviews
- `review_helpfulness` - Review ratings
- `shopping_lists` - User shopping lists
- `list_items` - Items in lists

### Healthcare (4 tables)
- `healthcare_providers` - Doctors, clinics, hospitals
- `provider_reviews` - Provider reviews
- `appointments` - Patient appointments
- `prescriptions` - Medical prescriptions

## 🔍 Quick Checks

After running migrations, test these queries:

```sql
-- Should return 10
SELECT COUNT(*) FROM jobs;

-- Should return 17
SELECT COUNT(*) FROM information_schema.tables 
WHERE table_schema = 'public';

-- Should list all your jobs
SELECT id, title, department FROM jobs;
```

## ⚠️ Important Notes

1. **Run migrations in order**: 001 first, then 002
2. **Run each migration only once** (avoid duplicates)
3. **Save your connection string** (you'll need it for the app)
4. **Don't run rollback.sql** unless you want to start over

## 🔄 Next Steps

After database setup:

1. **Get your Neon connection string**
   - Format: `postgresql://user:password@host/database?sslmode=require`
   
2. **Update environment variables**
   ```bash
   DATABASE_URL="your-neon-connection-string"
   ```

3. **Update server code**
   - Modify `/supabase/functions/server/jobs.ts`
   - Replace KV store calls with SQL queries
   - Use the queries from `common_queries.sql` as reference

4. **Test the connection**
   - Restart your application
   - Visit `http://localhost:3000/#/careers`
   - You should see 10 jobs!

## 🆘 Troubleshooting

**Jobs not showing in Neon?**
```sql
-- Check if they exist
SELECT * FROM jobs;
```

**Need to start over?**
```sql
-- Run the rollback script
\i /path/to/database/rollback.sql
-- Then re-run both migrations
```

**Tables already exist?**
- You probably ran the migrations twice
- Either use rollback.sql or manually drop tables

**Permission errors?**
- Make sure you're using the correct Neon credentials
- Check that your user has CREATE privileges

## 📞 Support Resources

- **Neon Docs**: https://neon.tech/docs
- **PostgreSQL Docs**: https://www.postgresql.org/docs/
- **SQL Reference**: See `/database/common_queries.sql`

## 🎉 You're Done!

Once you complete these steps, your database will be fully set up with:
- ✅ All tables created
- ✅ Indexes optimized
- ✅ Foreign keys enforced
- ✅ 10 jobs seeded and ready
- ✅ Ready for production use

Now you can focus on updating your server code to use SQL queries instead of the KV store! 🚀

# Mediloop Database Setup Guide

This guide will help you set up your PostgreSQL database in Neon with all the necessary tables for the Mediloop application.

## Prerequisites

- A Neon account (https://neon.tech)
- Access to your Neon project dashboard
- PostgreSQL client (optional, for local testing)

## Setup Instructions

### Step 1: Create Your Neon Project

1. Log into your Neon account at https://console.neon.tech
2. Create a new project or use an existing one
3. Note down your connection string (you'll need this later)

### Step 2: Run the Migration Scripts

You have two options to run the migrations:

#### Option A: Using Neon SQL Editor (Recommended)

1. Go to your Neon project dashboard
2. Click on "SQL Editor" in the left sidebar
3. Open the first migration file `/database/migrations/001_create_all_tables.sql`
4. Copy the entire contents
5. Paste into the Neon SQL Editor
6. Click "Run" to execute
7. Wait for completion (you should see success messages)
8. Repeat steps 3-7 for `/database/migrations/002_seed_jobs.sql`

#### Option B: Using psql Command Line

If you prefer using the command line:

```bash
# Connect to your Neon database
psql "postgresql://[user]:[password]@[host]/[database]?sslmode=require"

# Run the migrations
\i /path/to/database/migrations/001_create_all_tables.sql
\i /path/to/database/migrations/002_seed_jobs.sql
```

### Step 3: Verify the Setup

After running the migrations, verify that everything was created correctly:

```sql
-- Check if all tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- You should see these tables:
-- appointments
-- application_status_history
-- article_feedback
-- articles
-- contact_recruiting_requests
-- healthcare_providers
-- job_applications
-- job_interactions
-- jobs
-- list_items
-- prescriptions
-- press_releases
-- product_reviews
-- products
-- provider_reviews
-- review_helpfulness
-- shopping_lists

-- Check jobs were seeded
SELECT id, title, department FROM jobs;
-- You should see 10 jobs
```

### Step 4: Update Your Application Configuration

Now you need to update your server code to use the real database instead of the KV store.

1. Update your Neon connection string in the environment variables
2. The server code will need to be modified to use SQL queries instead of KV store operations

## Migration Files

### 001_create_all_tables.sql
This migration creates all the necessary tables for the Mediloop application:
- **Jobs & Recruitment**: jobs, job_interactions, contact_recruiting_requests, job_applications, application_status_history
- **Content Management**: articles, article_feedback, press_releases
- **E-commerce**: products, product_reviews, review_helpfulness, shopping_lists, list_items
- **Healthcare**: healthcare_providers, provider_reviews, appointments, prescriptions

It also includes:
- Indexes for performance optimization
- Triggers for automatic timestamp updates
- Comments for documentation

### 002_seed_jobs.sql
This migration seeds the database with 10 initial job listings:
1. Senior Full Stack Developer (Engineering)
2. Product Manager - Patient Experience (Product)
3. Medical Partnership Manager (Business Development)
4. UX/UI Designer (Design)
5. Customer Success Manager (Customer Success)
6. Data Scientist - Healthcare AI (Data & AI)
7. Pharmacy Operations Specialist (Operations)
8. DevOps Engineer (Engineering)
9. Marketing Manager - Digital Health (Marketing)
10. Compliance & Regulatory Specialist (Legal)

## Database Schema Overview

### Core Tables

**jobs** - Job listings with full details
- Primary key: `id` (TEXT)
- Includes: title, department, location, type, specialty, description, requirements, benefits, etc.
- Tracks: likes, shares, views

**job_interactions** - User interactions with jobs
- Tracks: likes, shares, views, saves
- Foreign key to jobs table

**job_applications** - Full job applications
- Stores all applicant information
- Tracks application status and progress
- Links to jobs table

**products** - Pharmacy products and medications
- Includes: pricing, stock, prescription requirements
- Supports: images, ratings, reviews

**appointments** - Patient appointments
- Supports: in-person, telehealth, phone consultations
- Links to healthcare providers

**prescriptions** - Medical prescriptions
- Links to patients, doctors, appointments, pharmacies
- Tracks: refills, expiration, fulfillment status

## Next Steps

After setting up the database:

1. **Update Server Code**: Modify the server endpoints in `/supabase/functions/server/` to use SQL queries instead of KV store
2. **Test Connections**: Verify that the application can connect to Neon
3. **Test API Endpoints**: Make sure all CRUD operations work correctly
4. **Migrate Existing Data**: If you have data in the KV store, migrate it to the new tables

## Troubleshooting

**Error: Extension "uuid-ossp" does not exist**
- This is usually auto-installed on Neon, but if you get this error, the migration will try to create it

**Error: Permission denied**
- Make sure your Neon user has CREATE privileges
- Check that you're using the correct database connection string

**Jobs not showing up**
- Verify the seed migration ran successfully: `SELECT COUNT(*) FROM jobs;`
- Should return 10

**Tables already exist**
- If you need to re-run the migrations, first drop all tables:
  ```sql
  DROP SCHEMA public CASCADE;
  CREATE SCHEMA public;
  GRANT ALL ON SCHEMA public TO your_user;
  ```
- Then re-run both migration files

## Support

For issues related to:
- **Neon database**: Check Neon documentation at https://neon.tech/docs
- **Application code**: Review the server code in `/supabase/functions/server/`
- **SQL syntax**: PostgreSQL documentation at https://www.postgresql.org/docs/

## Environment Variables

Make sure to set these environment variables in your application:

```bash
# Neon Database
DATABASE_URL="postgresql://[user]:[password]@[host]/[database]?sslmode=require"
PGHOST="[host]"
PGDATABASE="[database]"
PGUSER="[user]"
PGPASSWORD="[password]"

# Supabase (if still using for auth)
SUPABASE_URL="your-supabase-url"
SUPABASE_ANON_KEY="your-anon-key"
SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"
```

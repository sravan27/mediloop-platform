# Quick Command Reference

## 🚀 Setup Commands (Run Once)

### In Neon SQL Editor (https://console.neon.tech)

```sql
-- 1. Create all tables (copy entire file)
-- File: /database/migrations/001_create_all_tables.sql
-- Expected: "Success" message, 17 tables created

-- 2. Seed initial jobs (copy entire file)
-- File: /database/migrations/002_seed_jobs.sql
-- Expected: 10 jobs inserted

-- 3. Verify setup
-- File: /database/verify_setup.sql
-- Expected: Report showing all tables and 10 jobs
```

## ✅ Verification Commands

```sql
-- Check if tables exist (should return 17)
SELECT COUNT(*) FROM information_schema.tables 
WHERE table_schema = 'public';

-- Check if jobs were seeded (should return 10)
SELECT COUNT(*) FROM jobs;

-- List all jobs
SELECT id, title, department, location FROM jobs;

-- Check database size
SELECT pg_size_pretty(pg_database_size(current_database()));

-- Test connection
SELECT NOW(), version();
```

## 🔍 Common Queries

### Jobs

```sql
-- Get all active jobs
SELECT * FROM jobs WHERE status = 'active';

-- Search jobs
SELECT * FROM jobs WHERE title ILIKE '%developer%';

-- Count jobs by department
SELECT department, COUNT(*) 
FROM jobs 
GROUP BY department;

-- Get job with most likes
SELECT id, title, likes 
FROM jobs 
ORDER BY likes DESC 
LIMIT 10;
```

### Products

```sql
-- Get all products
SELECT * FROM products WHERE status = 'active';

-- Products requiring prescription
SELECT * FROM products 
WHERE requires_prescription = true;

-- Products by category
SELECT * FROM products 
WHERE category = 'Pain Relief';

-- Top rated products
SELECT * FROM products 
ORDER BY rating DESC 
LIMIT 10;
```

### Healthcare

```sql
-- Get all doctors
SELECT * FROM healthcare_providers 
WHERE type = 'doctor';

-- Doctors accepting telehealth
SELECT * FROM healthcare_providers 
WHERE accepts_telehealth = true;

-- Upcoming appointments
SELECT * FROM appointments 
WHERE scheduled_at > NOW() 
AND status = 'scheduled';

-- Active prescriptions
SELECT * FROM prescriptions 
WHERE status = 'active' 
AND (expires_at IS NULL OR expires_at > NOW());
```

### Content

```sql
-- Get all published articles
SELECT * FROM articles 
WHERE status = 'published';

-- Articles by category
SELECT * FROM articles 
WHERE category = 'Mental Health' 
AND status = 'published';

-- Most viewed articles
SELECT * FROM articles 
ORDER BY views DESC 
LIMIT 10;

-- Press releases
SELECT * FROM press_releases 
WHERE status = 'published' 
ORDER BY published_at DESC;
```

## 🔄 Update Commands

### Jobs

```sql
-- Update job status
UPDATE jobs 
SET status = 'closed' 
WHERE id = 'job_001_fullstack_dev';

-- Increment views
UPDATE jobs 
SET views = views + 1 
WHERE id = 'job_001_fullstack_dev';

-- Increment likes
UPDATE jobs 
SET likes = likes + 1 
WHERE id = 'job_001_fullstack_dev';
```

### Products

```sql
-- Update stock
UPDATE products 
SET stock_quantity = 50, in_stock = true 
WHERE id = 'product_id';

-- Update price
UPDATE products 
SET price = 9.99, original_price = 12.99 
WHERE id = 'product_id';

-- Mark as out of stock
UPDATE products 
SET in_stock = false, status = 'out_of_stock' 
WHERE stock_quantity = 0;
```

### Appointments

```sql
-- Confirm appointment
UPDATE appointments 
SET status = 'confirmed' 
WHERE id = 'appt_id';

-- Cancel appointment
UPDATE appointments 
SET status = 'cancelled',
    cancelled_at = NOW(),
    cancelled_by = 'user_id',
    cancellation_reason = 'Schedule conflict'
WHERE id = 'appt_id';

-- Complete appointment
UPDATE appointments 
SET status = 'completed' 
WHERE id = 'appt_id';
```

## ➕ Insert Commands

### Create Job

```sql
INSERT INTO jobs 
(id, title, department, location, type, specialty, description, salary, status)
VALUES 
('job_new_001', 'Software Engineer', 'Engineering', 'Luxembourg', 
 'Full-time', 'Engineering', 'Join our team!', '€60,000 - €80,000', 'active')
RETURNING *;
```

### Create Product

```sql
INSERT INTO products 
(id, name, slug, description, category, price, in_stock, stock_quantity, status)
VALUES 
('prod_001', 'Aspirin 500mg', 'aspirin-500mg', 'Pain relief medication', 
 'Pain Relief', 5.99, true, 100, 'active')
RETURNING *;
```

### Create Appointment

```sql
INSERT INTO appointments 
(id, patient_id, provider_id, appointment_type, reason, scheduled_at, duration_minutes, status)
VALUES 
('appt_001', 'patient_123', 'provider_456', 'telehealth', 
 'Annual checkup', '2025-01-15 10:00:00', 30, 'scheduled')
RETURNING *;
```

## ❌ Delete Commands

```sql
-- Delete job (soft delete by status is better)
UPDATE jobs SET status = 'closed' WHERE id = 'job_id';

-- Hard delete (use with caution)
DELETE FROM jobs WHERE id = 'job_id';

-- Delete product
DELETE FROM products WHERE id = 'product_id';

-- Delete all test data (DANGEROUS!)
DELETE FROM jobs WHERE id LIKE 'test_%';
```

## 📊 Analytics Queries

### Jobs Analytics

```sql
-- Applications per job
SELECT 
  j.title,
  COUNT(ja.id) as application_count
FROM jobs j
LEFT JOIN job_applications ja ON j.id = ja.job_id
GROUP BY j.id, j.title
ORDER BY application_count DESC;

-- Popular departments
SELECT 
  department,
  COUNT(*) as job_count,
  AVG(views) as avg_views
FROM jobs
WHERE status = 'active'
GROUP BY department
ORDER BY job_count DESC;

-- Engagement stats
SELECT 
  id,
  title,
  views,
  likes,
  shares,
  (views + likes * 5 + shares * 10) as engagement_score
FROM jobs
ORDER BY engagement_score DESC
LIMIT 10;
```

### Product Analytics

```sql
-- Category performance
SELECT 
  category,
  COUNT(*) as product_count,
  AVG(rating) as avg_rating,
  SUM(review_count) as total_reviews
FROM products
WHERE status = 'active'
GROUP BY category
ORDER BY avg_rating DESC;

-- Low stock alerts
SELECT 
  name,
  stock_quantity
FROM products
WHERE stock_quantity < 10 
AND status = 'active'
ORDER BY stock_quantity ASC;
```

### Healthcare Analytics

```sql
-- Provider ratings
SELECT 
  type,
  COUNT(*) as provider_count,
  AVG(rating) as avg_rating
FROM healthcare_providers
WHERE status = 'active'
GROUP BY type
ORDER BY avg_rating DESC;

-- Appointment statistics
SELECT 
  appointment_type,
  status,
  COUNT(*) as count
FROM appointments
GROUP BY appointment_type, status
ORDER BY count DESC;

-- Daily appointments
SELECT 
  DATE(scheduled_at) as date,
  COUNT(*) as appointment_count
FROM appointments
WHERE scheduled_at > NOW() - INTERVAL '30 days'
GROUP BY DATE(scheduled_at)
ORDER BY date DESC;
```

## 🧹 Maintenance Commands

```sql
-- Find unused indexes
SELECT 
  schemaname,
  tablename,
  indexname
FROM pg_stat_user_indexes
WHERE idx_scan = 0
ORDER BY tablename, indexname;

-- Table sizes
SELECT
  schemaname,
  tablename,
  pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- Vacuum analyze (optimize database)
VACUUM ANALYZE;

-- Reindex all tables (if needed)
REINDEX DATABASE your_database_name;
```

## 🔐 User Management (Neon Console)

```sql
-- Create read-only user
CREATE USER readonly_user WITH PASSWORD 'secure_password';
GRANT CONNECT ON DATABASE your_db TO readonly_user;
GRANT USAGE ON SCHEMA public TO readonly_user;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO readonly_user;

-- Create app user with limited permissions
CREATE USER app_user WITH PASSWORD 'secure_password';
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
```

## 🚨 Emergency Commands

```sql
-- Kill long-running queries
SELECT pg_cancel_backend(pid)
FROM pg_stat_activity
WHERE state = 'active' 
AND query_start < NOW() - INTERVAL '5 minutes';

-- Check active connections
SELECT 
  pid,
  usename,
  application_name,
  client_addr,
  query_start,
  state,
  query
FROM pg_stat_activity
WHERE state = 'active';

-- Rollback everything (NUCLEAR OPTION)
-- Use /database/rollback.sql instead!
```

## 📝 Backup Commands (Neon Console)

Neon handles backups automatically, but you can export:

```sql
-- Export all jobs (copy result to file)
COPY (SELECT * FROM jobs) TO '/tmp/jobs_backup.csv' CSV HEADER;

-- Export specific data
COPY (
  SELECT id, title, department, location 
  FROM jobs 
  WHERE status = 'active'
) TO '/tmp/active_jobs.csv' CSV HEADER;
```

## 🎯 Performance Optimization

```sql
-- Analyze query performance
EXPLAIN ANALYZE 
SELECT * FROM jobs WHERE department = 'Engineering';

-- Check index usage
SELECT 
  indexrelname,
  idx_scan,
  idx_tup_read,
  idx_tup_fetch
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY idx_scan DESC;

-- Find missing indexes (slow queries)
SELECT 
  schemaname,
  tablename,
  attname,
  n_distinct,
  correlation
FROM pg_stats
WHERE schemaname = 'public'
AND n_distinct > 100
ORDER BY n_distinct DESC;
```

## 💡 Tips

- Always use `RETURNING *` to see what was inserted/updated
- Use transactions for multi-step operations
- Test queries in a read-only transaction first: `BEGIN; ... ROLLBACK;`
- Use `EXPLAIN ANALYZE` to understand query performance
- Regularly `VACUUM ANALYZE` to optimize
- Check table sizes periodically
- Monitor slow queries in Neon dashboard

---

## 🔗 Quick Links

- **Neon Console:** https://console.neon.tech
- **Full Documentation:** `/database/README.md`
- **Common Queries:** `/database/common_queries.sql`
- **Verification Script:** `/database/verify_setup.sql`
- **Rollback Script:** `/database/rollback.sql`

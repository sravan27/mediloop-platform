-- =====================================================
-- DATABASE VERIFICATION SCRIPT
-- Run this after migrations to verify everything is set up correctly
-- =====================================================

\echo '========================================='
\echo 'MEDILOOP DATABASE VERIFICATION'
\echo '========================================='
\echo ''

-- Check PostgreSQL version
\echo '1. PostgreSQL Version:'
SELECT version();
\echo ''

-- Check all tables exist
\echo '2. Tables Created:'
SELECT 
    schemaname,
    tablename,
    CASE 
        WHEN hasindexes THEN '✓ Indexed'
        ELSE '✗ No indexes'
    END as index_status
FROM pg_tables 
WHERE schemaname = 'public'
ORDER BY tablename;
\echo ''

-- Count records in each table
\echo '3. Record Counts:'
SELECT 'jobs' as table_name, COUNT(*) as record_count FROM jobs
UNION ALL
SELECT 'job_interactions', COUNT(*) FROM job_interactions
UNION ALL
SELECT 'job_applications', COUNT(*) FROM job_applications
UNION ALL
SELECT 'contact_recruiting_requests', COUNT(*) FROM contact_recruiting_requests
UNION ALL
SELECT 'articles', COUNT(*) FROM articles
UNION ALL
SELECT 'press_releases', COUNT(*) FROM press_releases
UNION ALL
SELECT 'products', COUNT(*) FROM products
UNION ALL
SELECT 'product_reviews', COUNT(*) FROM product_reviews
UNION ALL
SELECT 'shopping_lists', COUNT(*) FROM shopping_lists
UNION ALL
SELECT 'list_items', COUNT(*) FROM list_items
UNION ALL
SELECT 'healthcare_providers', COUNT(*) FROM healthcare_providers
UNION ALL
SELECT 'provider_reviews', COUNT(*) FROM provider_reviews
UNION ALL
SELECT 'appointments', COUNT(*) FROM appointments
UNION ALL
SELECT 'prescriptions', COUNT(*) FROM prescriptions
ORDER BY table_name;
\echo ''

-- Verify jobs seeded correctly
\echo '4. Seeded Jobs (should show 10):'
SELECT 
    id, 
    title, 
    department, 
    location,
    status
FROM jobs 
ORDER BY title;
\echo ''

-- Check indexes
\echo '5. Database Indexes:'
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes 
WHERE schemaname = 'public'
ORDER BY tablename, indexname;
\echo ''

-- Check foreign key constraints
\echo '6. Foreign Key Relationships:'
SELECT
    tc.table_name, 
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_schema = 'public'
ORDER BY tc.table_name, kcu.column_name;
\echo ''

-- Check triggers
\echo '7. Automatic Triggers:'
SELECT 
    trigger_schema,
    trigger_name,
    event_object_table,
    action_timing,
    event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table, trigger_name;
\echo ''

-- Database size
\echo '8. Database Size:'
SELECT 
    pg_size_pretty(pg_database_size(current_database())) as database_size;
\echo ''

-- Table sizes
\echo '9. Table Sizes:'
SELECT
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
\echo ''

\echo '========================================='
\echo 'VERIFICATION COMPLETE'
\echo '========================================='
\echo ''
\echo 'Expected Results:'
\echo '- 17 tables should be created'
\echo '- 10 jobs should be seeded'
\echo '- Multiple indexes should exist'
\echo '- Foreign keys should be in place'
\echo '- Triggers for updated_at columns should be active'
\echo ''

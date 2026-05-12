-- =====================================================
-- ROLLBACK SCRIPT
-- Use this to completely reset the database
-- WARNING: This will delete ALL data!
-- =====================================================

-- Prompt for confirmation
\prompt 'WARNING: This will delete ALL tables and data. Type YES to continue: ' confirmation

\if :'confirmation' = 'YES'
    \echo 'Proceeding with rollback...'
    \echo ''
    
    -- Drop all tables in reverse dependency order
    \echo 'Dropping tables...'
    
    DROP TABLE IF EXISTS review_helpfulness CASCADE;
    DROP TABLE IF EXISTS provider_reviews CASCADE;
    DROP TABLE IF EXISTS product_reviews CASCADE;
    DROP TABLE IF EXISTS list_items CASCADE;
    DROP TABLE IF EXISTS shopping_lists CASCADE;
    DROP TABLE IF EXISTS article_feedback CASCADE;
    DROP TABLE IF EXISTS prescriptions CASCADE;
    DROP TABLE IF EXISTS appointments CASCADE;
    DROP TABLE IF EXISTS healthcare_providers CASCADE;
    DROP TABLE IF EXISTS products CASCADE;
    DROP TABLE IF EXISTS press_releases CASCADE;
    DROP TABLE IF EXISTS articles CASCADE;
    DROP TABLE IF EXISTS application_status_history CASCADE;
    DROP TABLE IF EXISTS job_applications CASCADE;
    DROP TABLE IF EXISTS contact_recruiting_requests CASCADE;
    DROP TABLE IF EXISTS job_interactions CASCADE;
    DROP TABLE IF EXISTS jobs CASCADE;
    
    \echo 'Tables dropped successfully.'
    \echo ''
    
    -- Drop functions
    \echo 'Dropping functions...'
    DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE;
    \echo 'Functions dropped successfully.'
    \echo ''
    
    -- Optionally drop the UUID extension (uncomment if needed)
    -- DROP EXTENSION IF EXISTS "uuid-ossp";
    
    \echo '========================================='
    \echo 'ROLLBACK COMPLETE'
    \echo '========================================='
    \echo ''
    \echo 'All tables and functions have been removed.'
    \echo 'You can now re-run the migration scripts:'
    \echo '1. Run 001_create_all_tables.sql'
    \echo '2. Run 002_seed_jobs.sql'
    \echo ''
    
\else
    \echo 'Rollback cancelled. No changes made.'
\endif

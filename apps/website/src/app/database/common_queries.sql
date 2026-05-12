-- =====================================================
-- COMMON SQL QUERIES FOR MEDILOOP
-- Quick reference for frequently used database operations
-- =====================================================

-- =====================================================
-- JOBS QUERIES
-- =====================================================

-- Get all active jobs
SELECT * FROM jobs WHERE status = 'active' ORDER BY created_at DESC;

-- Get jobs by department
SELECT * FROM jobs WHERE department = 'Engineering' AND status = 'active';

-- Get jobs by location
SELECT * FROM jobs WHERE location LIKE '%Luxembourg%' AND status = 'active';

-- Search jobs by keyword
SELECT * FROM jobs 
WHERE (title ILIKE '%developer%' OR description ILIKE '%developer%')
AND status = 'active';

-- Get job with most views
SELECT id, title, views FROM jobs ORDER BY views DESC LIMIT 10;

-- Get job with most likes
SELECT id, title, likes FROM jobs ORDER BY likes DESC LIMIT 10;

-- Get a specific job by ID
SELECT * FROM jobs WHERE id = 'job_001_fullstack_dev';

-- Update job status
UPDATE jobs SET status = 'closed' WHERE id = 'job_001_fullstack_dev';

-- Increment job view count
UPDATE jobs SET views = views + 1 WHERE id = 'job_001_fullstack_dev';

-- Get jobs with their interaction counts
SELECT 
    j.id,
    j.title,
    j.department,
    j.likes,
    j.shares,
    j.views,
    COUNT(DISTINCT ji.id) FILTER (WHERE ji.interaction_type = 'save') as saves
FROM jobs j
LEFT JOIN job_interactions ji ON j.id = ji.job_id
GROUP BY j.id
ORDER BY j.created_at DESC;

-- =====================================================
-- JOB APPLICATIONS QUERIES
-- =====================================================

-- Get all applications for a job
SELECT * FROM job_applications 
WHERE job_id = 'job_001_fullstack_dev' 
ORDER BY submitted_at DESC;

-- Get applications by status
SELECT * FROM job_applications 
WHERE status = 'submitted' 
ORDER BY submitted_at DESC;

-- Count applications per job
SELECT 
    j.title,
    COUNT(ja.id) as application_count
FROM jobs j
LEFT JOIN job_applications ja ON j.id = ja.job_id
GROUP BY j.id, j.title
ORDER BY application_count DESC;

-- Get application with applicant details
SELECT 
    ja.*,
    j.title as job_title,
    j.department
FROM job_applications ja
JOIN jobs j ON ja.job_id = j.job_id
WHERE ja.id = 'specific_application_id';

-- Update application status
UPDATE job_applications 
SET status = 'under_review', updated_at = NOW() 
WHERE id = 'specific_application_id';

-- Get recent applications (last 7 days)
SELECT * FROM job_applications 
WHERE submitted_at >= NOW() - INTERVAL '7 days'
ORDER BY submitted_at DESC;

-- =====================================================
-- JOB INTERACTIONS QUERIES
-- =====================================================

-- Check if user liked a job
SELECT EXISTS(
    SELECT 1 FROM job_interactions 
    WHERE job_id = 'job_001_fullstack_dev' 
    AND user_id = 'user_123' 
    AND interaction_type = 'like'
) as has_liked;

-- Add a like
INSERT INTO job_interactions (job_id, user_id, interaction_type)
VALUES ('job_001_fullstack_dev', 'user_123', 'like')
ON CONFLICT (job_id, user_id, interaction_type) DO NOTHING;

-- Also increment the counter
UPDATE jobs SET likes = likes + 1 WHERE id = 'job_001_fullstack_dev';

-- Remove a like
DELETE FROM job_interactions 
WHERE job_id = 'job_001_fullstack_dev' 
AND user_id = 'user_123' 
AND interaction_type = 'like';

-- Also decrement the counter
UPDATE jobs SET likes = GREATEST(0, likes - 1) WHERE id = 'job_001_fullstack_dev';

-- Get all jobs saved by a user
SELECT j.* 
FROM jobs j
JOIN job_interactions ji ON j.id = ji.job_id
WHERE ji.user_id = 'user_123' 
AND ji.interaction_type = 'save'
ORDER BY ji.created_at DESC;

-- Track a share
INSERT INTO job_interactions (job_id, user_id, interaction_type, platform)
VALUES ('job_001_fullstack_dev', 'user_123', 'share', 'linkedin');

UPDATE jobs SET shares = shares + 1 WHERE id = 'job_001_fullstack_dev';

-- =====================================================
-- CONTACT RECRUITING QUERIES
-- =====================================================

-- Get all contact requests for a job
SELECT * FROM contact_recruiting_requests 
WHERE job_id = 'job_001_fullstack_dev' 
ORDER BY created_at DESC;

-- Get pending contact requests
SELECT * FROM contact_recruiting_requests 
WHERE status = 'pending' 
ORDER BY created_at DESC;

-- Update contact request status
UPDATE contact_recruiting_requests 
SET status = 'contacted', updated_at = NOW() 
WHERE id = 'request_id';

-- Get user's contact history
SELECT 
    crr.*,
    j.title as job_title
FROM contact_recruiting_requests crr
JOIN jobs j ON crr.job_id = j.id
WHERE crr.user_id = 'user_123'
ORDER BY crr.created_at DESC;

-- =====================================================
-- PRODUCTS QUERIES
-- =====================================================

-- Get all active products
SELECT * FROM products WHERE status = 'active' ORDER BY name;

-- Search products
SELECT * FROM products 
WHERE name ILIKE '%aspirin%' 
AND status = 'active';

-- Get products by category
SELECT * FROM products 
WHERE category = 'Pain Relief' 
AND status = 'active';

-- Get products requiring prescription
SELECT * FROM products 
WHERE requires_prescription = true 
AND status = 'active';

-- Get top-rated products
SELECT * FROM products 
WHERE status = 'active' 
ORDER BY rating DESC, review_count DESC 
LIMIT 10;

-- Get in-stock products
SELECT * FROM products 
WHERE in_stock = true 
AND stock_quantity > 0 
AND status = 'active';

-- Update product stock
UPDATE products 
SET stock_quantity = stock_quantity - 1,
    in_stock = CASE WHEN stock_quantity - 1 <= 0 THEN false ELSE true END
WHERE id = 'product_id';

-- =====================================================
-- PRODUCT REVIEWS QUERIES
-- =====================================================

-- Get reviews for a product
SELECT * FROM product_reviews 
WHERE product_id = 'product_id' 
AND status = 'approved'
ORDER BY created_at DESC;

-- Get average rating for a product
SELECT 
    AVG(rating) as avg_rating,
    COUNT(*) as review_count
FROM product_reviews 
WHERE product_id = 'product_id' 
AND status = 'approved';

-- Add a review
INSERT INTO product_reviews (product_id, user_id, user_name, rating, title, comment, status)
VALUES ('product_id', 'user_123', 'John Doe', 5, 'Great product!', 'Works perfectly', 'pending');

-- Mark review as helpful
INSERT INTO review_helpfulness (review_id, user_id, is_helpful)
VALUES ('review_uuid', 'user_123', true)
ON CONFLICT (review_id, user_id) DO UPDATE SET is_helpful = true;

UPDATE product_reviews 
SET helpful_count = helpful_count + 1 
WHERE id = 'review_uuid';

-- =====================================================
-- SHOPPING LISTS QUERIES
-- =====================================================

-- Get user's shopping lists
SELECT * FROM shopping_lists 
WHERE user_id = 'user_123' 
ORDER BY is_default DESC, created_at DESC;

-- Get default list for user
SELECT * FROM shopping_lists 
WHERE user_id = 'user_123' 
AND is_default = true 
LIMIT 1;

-- Create a new list
INSERT INTO shopping_lists (id, user_id, name, description, icon, is_default)
VALUES ('list_id', 'user_123', 'My Medications', 'Regular prescriptions', '💊', false);

-- Get list with items
SELECT 
    sl.*,
    json_agg(
        json_build_object(
            'product_id', li.product_id,
            'quantity', li.quantity,
            'notes', li.notes,
            'product_name', p.name,
            'product_price', p.price,
            'product_image', p.image_url
        )
    ) as items
FROM shopping_lists sl
LEFT JOIN list_items li ON sl.id = li.list_id
LEFT JOIN products p ON li.product_id = p.id
WHERE sl.id = 'list_id'
GROUP BY sl.id;

-- Add item to list
INSERT INTO list_items (list_id, product_id, quantity, notes)
VALUES ('list_id', 'product_id', 2, 'Take with food')
ON CONFLICT (list_id, product_id) 
DO UPDATE SET quantity = list_items.quantity + 1;

-- Update list item count
UPDATE shopping_lists 
SET item_count = (SELECT COUNT(*) FROM list_items WHERE list_id = 'list_id')
WHERE id = 'list_id';

-- Remove item from list
DELETE FROM list_items WHERE list_id = 'list_id' AND product_id = 'product_id';

-- =====================================================
-- HEALTHCARE PROVIDERS QUERIES
-- =====================================================

-- Get all active providers
SELECT * FROM healthcare_providers WHERE status = 'active';

-- Get providers by type
SELECT * FROM healthcare_providers 
WHERE type = 'doctor' 
AND status = 'active';

-- Get providers by city
SELECT * FROM healthcare_providers 
WHERE city = 'Luxembourg City' 
AND status = 'active';

-- Get providers accepting telehealth
SELECT * FROM healthcare_providers 
WHERE accepts_telehealth = true 
AND status = 'active';

-- Get top-rated providers
SELECT * FROM healthcare_providers 
WHERE status = 'active' 
ORDER BY rating DESC, review_count DESC 
LIMIT 10;

-- Search providers
SELECT * FROM healthcare_providers 
WHERE (name ILIKE '%medical%' OR description ILIKE '%medical%')
AND status = 'active';

-- =====================================================
-- APPOINTMENTS QUERIES
-- =====================================================

-- Get user's appointments
SELECT * FROM appointments 
WHERE patient_id = 'user_123' 
ORDER BY scheduled_at DESC;

-- Get upcoming appointments
SELECT * FROM appointments 
WHERE patient_id = 'user_123' 
AND scheduled_at > NOW() 
AND status IN ('scheduled', 'confirmed')
ORDER BY scheduled_at ASC;

-- Get past appointments
SELECT * FROM appointments 
WHERE patient_id = 'user_123' 
AND scheduled_at < NOW() 
ORDER BY scheduled_at DESC;

-- Get provider's appointments for today
SELECT * FROM appointments 
WHERE provider_id = 'provider_123' 
AND DATE(scheduled_at) = CURRENT_DATE
ORDER BY scheduled_at ASC;

-- Cancel an appointment
UPDATE appointments 
SET status = 'cancelled',
    cancelled_at = NOW(),
    cancelled_by = 'user_123',
    cancellation_reason = 'Schedule conflict',
    updated_at = NOW()
WHERE id = 'appointment_id';

-- =====================================================
-- PRESCRIPTIONS QUERIES
-- =====================================================

-- Get user's active prescriptions
SELECT * FROM prescriptions 
WHERE patient_id = 'user_123' 
AND status = 'active'
AND (expires_at IS NULL OR expires_at > NOW())
ORDER BY issued_at DESC;

-- Get prescriptions needing refill
SELECT * FROM prescriptions 
WHERE patient_id = 'user_123' 
AND status = 'active'
AND refills_remaining > 0
ORDER BY expires_at ASC;

-- Get expired prescriptions
SELECT * FROM prescriptions 
WHERE patient_id = 'user_123' 
AND expires_at < NOW()
AND status = 'active';

-- Mark prescription as filled
UPDATE prescriptions 
SET status = 'filled',
    filled_at = NOW(),
    refills_remaining = refills_remaining - 1,
    updated_at = NOW()
WHERE id = 'prescription_id';

-- =====================================================
-- ARTICLES QUERIES
-- =====================================================

-- Get all published articles
SELECT * FROM articles 
WHERE status = 'published' 
ORDER BY created_at DESC;

-- Get articles by category
SELECT * FROM articles 
WHERE category = 'Getting Started' 
AND status = 'published';

-- Search articles
SELECT * FROM articles 
WHERE (title ILIKE '%booking%' OR content ILIKE '%booking%')
AND status = 'published';

-- Get most viewed articles
SELECT * FROM articles 
WHERE status = 'published' 
ORDER BY views DESC 
LIMIT 10;

-- Get most helpful articles
SELECT * FROM articles 
WHERE status = 'published' 
ORDER BY helpful_count DESC 
LIMIT 10;

-- Increment article view count
UPDATE articles SET views = views + 1 WHERE id = 'article_id';

-- =====================================================
-- PRESS RELEASES QUERIES
-- =====================================================

-- Get all published press releases
SELECT * FROM press_releases 
WHERE status = 'published' 
ORDER BY published_at DESC;

-- Get recent press releases
SELECT * FROM press_releases 
WHERE status = 'published' 
AND published_at >= NOW() - INTERVAL '30 days'
ORDER BY published_at DESC;

-- Get press releases by category
SELECT * FROM press_releases 
WHERE category = 'Product Launch' 
AND status = 'published'
ORDER BY published_at DESC;

-- =====================================================
-- ANALYTICS QUERIES
-- =====================================================

-- Jobs analytics
SELECT 
    department,
    COUNT(*) as total_jobs,
    AVG(views) as avg_views,
    AVG(likes) as avg_likes,
    SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_jobs
FROM jobs
GROUP BY department
ORDER BY total_jobs DESC;

-- Application conversion rate
SELECT 
    j.title,
    COUNT(DISTINCT ji.user_id) FILTER (WHERE ji.interaction_type = 'view') as views,
    COUNT(ja.id) as applications,
    CASE 
        WHEN COUNT(DISTINCT ji.user_id) FILTER (WHERE ji.interaction_type = 'view') > 0 
        THEN ROUND(COUNT(ja.id)::numeric / COUNT(DISTINCT ji.user_id) FILTER (WHERE ji.interaction_type = 'view') * 100, 2)
        ELSE 0 
    END as conversion_rate
FROM jobs j
LEFT JOIN job_interactions ji ON j.id = ji.job_id
LEFT JOIN job_applications ja ON j.id = ja.job_id
GROUP BY j.id, j.title
ORDER BY conversion_rate DESC;

-- Product sales by category
SELECT 
    category,
    COUNT(*) as product_count,
    AVG(rating) as avg_rating,
    SUM(review_count) as total_reviews
FROM products
WHERE status = 'active'
GROUP BY category
ORDER BY product_count DESC;

-- Provider ratings by type
SELECT 
    type,
    COUNT(*) as provider_count,
    AVG(rating) as avg_rating,
    SUM(review_count) as total_reviews
FROM healthcare_providers
WHERE status = 'active'
GROUP BY type
ORDER BY avg_rating DESC;

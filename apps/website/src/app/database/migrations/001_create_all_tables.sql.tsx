-- =====================================================
-- MEDILOOP DATABASE SCHEMA
-- Database: PostgreSQL (Neon)
-- Version: 1.0
-- =====================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- JOBS & RECRUITMENT TABLES
-- =====================================================

-- Jobs table
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  location TEXT NOT NULL,
  type TEXT NOT NULL, -- Full-time, Part-time, Contract
  specialty TEXT NOT NULL,
  description TEXT NOT NULL,
  about_role JSONB DEFAULT '[]'::jsonb, -- Array of strings
  responsibilities JSONB DEFAULT '[]'::jsonb,
  requirements JSONB DEFAULT '[]'::jsonb,
  nice_to_have JSONB DEFAULT '[]'::jsonb,
  benefits JSONB DEFAULT '[]'::jsonb,
  hiring_process JSONB DEFAULT '[]'::jsonb,
  team_info TEXT,
  salary TEXT NOT NULL,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'paused', 'closed')),
  tags JSONB DEFAULT '[]'::jsonb,
  likes INTEGER DEFAULT 0,
  shares INTEGER DEFAULT 0,
  views INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Job interactions (likes, shares, views, saves)
CREATE TABLE job_interactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  interaction_type TEXT NOT NULL CHECK (interaction_type IN ('like', 'share', 'view', 'save')),
  platform TEXT, -- For shares: linkedin, twitter, email, etc.
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(job_id, user_id, interaction_type) -- Prevent duplicate likes/saves
);

-- Contact recruiting requests
CREATE TABLE contact_recruiting_requests (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  message TEXT NOT NULL,
  resume_url TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'contacted', 'rejected')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Job applications
CREATE TABLE job_applications (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  applicant_id TEXT NOT NULL,
  
  -- Personal Information
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  location TEXT NOT NULL,
  linkedin_url TEXT,
  portfolio_url TEXT,
  
  -- Professional Information
  current_role TEXT,
  years_of_experience INTEGER,
  notice_period TEXT,
  expected_salary TEXT,
  
  -- Application Details
  cover_letter TEXT,
  resume_url TEXT,
  additional_documents JSONB DEFAULT '[]'::jsonb,
  
  -- Answers to job-specific questions
  application_answers JSONB DEFAULT '{}'::jsonb,
  
  -- Application Status
  status TEXT DEFAULT 'submitted' CHECK (status IN ('draft', 'submitted', 'under_review', 'interviewed', 'offer_extended', 'accepted', 'rejected', 'withdrawn')),
  current_step INTEGER DEFAULT 1,
  
  -- Metadata
  submitted_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Application status history (audit trail)
CREATE TABLE application_status_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id TEXT NOT NULL REFERENCES job_applications(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by TEXT, -- user_id of HR person who made the change
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- CONTENT MANAGEMENT TABLES
-- =====================================================

-- Help articles
CREATE TABLE articles (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  content TEXT NOT NULL,
  author TEXT,
  read_time INTEGER, -- in minutes
  tags JSONB DEFAULT '[]'::jsonb,
  views INTEGER DEFAULT 0,
  helpful_count INTEGER DEFAULT 0,
  not_helpful_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Article feedback
CREATE TABLE article_feedback (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  user_id TEXT,
  is_helpful BOOLEAN NOT NULL,
  feedback_text TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Press releases
CREATE TABLE press_releases (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  content TEXT NOT NULL,
  author TEXT,
  category TEXT,
  featured_image_url TEXT,
  tags JSONB DEFAULT '[]'::jsonb,
  status TEXT DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  published_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- E-COMMERCE / PHARMACY TABLES
-- =====================================================

-- Products (medications, health products)
CREATE TABLE products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT,
  
  -- Pricing
  price DECIMAL(10, 2) NOT NULL,
  original_price DECIMAL(10, 2),
  currency TEXT DEFAULT 'EUR',
  
  -- Product details
  brand TEXT,
  manufacturer TEXT,
  ingredients JSONB DEFAULT '[]'::jsonb,
  dosage_form TEXT, -- tablet, capsule, syrup, cream, etc.
  strength TEXT, -- e.g., "500mg", "10ml"
  
  -- Images
  image_url TEXT,
  images JSONB DEFAULT '[]'::jsonb,
  
  -- Stock
  in_stock BOOLEAN DEFAULT true,
  stock_quantity INTEGER DEFAULT 0,
  
  -- Prescription requirement
  requires_prescription BOOLEAN DEFAULT false,
  
  -- Ratings
  rating DECIMAL(3, 2) DEFAULT 0.00,
  review_count INTEGER DEFAULT 0,
  
  -- Metadata
  tags JSONB DEFAULT '[]'::jsonb,
  meta_title TEXT,
  meta_description TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'out_of_stock')),
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Product reviews
CREATE TABLE product_reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title TEXT,
  comment TEXT NOT NULL,
  verified_purchase BOOLEAN DEFAULT false,
  helpful_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Review helpfulness tracking
CREATE TABLE review_helpfulness (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  review_id UUID NOT NULL REFERENCES product_reviews(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  is_helpful BOOLEAN NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(review_id, user_id)
);

-- =====================================================
-- USER SHOPPING LISTS
-- =====================================================

-- Shopping lists
CREATE TABLE shopping_lists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT, -- emoji or icon identifier
  is_default BOOLEAN DEFAULT false,
  item_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- List items
CREATE TABLE list_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER DEFAULT 1,
  notes TEXT,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(list_id, product_id)
);

-- =====================================================
-- HEALTHCARE PROVIDERS
-- =====================================================

-- Healthcare providers (doctors, clinics, hospitals)
CREATE TABLE healthcare_providers (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('doctor', 'clinic', 'hospital', 'pharmacy', 'laboratory')),
  
  -- Basic Information
  name TEXT NOT NULL,
  description TEXT,
  specialties JSONB DEFAULT '[]'::jsonb,
  
  -- Contact Information
  email TEXT,
  phone TEXT,
  website TEXT,
  
  -- Location
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  postal_code TEXT,
  country TEXT NOT NULL,
  coordinates JSONB, -- { lat: number, lng: number }
  
  -- Operating Hours
  operating_hours JSONB, -- { monday: { open: "09:00", close: "17:00" }, ... }
  
  -- Features
  accepts_telehealth BOOLEAN DEFAULT false,
  accepts_walk_ins BOOLEAN DEFAULT false,
  languages_spoken JSONB DEFAULT '[]'::jsonb,
  insurance_accepted JSONB DEFAULT '[]'::jsonb,
  
  -- Ratings
  rating DECIMAL(3, 2) DEFAULT 0.00,
  review_count INTEGER DEFAULT 0,
  
  -- Media
  profile_image_url TEXT,
  images JSONB DEFAULT '[]'::jsonb,
  
  -- Status
  is_verified BOOLEAN DEFAULT false,
  is_accepting_patients BOOLEAN DEFAULT true,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Provider reviews
CREATE TABLE provider_reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider_id TEXT NOT NULL REFERENCES healthcare_providers(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title TEXT,
  comment TEXT NOT NULL,
  visit_date DATE,
  verified_visit BOOLEAN DEFAULT false,
  helpful_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- APPOINTMENTS & CONSULTATIONS
-- =====================================================

-- Appointments
CREATE TABLE appointments (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  provider_id TEXT NOT NULL REFERENCES healthcare_providers(id) ON DELETE RESTRICT,
  
  -- Appointment Details
  appointment_type TEXT NOT NULL CHECK (appointment_type IN ('in_person', 'telehealth', 'phone')),
  specialty TEXT,
  reason TEXT NOT NULL,
  notes TEXT,
  
  -- Scheduling
  scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
  duration_minutes INTEGER DEFAULT 30,
  
  -- Status
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show')),
  
  -- Telehealth
  meeting_link TEXT,
  meeting_id TEXT,
  
  -- Follow-up
  follow_up_required BOOLEAN DEFAULT false,
  follow_up_notes TEXT,
  
  -- Cancellation
  cancelled_at TIMESTAMP WITH TIME ZONE,
  cancelled_by TEXT, -- patient_id or provider_id
  cancellation_reason TEXT,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PRESCRIPTIONS
-- =====================================================

-- Prescriptions
CREATE TABLE prescriptions (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  doctor_id TEXT NOT NULL,
  appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
  
  -- Prescription Details
  medication_name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  frequency TEXT NOT NULL,
  duration TEXT NOT NULL,
  quantity INTEGER,
  refills_allowed INTEGER DEFAULT 0,
  refills_remaining INTEGER DEFAULT 0,
  
  -- Instructions
  instructions TEXT,
  special_instructions TEXT,
  
  -- Status
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'filled', 'expired', 'cancelled')),
  
  -- Pharmacy
  pharmacy_id TEXT REFERENCES healthcare_providers(id) ON DELETE SET NULL,
  filled_at TIMESTAMP WITH TIME ZONE,
  
  -- Dates
  issued_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- INDEXES FOR PERFORMANCE
-- =====================================================

-- Jobs indexes
CREATE INDEX idx_jobs_status ON jobs(status);
CREATE INDEX idx_jobs_department ON jobs(department);
CREATE INDEX idx_jobs_specialty ON jobs(specialty);
CREATE INDEX idx_jobs_location ON jobs(location);
CREATE INDEX idx_jobs_created_at ON jobs(created_at DESC);

-- Job interactions indexes
CREATE INDEX idx_job_interactions_job_id ON job_interactions(job_id);
CREATE INDEX idx_job_interactions_user_id ON job_interactions(user_id);
CREATE INDEX idx_job_interactions_type ON job_interactions(interaction_type);

-- Job applications indexes
CREATE INDEX idx_job_applications_job_id ON job_applications(job_id);
CREATE INDEX idx_job_applications_applicant_id ON job_applications(applicant_id);
CREATE INDEX idx_job_applications_status ON job_applications(status);
CREATE INDEX idx_job_applications_submitted_at ON job_applications(submitted_at DESC);

-- Contact recruiting indexes
CREATE INDEX idx_contact_recruiting_job_id ON contact_recruiting_requests(job_id);
CREATE INDEX idx_contact_recruiting_user_id ON contact_recruiting_requests(user_id);
CREATE INDEX idx_contact_recruiting_status ON contact_recruiting_requests(status);

-- Articles indexes
CREATE INDEX idx_articles_slug ON articles(slug);
CREATE INDEX idx_articles_category ON articles(category);
CREATE INDEX idx_articles_status ON articles(status);
CREATE INDEX idx_articles_created_at ON articles(created_at DESC);

-- Press releases indexes
CREATE INDEX idx_press_slug ON press_releases(slug);
CREATE INDEX idx_press_category ON press_releases(category);
CREATE INDEX idx_press_status ON press_releases(status);
CREATE INDEX idx_press_published_at ON press_releases(published_at DESC);

-- Products indexes
CREATE INDEX idx_products_slug ON products(slug);
CREATE INDEX idx_products_category ON products(category);
CREATE INDEX idx_products_status ON products(status);
CREATE INDEX idx_products_requires_prescription ON products(requires_prescription);
CREATE INDEX idx_products_in_stock ON products(in_stock);
CREATE INDEX idx_products_rating ON products(rating DESC);

-- Reviews indexes
CREATE INDEX idx_product_reviews_product_id ON product_reviews(product_id);
CREATE INDEX idx_product_reviews_user_id ON product_reviews(user_id);
CREATE INDEX idx_product_reviews_status ON product_reviews(status);
CREATE INDEX idx_product_reviews_created_at ON product_reviews(created_at DESC);

-- Shopping lists indexes
CREATE INDEX idx_shopping_lists_user_id ON shopping_lists(user_id);
CREATE INDEX idx_list_items_list_id ON list_items(list_id);
CREATE INDEX idx_list_items_product_id ON list_items(product_id);

-- Providers indexes
CREATE INDEX idx_providers_type ON healthcare_providers(type);
CREATE INDEX idx_providers_city ON healthcare_providers(city);
CREATE INDEX idx_providers_status ON healthcare_providers(status);
CREATE INDEX idx_providers_rating ON healthcare_providers(rating DESC);
CREATE INDEX idx_providers_accepts_telehealth ON healthcare_providers(accepts_telehealth);

-- Provider reviews indexes
CREATE INDEX idx_provider_reviews_provider_id ON provider_reviews(provider_id);
CREATE INDEX idx_provider_reviews_user_id ON provider_reviews(user_id);
CREATE INDEX idx_provider_reviews_status ON provider_reviews(status);

-- Appointments indexes
CREATE INDEX idx_appointments_patient_id ON appointments(patient_id);
CREATE INDEX idx_appointments_provider_id ON appointments(provider_id);
CREATE INDEX idx_appointments_scheduled_at ON appointments(scheduled_at);
CREATE INDEX idx_appointments_status ON appointments(status);

-- Prescriptions indexes
CREATE INDEX idx_prescriptions_patient_id ON prescriptions(patient_id);
CREATE INDEX idx_prescriptions_doctor_id ON prescriptions(doctor_id);
CREATE INDEX idx_prescriptions_pharmacy_id ON prescriptions(pharmacy_id);
CREATE INDEX idx_prescriptions_status ON prescriptions(status);
CREATE INDEX idx_prescriptions_expires_at ON prescriptions(expires_at);

-- =====================================================
-- FUNCTIONS AND TRIGGERS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger to all relevant tables
CREATE TRIGGER update_jobs_updated_at BEFORE UPDATE ON jobs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_contact_recruiting_updated_at BEFORE UPDATE ON contact_recruiting_requests
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_job_applications_updated_at BEFORE UPDATE ON job_applications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_articles_updated_at BEFORE UPDATE ON articles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_press_updated_at BEFORE UPDATE ON press_releases
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_shopping_lists_updated_at BEFORE UPDATE ON shopping_lists
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_providers_updated_at BEFORE UPDATE ON healthcare_providers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_appointments_updated_at BEFORE UPDATE ON appointments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_prescriptions_updated_at BEFORE UPDATE ON prescriptions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE jobs IS 'Job listings for recruitment';
COMMENT ON TABLE job_interactions IS 'User interactions with jobs (likes, shares, views, saves)';
COMMENT ON TABLE contact_recruiting_requests IS 'Requests from candidates to contact recruiting';
COMMENT ON TABLE job_applications IS 'Full job applications submitted by candidates';
COMMENT ON TABLE articles IS 'Help and support articles';
COMMENT ON TABLE press_releases IS 'Company press releases and news';
COMMENT ON TABLE products IS 'Pharmacy products and medications';
COMMENT ON TABLE product_reviews IS 'User reviews for products';
COMMENT ON TABLE shopping_lists IS 'User shopping lists';
COMMENT ON TABLE list_items IS 'Items within shopping lists';
COMMENT ON TABLE healthcare_providers IS 'Doctors, clinics, hospitals, pharmacies';
COMMENT ON TABLE provider_reviews IS 'User reviews for healthcare providers';
COMMENT ON TABLE appointments IS 'Patient appointments with healthcare providers';
COMMENT ON TABLE prescriptions IS 'Medical prescriptions issued by doctors';

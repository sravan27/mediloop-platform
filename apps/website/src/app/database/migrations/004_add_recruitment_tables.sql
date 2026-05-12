-- =====================================================
-- RECRUITMENT EXPANSION: INTERVIEWS & MESSAGES
-- =====================================================

-- Interview schedules table
CREATE TABLE interview_schedules (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES job_applications(id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  
  -- Interview Details
  interview_type TEXT NOT NULL CHECK (interview_type IN ('phone', 'video', 'in_person', 'technical', 'panel')),
  stage INTEGER DEFAULT 1, -- Interview round/stage
  
  -- Scheduling
  scheduled_date TIMESTAMP WITH TIME ZONE NOT NULL,
  duration_minutes INTEGER DEFAULT 60,
  
  -- Interviewer
  interviewer_id TEXT,
  interviewer_name TEXT,
  interviewer_title TEXT,
  
  -- Location/Link
  location TEXT, -- Physical address or "Video Call"
  meeting_link TEXT,
  meeting_id TEXT,
  
  -- Status
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'confirmed', 'completed', 'cancelled', 'rescheduled', 'no_show')),
  
  -- Additional Information
  notes TEXT,
  preparation_tips TEXT,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  cancelled_at TIMESTAMP WITH TIME ZONE,
  cancellation_reason TEXT
);

-- Candidate messages table (for recruitment communication)
CREATE TABLE candidate_messages (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL,
  application_id TEXT REFERENCES job_applications(id) ON DELETE SET NULL,
  
  -- Thread Information
  thread_id TEXT NOT NULL, -- Groups related messages
  subject TEXT NOT NULL,
  
  -- Message Content
  sender_id TEXT NOT NULL, -- user_id of sender (candidate or HR)
  sender_name TEXT NOT NULL,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('candidate', 'recruiter', 'hiring_manager', 'system')),
  message_body TEXT NOT NULL,
  
  -- Status
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMP WITH TIME ZONE,
  is_starred BOOLEAN DEFAULT false,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Application timeline events (for tracking progress)
CREATE TABLE application_timeline (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id TEXT NOT NULL REFERENCES job_applications(id) ON DELETE CASCADE,
  
  -- Event Details
  stage TEXT NOT NULL, -- e.g., "Application Submitted", "Resume Screening", "Interview", etc.
  event_type TEXT NOT NULL CHECK (event_type IN ('status_change', 'interview_scheduled', 'document_uploaded', 'message_sent', 'note_added')),
  description TEXT,
  
  -- Status
  is_completed BOOLEAN DEFAULT false,
  is_upcoming BOOLEAN DEFAULT false,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by TEXT -- user_id who created this event
);

-- =====================================================
-- INDEXES
-- =====================================================

-- Interview schedules indexes
CREATE INDEX idx_interview_schedules_application_id ON interview_schedules(application_id);
CREATE INDEX idx_interview_schedules_candidate_id ON interview_schedules(candidate_id);
CREATE INDEX idx_interview_schedules_job_id ON interview_schedules(job_id);
CREATE INDEX idx_interview_schedules_scheduled_date ON interview_schedules(scheduled_date);
CREATE INDEX idx_interview_schedules_status ON interview_schedules(status);
CREATE INDEX idx_interview_schedules_interviewer_id ON interview_schedules(interviewer_id);

-- Candidate messages indexes
CREATE INDEX idx_candidate_messages_candidate_id ON candidate_messages(candidate_id);
CREATE INDEX idx_candidate_messages_application_id ON candidate_messages(application_id);
CREATE INDEX idx_candidate_messages_thread_id ON candidate_messages(thread_id);
CREATE INDEX idx_candidate_messages_is_read ON candidate_messages(is_read);
CREATE INDEX idx_candidate_messages_created_at ON candidate_messages(created_at DESC);

-- Application timeline indexes
CREATE INDEX idx_application_timeline_application_id ON application_timeline(application_id);
CREATE INDEX idx_application_timeline_event_type ON application_timeline(event_type);
CREATE INDEX idx_application_timeline_created_at ON application_timeline(created_at DESC);

-- =====================================================
-- TRIGGERS
-- =====================================================

CREATE TRIGGER update_interview_schedules_updated_at BEFORE UPDATE ON interview_schedules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE interview_schedules IS 'Interview schedules for job applications';
COMMENT ON TABLE candidate_messages IS 'Messages between candidates and recruiters';
COMMENT ON TABLE application_timeline IS 'Timeline of events for job applications';

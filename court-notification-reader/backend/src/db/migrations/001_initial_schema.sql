-- Court Notification Reader - Initial Schema

-- Custom ENUM types
CREATE TYPE notification_status AS ENUM (
    'new', 'reviewing', 'matched', 'pending_tasks', 'completed', 'failed'
);

CREATE TYPE match_status AS ENUM (
    'pending', 'matched', 'ambiguous', 'unmatched', 'manual'
);

CREATE TYPE task_type AS ENUM (
    'preparar_documento', 'cumplir_requerimiento',
    'comparecer_tribunal', 'tarea_administrativa'
);

CREATE TYPE priority_level AS ENUM ('low', 'medium', 'high', 'urgent');

CREATE TYPE user_role AS ENUM ('admin', 'lawyer', 'viewer');

-- Departments
CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role user_role NOT NULL DEFAULT 'lawyer',
    department_ids UUID[] DEFAULT '{}',
    is_active BOOLEAN DEFAULT true,
    last_login TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- IMAP Configurations
CREATE TABLE imap_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID REFERENCES departments(id) ON DELETE CASCADE,
    host VARCHAR(255) NOT NULL,
    port INTEGER NOT NULL DEFAULT 993,
    secure BOOLEAN DEFAULT true,
    username VARCHAR(255) NOT NULL,
    encrypted_password TEXT NOT NULL,
    poll_interval INTEGER DEFAULT 300000,
    search_criteria VARCHAR(255) DEFAULT 'UNSEEN',
    last_poll_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Google Sheet Configurations
CREATE TABLE google_sheet_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID REFERENCES departments(id) ON DELETE CASCADE,
    spreadsheet_id VARCHAR(255) NOT NULL,
    sheet_name VARCHAR(255) NOT NULL,
    range_address VARCHAR(255) DEFAULT 'A:Z',
    credentials_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Google Drive Configurations
CREATE TABLE google_drive_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID REFERENCES departments(id) ON DELETE CASCADE,
    root_folder_id VARCHAR(255) NOT NULL,
    credentials_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Case Files
CREATE TABLE case_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID REFERENCES departments(id) ON DELETE CASCADE,
    case_number VARCHAR(100) NOT NULL,
    case_name VARCHAR(500),
    court_type VARCHAR(255),
    judicial_district VARCHAR(255),
    proceeding_type VARCHAR(255),
    drive_folder_id VARCHAR(255),
    drive_folder_path VARCHAR(1000),
    client_name VARCHAR(255),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(department_id, case_number)
);

CREATE INDEX idx_case_files_case_number ON case_files(case_number);
CREATE INDEX idx_case_files_department ON case_files(department_id);

-- Notifications
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID REFERENCES departments(id) ON DELETE CASCADE,
    case_file_id UUID REFERENCES case_files(id) ON DELETE SET NULL,

    -- Email data
    message_id VARCHAR(500) NOT NULL,
    subject VARCHAR(1000),
    email_body TEXT,
    email_from VARCHAR(500),
    received_at TIMESTAMP WITH TIME ZONE NOT NULL,
    date_of_receipt TIMESTAMP WITH TIME ZONE,
    processed_at TIMESTAMP WITH TIME ZONE,

    -- Extracted data
    extracted_court_type VARCHAR(255),
    extracted_court_number VARCHAR(100),
    extracted_judicial_district VARCHAR(255),
    extracted_proceeding_type VARCHAR(255),
    extracted_case_number VARCHAR(100),
    extracted_fields JSONB DEFAULT '{}',
    confidence_scores JSONB DEFAULT '{}',
    match_status match_status DEFAULT 'pending',

    -- Manual data
    notification_types TEXT[] DEFAULT '{}',
    relevant_info TEXT,

    -- Status
    status notification_status DEFAULT 'new',
    reviewed_by UUID REFERENCES users(id),
    reviewed_at TIMESTAMP WITH TIME ZONE,

    -- Tracking
    retry_count INTEGER DEFAULT 0,
    error_message TEXT,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_notifications_department ON notifications(department_id);
CREATE INDEX idx_notifications_case_file ON notifications(case_file_id);
CREATE INDEX idx_notifications_status ON notifications(status);
CREATE INDEX idx_notifications_received_at ON notifications(received_at);
CREATE INDEX idx_notifications_match_status ON notifications(match_status);
CREATE INDEX idx_notifications_message_id ON notifications(message_id);

-- Attachments
CREATE TABLE attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID REFERENCES notifications(id) ON DELETE CASCADE,

    original_filename VARCHAR(500) NOT NULL,
    stored_filename VARCHAR(500),
    stored_path VARCHAR(1000),
    file_extension VARCHAR(20),
    mime_type VARCHAR(100),
    file_size INTEGER,

    -- Google Drive
    drive_file_id VARCHAR(255),
    drive_web_view_link VARCHAR(1000),
    drive_folder_id VARCHAR(255),

    -- Processing
    is_processed BOOLEAN DEFAULT false,
    text_content TEXT,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_attachments_notification ON attachments(notification_id);

-- Tasks
CREATE TABLE tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID REFERENCES notifications(id) ON DELETE CASCADE,
    case_file_id UUID REFERENCES case_files(id) ON DELETE SET NULL,
    assigned_to UUID REFERENCES users(id),
    created_by UUID REFERENCES users(id),

    task_type task_type NOT NULL,
    description TEXT,
    due_date DATE,
    priority priority_level DEFAULT 'medium',

    status VARCHAR(50) DEFAULT 'pending',
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_tasks_notification ON tasks(notification_id);
CREATE INDEX idx_tasks_case_file ON tasks(case_file_id);
CREATE INDEX idx_tasks_assigned_to ON tasks(assigned_to);
CREATE INDEX idx_tasks_due_date ON tasks(due_date);
CREATE INDEX idx_tasks_status ON tasks(status);

-- Processed Email Tracking (deduplication)
CREATE TABLE processed_emails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID REFERENCES departments(id) ON DELETE CASCADE,
    message_id VARCHAR(500) NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(department_id, message_id)
);

CREATE INDEX idx_processed_emails_lookup ON processed_emails(department_id, message_id);

-- Job log for tracking processing pipeline
CREATE TABLE job_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID REFERENCES notifications(id) ON DELETE CASCADE,
    job_type VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_job_log_notification ON job_log(notification_id);

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_departments_updated_at BEFORE UPDATE ON departments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_case_files_updated_at BEFORE UPDATE ON case_files
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_notifications_updated_at BEFORE UPDATE ON notifications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tasks_updated_at BEFORE UPDATE ON tasks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

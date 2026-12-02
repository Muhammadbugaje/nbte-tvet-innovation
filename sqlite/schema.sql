-- ============================================================================
// NBTE TVET Innovation Portal — SQLite Database Schema
// ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN (
    'superadmin', 'nbte_desk_officer', 'ir_officer',
    'review_committee', 'ict_publisher', 'institution_desk_officer'
  )),
  institution_id TEXT,
  avatar_url TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS institutions (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  state TEXT NOT NULL,
  zone TEXT NOT NULL,
  category TEXT NOT NULL,
  type TEXT NOT NULL,
  ownership TEXT NOT NULL,
  status TEXT DEFAULT 'approved_for_submission',
  portal_enabled INTEGER DEFAULT 1,
  desk_officer_id TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  project_ref TEXT UNIQUE,
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  status TEXT DEFAULT 'draft',
  title TEXT NOT NULL,
  category TEXT,
  summary_clearance TEXT DEFAULT 'pending' CHECK(summary_clearance IN ('pending', 'cleared', 'returned')),
  photo_clearance TEXT DEFAULT 'pending' CHECK(photo_clearance IN ('pending', 'cleared', 'returned')),
  questions TEXT NOT NULL DEFAULT '{}',
  photo_url TEXT,
  photo_caption TEXT,
  supporting_docs TEXT DEFAULT '[]',
  summary_version INTEGER DEFAULT 1,
  photo_version INTEGER DEFAULT 1,
  submitted_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  reviewer_id TEXT NOT NULL REFERENCES users(id),
  score INTEGER CHECK(score >= 0 AND score <= 10),
  checklist TEXT DEFAULT '{}',
  comments TEXT,
  recommendation TEXT CHECK(recommendation IN ('clear', 'return', 'hold')),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY,
  reference TEXT UNIQUE,
  institution_id TEXT REFERENCES institutions(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT DEFAULT 'open' CHECK(status IN ('open', 'answered', 'closed')),
  raised_by TEXT REFERENCES users(id),
  due_at TEXT,
  closed_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_institution ON projects(institution_id);
CREATE INDEX IF NOT EXISTS idx_reviews_project ON reviews(project_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries(status);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_institution ON users(institution_id);

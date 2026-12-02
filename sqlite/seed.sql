-- ============================================================================
// NBTE TVET Innovation Portal — Seed Data
// ============================================================================

INSERT OR IGNORE INTO users (id, email, password_hash, full_name, role, created_at, updated_at) VALUES
  ('super-001', 'admin@nbte.gov.ng', '$2a$10$hashed', 'System Administrator', 'superadmin', datetime('now'), datetime('now')),
  ('desk-001', 'desk@nbte.gov.ng', '$2a$10$hashed', 'NBTE Desk Officer', 'nbte_desk_officer', datetime('now'), datetime('now')),
  ('ir-001', 'ir@nbte.gov.ng', '$2a$10$hashed', 'IR Officer', 'ir_officer', datetime('now'), datetime('now')),
  ('review-001', 'review@nbte.gov.ng', '$2a$10$hashed', 'Review Committee Member', 'review_committee', datetime('now'), datetime('now')),
  ('ict-001', 'ict@nbte.gov.ng', '$2a$10$hashed', 'ICT Publisher', 'ict_publisher', datetime('now'), datetime('now')),
  ('inst-001', 'inst@nbte.gov.ng', '$2a$10$hashed', 'Institution Desk Officer', 'institution_desk_officer', 'inst-kdp', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO institutions (id, code, name, state, zone, category, type, ownership, status, portal_enabled, created_at, updated_at) VALUES
  ('inst-kdp', 'KDP', 'Kaduna Polytechnic', 'Kaduna', 'North West', 'Federal Polytechnic', 'Polytechnic', 'Federal', 'approved_for_submission', 1, datetime('now'), datetime('now')),
  ('inst-yab', 'YAB', 'Yaba College of Technology', 'Lagos', 'South West', 'Federal Polytechnic', 'Polytechnic', 'Federal', 'approved_for_submission', 1, datetime('now'), datetime('now')),
  ('inst-fed', 'FED', 'Federal Polytechnic Nasarawa', 'Nasarawa', 'North Central', 'Federal Polytechnic', 'Polytechnic', 'Federal', 'approved_for_submission', 1, datetime('now'), datetime('now')),
  ('inst-auc', 'AUC', 'Auchi Polytechnic', 'Edo', 'South South', 'Federal Polytechnic', 'Polytechnic', 'Federal', 'approved_for_submission', 1, datetime('now'), datetime('now')),
  ('inst-ibd', 'IBD', 'The Polytechnic Ibadan', 'Oyo', 'South West', 'State Polytechnic', 'Polytechnic', 'State', 'approved_for_submission', 1, datetime('now'), datetime('now')),
  ('inst-fedc', 'FEDC', 'Federal College of Education', 'Abuja', 'North Central', 'College of Education', 'College', 'Federal', 'suspended', 0, datetime('now'), datetime('now')),
  ('inst-kad', 'KAD', 'Kaduna State University', 'Kaduna', 'North West', 'State University', 'University', 'State', 'delisted', 0, datetime('now'), datetime('now')),
  ('inst-unn', 'UNN', 'University of Nigeria Nsukka', 'Enugu', 'South East', 'Federal University', 'University', 'Federal', 'approved_for_submission', 1, datetime('now'), datetime('now')),
  ('inst-abu', 'ABU', 'Ahmadu Bello University', 'Kaduna', 'North West', 'Federal University', 'University', 'Federal', 'approved_for_submission', 1, datetime('now'), datetime('now')),
  ('inst-las', 'LAS', 'Lagos State University', 'Lagos', 'South West', 'State University', 'University', 'State', 'approved_for_submission', 1, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO projects (id, project_ref, institution_id, status, title, category, summary_clearance, photo_clearance, questions, photo_caption, summary_version, photo_version, submitted_at, created_at, updated_at) VALUES
  ('proj-001', 'NBTE/KDP/2026/0001', 'inst-kdp', 'approved', 'Solar-Powered Irrigation System', 'Engineering', 'cleared', 'cleared', '{"q1": "Solar irrigation for smallholder farmers"}', 'Solar irrigation prototype', 2, 2, datetime('now', '-10 days'), datetime('now', '-15 days'), datetime('now', '-5 days')),
  ('proj-002', 'NBTE/YAB/2026/0002', 'inst-yab', 'under_review', 'Water Purification Using Local Materials', 'Environmental Science', 'pending', 'pending', '{}', 'Water filtration prototype', 1, 1, datetime('now', '-5 days'), datetime('now', '-8 days'), datetime('now', '-3 days')),
  ('proj-003', 'NBTE/FED/2026/0003', 'inst-fed', 'submitted', 'Mobile App for Agricultural Extension', 'Information Technology', 'cleared', 'cleared', '{}', 'Agricultural extension app interface', 1, 1, datetime('now', '-3 days'), datetime('now', '-6 days'), datetime('now', '-2 days')),
  ('proj-004', 'NBTE/AUC/2026/0004', 'inst-auc', 'draft', 'Low-Cost Prosthetic Limb Design', 'Health Sciences', 'pending', 'pending', '{}', '', 1, 0, NULL, datetime('now', '-2 days'), datetime('now', '-1 day')),
  ('proj-005', 'NBTE/IBD/2026/0005', 'inst-ibd', 'published', 'Smart Grid for Rural Electrification', 'Electrical Engineering', 'cleared', 'cleared', '{}', 'Smart grid control unit', 3, 3, datetime('now', '-20 days'), datetime('now', '-25 days'), datetime('now', '-10 days')),
  ('proj-006', 'NBTE/UNN/2026/0006', 'inst-unn', 'submitted', 'Biodegradable Packaging from Agricultural Waste', 'Environmental Science', 'cleared', 'pending', '{}', 'Biodegradable packaging samples', 1, 0, datetime('now', '-4 days'), datetime('now', '-7 days'), datetime('now', '-1 day')),
  ('proj-007', 'NBTE/ABU/2026/0007', 'inst-abu', 'draft', 'AI-Powered Crop Disease Detection', 'Information Technology', 'pending', 'pending', '{}', '', 1, 0, NULL, datetime('now', '-1 day'), datetime('now', '-1 day')),
  ('proj-008', 'NBTE/LAS/2026/0008', 'inst-las', 'hold', 'Water Recycling System for Urban Homes', 'Environmental Science', 'returned', 'pending', '{}', 'Water recycling unit prototype', 1, 0, NULL, datetime('now', '-12 days'), datetime('now', '-8 days')),
  ('proj-009', 'NBTE/KDP/2026/0009', 'inst-kdp', 'approved', 'Low-Cost Ventilator Design', 'Health Sciences', 'cleared', 'cleared', '{}', 'Ventilator prototype in lab', 2, 2, datetime('now', '-15 days'), datetime('now', '-20 days'), datetime('now', '-8 days')),
  ('proj-010', 'NBTE/YAB/2026/0010', 'inst-yab', 'published', 'Plastic Waste to Construction Bricks', 'Environmental Science', 'cleared', 'cleared', '{}', 'Plastic brick samples', 2, 2, datetime('now', '-30 days'), datetime('now', '-35 days'), datetime('now', '-15 days'));

INSERT OR IGNORE INTO reviews (id, project_id, reviewer_id, score, checklist, comments, recommendation, created_at, updated_at) VALUES
  ('rev-001', 'proj-001', 'review-001', 9, '{"c1": true, "c2": true, "c3": true, "c4": true, "c5": true, "c6": true, "c7": true, "c8": true, "c9": true, "c10": true}', 'Excellent project with clear impact potential.', 'clear', datetime('now', '-8 days'), datetime('now', '-8 days')),
  ('rev-002', 'proj-002', 'review-001', 6, '{"c1": true, "c2": true, "c3": false, "c4": true, "c5": true, "c6": false, "c7": true, "c8": true, "c9": false, "c10": true}', 'Good concept but needs more technical detail.', 'return', datetime('now', '-3 days'), datetime('now', '-3 days')),
  ('rev-003', 'proj-003', 'review-001', 8, '{"c1": true, "c2": true, "c3": true, "c4": true, "c5": true, "c6": true, "c7": true, "c8": true, "c9": true, "c10": false}', 'Well-designed app.', 'clear', datetime('now', '-1 day'), datetime('now', '-1 day'));

INSERT OR IGNORE INTO enquiries (id, reference, institution_id, title, body, status, raised_by, due_at, created_at, updated_at) VALUES
  ('enq-001', 'ENQ/2026/0001', 'inst-kdp', 'Partnership Inquiry - Solar Equipment', 'GreenTech Solutions is interested in partnering.', 'open', 'desk-001', datetime('now', '+7 days'), datetime('now', '-5 days'), datetime('now', '-5 days')),
  ('enq-002', 'ENQ/2026/0002', 'inst-yab', 'Collaboration on Water Purification', 'AquaPure Nigeria seeks collaboration.', 'answered', 'desk-001', datetime('now', '+3 days'), datetime('now', '-8 days'), datetime('now', '-6 days')),
  ('enq-003', 'ENQ/2026/0003', 'inst-fed', 'Mobile App Development Partnership', 'DevHub Africa proposes partnership.', 'closed', 'desk-001', datetime('now', '-1 day'), datetime('now', '-15 days'), datetime('now', '-10 days'));

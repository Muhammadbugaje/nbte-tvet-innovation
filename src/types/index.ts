// ============================================================================
// NBTE TVET Innovation Portal — TypeScript Type Definitions
// ============================================================================

// --- Users & Auth ---

export type UserRole =
  | 'superadmin'
  | 'nbte_desk_officer'
  | 'ir_officer'
  | 'review_committee'
  | 'ict_publisher'
  | 'institution_desk_officer'
  | 'industry_partner';

export interface User {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: UserRole;
  institution_id?: string;
  avatar_url?: string;
  created_at: string;
  updated_at: string;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  switchRole: (role: UserRole) => void;
}

// --- Institutions ---

export type InstitutionStatus =
  | 'proposed'
  | 'under_review'
  | 'approved'
  | 'suspended'
  | 'delisted'
  | 'approved_for_submission';

export interface Institution {
  id: string;
  code: string;
  name: string;
  state: string;
  zone: string;
  category: string;
  type: string;
  ownership: string;
  status: InstitutionStatus;
  portal_enabled: boolean;
  desk_officer_id?: string;
  created_at: string;
  updated_at: string;
}

// --- Projects (39 questions) ---

export type ProjectStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'hold'
  | 'approved'
  | 'published'
  | 'rejected'
  | 'withdrawn';

export interface ProjectQuestion {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'multiselect' | 'date' | 'file' | 'boolean';
  required: boolean;
  options?: string[];
  section: string;
  order: number;
}

export interface Project {
  id: string;
  project_ref?: string;
  institution_id: string;
  status: ProjectStatus;
  title: string;
  category: string;
  summary_clearance: 'pending' | 'cleared' | 'returned';
  photo_clearance: 'pending' | 'cleared' | 'returned';
  questions: Record<string, any>;
  photo_url?: string;
  photo_caption?: string;
  supporting_docs: string[];
  summary_version: number;
  photo_version: number;
  submitted_at?: string;
  created_at: string;
  updated_at: string;
}

// --- Reviews ---

export type ReviewRecommendation = 'clear' | 'return' | 'hold';

export interface Review {
  id: string;
  project_id: string;
  reviewer_id: string;
  score: number;
  checklist: Record<string, boolean>;
  comments: string;
  recommendation: ReviewRecommendation;
  created_at: string;
  updated_at: string;
}

// --- Enquiries ---

export type EnquiryStatus = 'open' | 'answered' | 'closed';

export interface Enquiry {
  id: string;
  reference: string;
  institution_id?: string;
  title: string;
  body: string;
  status: EnquiryStatus;
  raised_by?: string;
  due_at?: string;
  closed_at?: string;
  created_at: string;
  updated_at: string;
}

// --- API Response ---

export interface ApiResponse<T = any> {
  ok: boolean;
  data?: T;
  error?: string;
  message?: string;
  field_errors?: Record<string, string>;
}

// --- Filter Types ---

export interface ProjectFilter {
  status?: ProjectStatus;
  institution_id?: string;
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface InstitutionFilter {
  status?: InstitutionStatus;
  state?: string;
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
}

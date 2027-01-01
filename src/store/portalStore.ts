// ============================================================================
// NBTE TVET Research & Innovation Portal — Portal data store
// Local-first repository with the specification's statuses, clearances,
// assignments, reviews, publication gate, enquiries and notifications.
// ============================================================================

import { useSyncExternalStore } from 'react';
import type {
  InstitutionStatus,
  ProjectStatus,
  UserRole,
} from '../types';
import { PROJECT_QUESTIONS } from '../domain/instrument';
import type { QuestionDef } from '../domain/instrument';
import {
  evaluateGate,
  type PhotoClearance,
  type SummaryClearance,
  type VersionSnapshot,
} from '../rules/publication';
import { makeProjectRef, nextSerial } from '../rules/projectRef';
import { canTransition, nextStatusForDecision } from '../rules/transitions';
import { validateAnswers } from '../rules/validation';
import type { ValidationIssue } from '../rules/validation';
import { calculateScore, gradeForTotal, validateReview } from '../rules/review';
import type { CheckAnswer, Decision, Grade, ReviewCheckState } from '../rules/review';
import { canRouteEnquiry, dueDateInDays } from '../rules/enquiry';
import { SUPABASE_ENABLED } from '../data/config';
import { initBackend, schedulePush } from '../data/sync';
import { API_ENABLED } from '../data/config';
import { bindStore, hydrate, scheduleHydrate, mutate } from '../data/apiSync';
import { onSessionChange } from '../data/apiClient';
import { API_ROUTES } from './portalApi';

export { PROJECT_QUESTIONS };
export type { QuestionDef };

// ----------------------------------------------------------------------------
// Records
// ----------------------------------------------------------------------------

export interface InstitutionRecord {
  id: string;
  code: string;
  name: string;
  state: string;
  zone: string;
  category: string;
  ownership: string;
  status: InstitutionStatus;
  portal_enabled: boolean;
  status_reason?: string;
  hub_status?: 'under consideration' | 'approved' | 'not participating';
  hub_support?: string;
  desk_officer_name: string;
  desk_officer_designation: string;
  desk_officer_email: string;
  desk_officer_phone: string;
  created_at: string;
}

export interface SupportingDoc {
  name: string;
  size: number;
  type: string;
  /** API mode: server id, and whether a real file is stored (seeded rows have none). */
  id?: string;
  has_file?: boolean;
  /** A link to a copy the institution hosts itself (links-only media mode). */
  url?: string;
  is_link?: boolean;
}

export interface ProjectRecord {
  id: string;
  project_ref: string;
  institution_id: string;
  institution_name: string;
  title: string;
  category: string;
  project_type: string;
  status: ProjectStatus;
  summary: string;
  summary_clearance: SummaryClearance;
  photo_clearance: PhotoClearance;
  has_photo: boolean;
  photo_url: string;
  photo_caption: string;
  restrictions: string;
  declarations: boolean[];
  clearance_reference: string;
  authorising_officer: string;
  authorising_designation: string;
  documents: SupportingDoc[];
  answers: Record<string, string>;
  summary_version: number;
  photo_version: number;
  caption_version: number;
  restrictions_version: number;
  approved_snapshot?: VersionSnapshot | null;
  score?: number;
  grade?: Grade;
  assigned_reviewer_id?: string;
  assigned_reviewer_name?: string;
  assigned_at?: string;
  review_due_at?: string;
  hold_note?: string;
  action_owner?: string;
  hold_due_at?: string;
  public_slug?: string;
  published_at?: string;
  unpublish_reason?: string;
  withdraw_reason?: string;
  submitted_at?: string;
  created_at: string;
  updated_at: string;
}

export interface UserRecord {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  institution_id?: string;
  status: 'active' | 'inactive';
  password: string;
  created_at: string;
  /** Industry registration — the organisation this partner represents. */
  organisation?: string;
  /** Industry registration — contact phone. */
  phone?: string;
  /** Industry registration — 'organisation' (company) or 'personal' (sole trader). */
  account_type?: 'organisation' | 'personal';
  /** API mode: last successful sign-in (ISO). */
  last_login?: string | null;
  /** API mode: an administrator reset the password; a new one is due. */
  must_change_password?: boolean;
}

export interface ReviewRecord {
  id: string;
  project_id: string;
  project_ref: string;
  reviewer_id: string;
  reviewer: string;
  round: number;
  checks: Record<string, ReviewCheckState>;
  scores: Record<string, number>;
  total: number;
  grade: Grade | null;
  decision: Decision;
  reason_codes: string[];
  note: string;
  action_owner?: string;
  due_at?: string;
  conflict: boolean;
  chair?: string;
  departmental_auth?: string;
  versions_seen: VersionSnapshot;
  created_at: string;
}

export type EnquiryStatus = 'new' | 'held' | 'routed' | 'responded' | 'closed';

export interface EnquiryMessage {
  author: string;
  body: string;
  created_at: string;
}

export interface EnquiryRecord {
  id: string;
  reference: string;
  project_id?: string;
  project_ref?: string;
  project_title?: string;
  partner_name: string;
  organisation: string;
  email: string;
  phone: string;
  /** Reason category chosen by the enquirer (Partnership, Funding, …). */
  reason?: string;
  /** Free-text details when reason === 'Other'. */
  reason_other?: string;
  message: string;
  consent: boolean;
  status: EnquiryStatus;
  priority: 'low' | 'normal' | 'high';
  created_at: string;
  routed_to?: string;
  routed_to_id?: string;
  routed_by?: string;
  routed_at?: string;
  response_due_at?: string;
  institution_response?: string;
  close_outcome?: string;
  ir_notes: string;
  messages: EnquiryMessage[];
}

export interface NotificationRecord {
  id: string;
  audience: UserRole | 'all';
  title: string;
  body: string;
  link?: string;
  tone: 'success' | 'warning' | 'info' | 'primary';
  created_at: string;
  read_by: string[];
}

export interface ActivityRecord {
  id: string;
  actor: string;
  role?: string;
  action: string;
  old_value?: string;
  new_value?: string;
  project_id?: string;
  time: string;
  created_at: string;
  tone: 'success' | 'warning' | 'info' | 'primary';
}

// ----------------------------------------------------------------------------
// Administration records
// ----------------------------------------------------------------------------

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'publish';

export const PERMISSION_ACTIONS: Array<{ key: PermissionAction; label: string }> = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
  { key: 'approve', label: 'Approve' },
  { key: 'publish', label: 'Publish' },
];

export interface PermissionModule {
  key: string;
  label: string;
  description: string;
  group: 'Workspace' | 'Registry' | 'Quality' | 'System';
}

export const PERMISSION_MODULES: PermissionModule[] = [
  { key: 'dashboard', label: 'Dashboard', description: 'Home overview, KPIs and activity', group: 'Workspace' },
  { key: 'projects', label: 'Projects', description: 'Innovation submissions and their records', group: 'Workspace' },
  { key: 'reviews', label: 'Reviews', description: 'Technical assessment and clearance', group: 'Quality' },
  { key: 'assignments', label: 'Assignments', description: 'Reviewer assignment queue', group: 'Quality' },
  { key: 'publications', label: 'Publications', description: 'Public showcase and release packages', group: 'Quality' },
  { key: 'enquiries', label: 'Enquiries', description: 'Industry enquiries and routing', group: 'Workspace' },
  { key: 'institutions', label: 'Institutions', description: 'TVET institution registry', group: 'Registry' },
  { key: 'users', label: 'Users', description: 'Portal accounts and role assignment', group: 'System' },
  { key: 'permissions', label: 'Permissions', description: 'Role access matrix', group: 'System' },
  { key: 'request_types', label: 'Request types', description: 'Submission and service request catalogue', group: 'System' },
  { key: 'categories', label: 'Categories', description: 'Project category taxonomy', group: 'System' },
  { key: 'rules', label: 'Business rules', description: 'Validation and workflow guardrails', group: 'System' },
  { key: 'settings', label: 'Settings', description: 'Portal configuration and data tools', group: 'System' },
];

export type PermissionMatrix = Record<UserRole, Record<string, PermissionAction[]>>;

export interface RequestTypeRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  group: 'Submission' | 'Registry' | 'Industry' | 'Support' | 'Access';
  sla_days: number;
  requires_approval: boolean;
  active: boolean;
  created_at: string;
}

export interface CategoryRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  tone: string;
  active: boolean;
  created_at: string;
}

export type RuleSeverity = 'info' | 'warning' | 'critical';

export interface RuleRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  module: string;
  severity: RuleSeverity;
  enabled: boolean;
  created_at: string;
}

export interface PortalSettings {
  portalName: string;
  supportEmail: string;
  organisation: string;
  brandTagline: string;
  contactPhone: string;
  contactAddress: string;
  academicYear: string;
  simulatedEmail: boolean;
  publicationGate: boolean;
  showDemoCredentials: boolean;
  allowSelfRegistration: boolean;
  requireEmailVerification: boolean;
  defaultRole: UserRole;
  reviewPassScore: number;
  submissionOpen: boolean;
  maintenanceMode: boolean;
  itemsPerPage: number;
  demoRibbon: boolean;
  defaultReviewDays: number;
  defaultEnquiryDays: number;
  showScoresToInstitutions: boolean;
}

export interface PortalState {
  version: number;
  institutions: InstitutionRecord[];
  projects: ProjectRecord[];
  users: UserRecord[];
  reviews: ReviewRecord[];
  enquiries: EnquiryRecord[];
  notifications: NotificationRecord[];
  activity: ActivityRecord[];
  permissions: PermissionMatrix;
  requestTypes: RequestTypeRecord[];
  categories: CategoryRecord[];
  rules: RuleRecord[];
  settings: PortalSettings;
}

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

const STORAGE_KEY = 'nbte-portal-data-v1';
// v8: six published projects now carry distinct bundled demo photographs
// (previous seed URLs were dead links, so browsers re-seed on next load).
const DATA_VERSION = 10;

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Math.random().toString(36).slice(2, 10)}`;

const iso = (date: string | number) => new Date(date).toISOString();

const ago = (days: number, hours = 0) =>
  new Date(Date.now() - days * 86_400_000 - hours * 3_600_000).toISOString();

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const dateOnly = (daysFromNow: number) => future(daysFromNow).slice(0, 10);

export const randomSlug = () =>
  `p-${Array.from({ length: 10 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('')}`;

const DEFAULT_PHOTO = '/img/brand/nbte-logo-dark.svg';

// Demo photography bundled locally under public/img/projects/ so the showcase
// never depends on an external image host. Sources (Wikimedia Commons):
//   solar-water.jpg      "Indonesia-sodis-gross" — SODIS Eawag, CC BY 3.0
//   poultry-house.jpg    "Poultry house at Airfield Chicken Farm" — geograph, CC BY-SA 2.0
//   sand-filter.jpg      "Slow sand filter" — Olorem, CC BY-SA 4.0
//   neonatal-warmer.jpg  "Newborn-incubator-toronto" — James H. Peacock / CNA, public domain
//   briquette.jpg        "Biomass Briquette made of Sawdust" — Gunarta, CC0
//   air-sensor.jpg       "IAQ measurment unit" — Atti, CC BY-SA 4.0
//   microscope-adapter.jpg "Microscope image ... Google Pixel 4a Smartphone" — Martin Gabriel Fleck, CC BY 4.0
//   livestock-feeder.jpg "Poultry-Feeder" — Seamans, John D, public domain
//   mobile-market-app.jpg "FarmersMarketHuairou" — Leugen9001, CC BY-SA 4.0
//   biogas-digester.jpg  "Biogas Photovoltaik Wind" — Florian Gerlach (Nawaro), CC BY-SA 3.0
//   solar-irrigation.jpg "Solar motor for pumping water near Phoenix Arizona, ca.1903" — public domain
//   cassava-waste.jpg    "Fresh cassava harvest in a garden" — Lebu Ayiga, CC BY-SA 4.0
//   smart-grid.jpg       "Transmission towers at sunset in East Texas" — Matthew T Rader, CC BY-SA 4.0
//   biodegradable-packaging.jpg "Compostable cardboard food packaging" — Meanwell Packaging, CC BY 2.0
//   cyber-hygiene.jpg    "Computer locked" — Juan Pablo Olmo, CC BY 2.0
//   grain-dryer.jpg      "Grain harvest in Austria" — Nxr-at, CC BY-SA 4.0
//   plastic-recycler.jpg "Vanessa Yuan Plastic Recycling Machine" — Joris Vanbriel, CC BY-SA 4.0
//   cold-storage.jpg     "Dry and Cold Storage Facility" — Ostar dcsf, CC BY-SA 3.0
//   constructed-wetland.jpg "Reed bed (subsurface flow constructed wetland)" — SuSanA Secretariat, CC BY 2.0
//   jaundice-detector.jpg "Baby receives phototherapy" — U.S. Air Force, public domain
//   solar-cold-room.jpg  "Naval Special Warfare support technicians" — MC2 William S. Parker, public domain
//   poultry-scale.jpg    "Man with variety of egg scales" — Library of Congress, no restrictions
//   offline-classroom.jpg "RaspberryPi" — Jwrodgers, CC BY-SA 3.0
// Full machine-readable credits: public/img/projects/credits.json
const PHOTO_BY_CATEGORY: Record<string, string> = {
  'Renewable Energy': '/img/projects/cat-renewable.jpg',
  'Environmental Science': '/img/projects/cat-environment.jpg',
  'Information Technology': '/img/projects/cat-it.jpg',
  'Health Sciences': '/img/projects/cat-health.jpg',
  Agriculture: '/img/projects/cat-agriculture.jpg',
  'Innovation or prototype': '/img/projects/cat-prototype.jpg',
  'Research output': '/img/projects/cat-research-output.jpg',
  'Research product': '/img/projects/cat-research-product.jpg',
};

const ACTIVITY_TONE: Record<ProjectStatus, ActivityRecord['tone']> = {
  draft: 'info',
  submitted: 'primary',
  under_review: 'warning',
  hold: 'warning',
  approved: 'success',
  published: 'success',
  rejected: 'warning',
  withdrawn: 'warning',
};

// ----------------------------------------------------------------------------
// Seed institutions
// ----------------------------------------------------------------------------

const INSTITUTION_SEEDS: Array<[
  code: string,
  name: string,
  state: string,
  zone: string,
  category: string,
  status: InstitutionStatus,
  reason?: string,
]> = [
  ['FPB', 'Federal Polytechnic Bauchi', 'Bauchi', 'North East', 'Federal Polytechnic', 'approved_for_submission'],
  ['FPTK', 'Federal Polytechnic Kaura Namoda', 'Zamfara', 'North West', 'Federal Polytechnic', 'approved_for_submission'],
  ['SSI', 'Sample Suspended Institution', 'Kaduna', 'North West', 'State Polytechnic', 'suspended', 'Pending compliance review'],
  ['KDP', 'Kaduna Polytechnic', 'Kaduna', 'North West', 'State Polytechnic', 'approved_for_submission'],
  ['YAB', 'Yaba College of Technology', 'Lagos', 'South West', 'Federal Polytechnic', 'approved_for_submission'],
  ['AUC', 'Auchi Polytechnic', 'Edo', 'South South', 'Federal Polytechnic', 'approved_for_submission'],
  ['IBD', 'The Polytechnic Ibadan', 'Oyo', 'South West', 'State Polytechnic', 'approved_for_submission'],
  ['UNN', 'University of Nigeria Nsukka', 'Enugu', 'South East', 'Federal University', 'approved_for_submission'],
  ['ABU', 'Ahmadu Bello University', 'Kaduna', 'North West', 'Federal University', 'approved_for_submission'],
  ['LAS', 'Lagos State University', 'Lagos', 'South West', 'State University', 'approved_for_submission'],
  ['FED', 'Federal College of Education', 'Abuja', 'North Central', 'College of Education', 'delisted', 'Registration withdrawn'],
];

const DESK_OFFICERS: Record<string, [string, string, string, string]> = {
  FPB: ['Musa Ibrahim', 'Head, Research & Innovation', 'musa.ibrahim@fpb.edu.ng', '+234 803 111 2200'],
  FPTK: ['Hauwa Yusuf', 'Desk Officer, Research', 'hauwa.yusuf@fptk.edu.ng', '+234 806 222 3300'],
  SSI: ['Chinedu Obi', 'Desk Officer', 'chinedu.obi@ssi.edu.ng', '+234 809 333 4400'],
  KDP: ['Aisha Bello', 'Head, Innovation Unit', 'aisha.bello@kdp.edu.ng', '+234 802 444 5500'],
  YAB: ['Segun Adeyemi', 'Desk Officer', 'segun.adeyemi@yabatech.edu.ng', '+234 805 555 6600'],
  AUC: ['Osaro Ehimwenma', 'Research Officer', 'osaro.e@auchi.edu.ng', '+234 807 666 7700'],
  IBD: ['Bisi Ogunleye', 'Desk Officer', 'bisi.ogunleye@polyibadan.edu.ng', '+234 803 777 8800'],
  UNN: ['Ngozi Eze', 'Research Officer', 'ngozi.eze@unn.edu.ng', '+234 808 888 9900'],
  ABU: ['Sani Bello', 'Desk Officer', 'sani.bello@abu.edu.ng', '+234 809 999 1000'],
  LAS: ['Tunde Balogun', 'Innovation Officer', 'tunde.balogun@lasu.edu.ng', '+234 802 101 1100'],
  FED: ['Grace Adamu', 'Desk Officer', 'grace.adamu@fce.edu.ng', '+234 806 202 2200'],
};

function seedInstitutions(): InstitutionRecord[] {
  return INSTITUTION_SEEDS.map(([code, name, state, zone, category, status, reason], i) => {
    const [officer, designation, email, phone] = DESK_OFFICERS[code] ?? DESK_OFFICERS.FPB;
    return {
      id: `inst-${code.toLowerCase()}`,
      code,
      name,
      state,
      zone,
      category,
      ownership: category.startsWith('Federal') ? 'Federal' : 'State',
      status,
      portal_enabled: status === 'approved_for_submission',
      status_reason: reason,
      hub_status: code === 'FPB' ? 'under consideration' : code === 'FPTK' ? 'approved' : 'not participating',
      hub_support: code === 'FPB' ? 'Pilot funding and industry linkage' : 'Equipment testing',
      desk_officer_name: officer,
      desk_officer_designation: designation,
      desk_officer_email: email,
      desk_officer_phone: phone,
      created_at: ago(120 - i * 4),
    };
  });
}

// ----------------------------------------------------------------------------
// Seed answers
// ----------------------------------------------------------------------------

interface AnswerSeed {
  title: string;
  institution: InstitutionRecord;
  category: string;
  summary: string;
  stage: string;
  partner?: string;
  hasPhoto?: boolean;
  summaryClearance?: SummaryClearance;
  photoClearance?: PhotoClearance;
  restrictions?: string;
  errorQ21?: boolean;
}

function seedAnswers(seed: AnswerSeed): Record<string, string> {
  const inst = seed.institution;
  const category = seed.category;
  const hasPhoto = seed.hasPhoto ?? true;
  return {
    q1: inst.name,
    q2: inst.state,
    q3: inst.zone,
    q4: inst.desk_officer_name,
    q5: inst.desk_officer_designation,
    q6: inst.desk_officer_email,
    q7: inst.desk_officer_phone,
    q8: seed.title,
    q9: 'School of Engineering and Technology',
    q10: '2025–2026',
    q11: `Dr. ${inst.desk_officer_name.split(' ')[0]} and a four-person project team`,
    q12: inst.desk_officer_email,
    q13: category,
    q14: 'Completed',
    q15: seed.stage,
    q16: hasPhoto ? 'Test results, Demonstration record, Photo' : 'Test results, Demonstration record',
    q17: `Smallholder farmers and rural households face unreliable and expensive ${category.toLowerCase()} services. The solution is designed for community cooperatives and local technicians.`,
    q18: `A locally manufactured ${seed.title.toLowerCase()} that uses available materials and a simplified production process, lowering cost by about 35 percent.`,
    q19: 'A prototype was built and tested over eight weeks with 24 users. Throughput improved by 28 percent and the failure rate stayed below 5 percent.',
    q20: 'The pilot covered one state and one season; performance over a full annual cycle is not yet verified.',
    q21: seed.errorQ21 ? 'More research, None identified' : 'Testing, Certification',
    q22: seed.partner ? 'Existing partner' : 'None',
    q23: seed.partner ?? '',
    q24: seed.partner ? 'Technical support, Testing' : '',
    q25: 'The solution can be produced by local fabrication workshops and sold through agricultural cooperatives, with a service and spare-parts model.',
    q26: 'Funding, Testing',
    q27: 'Run a 90-day pilot with two cooperatives and publish the independent test report.',
    q28: seed.summary,
    q29: hasPhoto ? DEFAULT_PHOTO : '',
    q30: hasPhoto ? `${seed.title} — field demonstration` : '',
    q31: 'Pilot test report.pdf',
    q32: seed.summaryClearance === 'yes' ? 'Yes' : seed.summaryClearance === 'no' ? 'No' : 'Pending',
    q33:
      seed.photoClearance === 'yes'
        ? 'Yes'
        : seed.photoClearance === 'no'
          ? 'No'
          : seed.photoClearance === 'no_photo'
            ? 'No photo'
            : 'Pending',
    q34: seed.restrictions ?? 'None',
    q35: `${inst.code}/CLR/2026/${String(10 + seed.title.length).slice(-3)}`,
    q36: inst.desk_officer_name,
    q37: 'Registrar',
    q38: 'All three declarations ticked',
    q39: '',
  };
}

// ----------------------------------------------------------------------------
// Seed projects
// ----------------------------------------------------------------------------

interface ProjectSeed extends Omit<AnswerSeed, 'institution'> {
  code: string;
  serial: number;
  status: ProjectStatus;
  daysAgo: number;
  /** When it went public, if different from daysAgo - 10. Keeps the showcase
   *  ordering deterministic (newest first) for featured projects. */
  publishedDaysAgo?: number;
  publishedHoursAgo?: number;
  reviewer?: string;
  holdNote?: string;
  reviewDue?: number;
  photo_url?: string;
}

const PROJECT_SEEDS: ProjectSeed[] = [
  {
    code: 'FPB', serial: 1, title: 'Solar-Powered Water Purification System', category: 'Innovation or prototype',
    status: 'published', summary: 'A solar-powered purification unit that supplies safe drinking water to rural communities without grid electricity. The unit combines sand filtration, activated carbon and UV treatment in a locally fabricated frame.',
    stage: 'Field tested', daysAgo: 42, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Fatima Bello',
    photo_url: '/img/projects/solar-water.jpg',
  },
  {
    code: 'FPB', serial: 2, title: 'Low-Cost Smartphone Microscope Adapter', category: 'Research product',
    status: 'approved', summary: 'A 3D-printed adapter that turns an ordinary smartphone into a working microscope for schools and primary health centres. It costs under ₦8,000 and needs no external power.',
    stage: 'Prototype built', daysAgo: 30, summaryClearance: 'yes', photoClearance: 'pending',
    reviewer: 'Dr Ahmed Aliyu',
    photo_url: '/img/projects/microscope-adapter.jpg',
  },
  {
    code: 'FPB', serial: 3, title: 'Automated Livestock Feeding System', category: 'Innovation or prototype',
    status: 'hold', summary: 'A timer-controlled feeding system for small poultry and livestock farms, with a low-power controller and a locally available motor.',
    stage: 'Workshop or laboratory tested', daysAgo: 25, summaryClearance: 'pending', photoClearance: 'pending',
    reviewer: 'Dr Fatima Bello', holdNote: 'Please supply the independent test report and clarify the feed-spillage figures in Q19. The current claim is stronger than the evidence supplied.', reviewDue: -2,
    photo_url: '/img/projects/livestock-feeder.jpg',
  },
  {
    code: 'FPTK', serial: 1, title: 'Mobile App for Agricultural Market Prices', category: 'Innovation or prototype',
    status: 'under_review', summary: 'An offline-first mobile application that publishes daily agricultural market prices and connects farmers with verified buyers in three local government areas.',
    stage: 'Field tested', daysAgo: 18, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Fatima Bello', reviewDue: 6,
    photo_url: '/img/projects/mobile-market-app.jpg',
  },
  {
    code: 'FPTK', serial: 2, title: 'Poultry House Climate Controller', category: 'Research product',
    status: 'published', summary: 'A low-cost controller that keeps poultry houses within the right temperature and humidity range, using a microcontroller, fans and a GSM alert module.',
    stage: 'In use', daysAgo: 55, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Ahmed Aliyu',
    photo_url: '/img/projects/poultry-house.jpg',
  },
  {
    code: 'FPTK', serial: 3, title: 'Biogas Digester for Hostel Kitchens', category: 'Innovation or prototype',
    status: 'submitted', summary: 'A modular biogas digester that turns hostel food waste into cooking gas, reducing firewood use and kitchen costs on campus.',
    stage: 'Prototype built', daysAgo: 9, summaryClearance: 'yes', photoClearance: 'yes',
    photo_url: '/img/projects/biogas-digester.jpg',
  },
  {
    code: 'KDP', serial: 0, title: 'Solar-Powered Irrigation Pump', category: 'Research output',
    status: 'draft', summary: 'A solar-powered irrigation pump sized for smallholder plots, with a low-head impeller designed for local manufacturing.',
    stage: 'Design', daysAgo: 4, summaryClearance: 'pending', photoClearance: 'pending', errorQ21: true,
    partner: 'Kaduna Farmers Cooperative',
    photo_url: '/img/projects/solar-irrigation.jpg',
  },
  {
    code: 'YAB', serial: 1, title: 'Water Purification Using Local Materials', category: 'Research output',
    status: 'published', summary: 'A household water purifier built from coconut-shell activated carbon and graded sand filters, tested with 40 households in rural Lagos communities.',
    stage: 'Field tested', daysAgo: 64, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Fatima Bello',
    photo_url: '/img/projects/sand-filter.jpg',
  },
  {
    code: 'AUC', serial: 1, title: 'Cassava Waste Biogas System', category: 'Innovation or prototype',
    status: 'approved', summary: 'A modular biodigester converting cassava processing waste into cooking gas and organic fertiliser for processing cooperatives.',
    stage: 'Field tested', daysAgo: 34, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Ahmed Aliyu',
    photo_url: '/img/projects/cassava-waste.jpg',
  },
  {
    code: 'IBD', serial: 1, title: 'Smart Grid for Rural Electrification', category: 'Innovation or prototype',
    status: 'under_review', summary: 'An intelligent microgrid integrating solar and wind power for reliable electricity in off-grid communities.',
    stage: 'Field tested', daysAgo: 21, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Fatima Bello', reviewDue: 3,
    photo_url: '/img/projects/smart-grid.jpg',
  },
  {
    code: 'UNN', serial: 1, title: 'Biodegradable Packaging from Agricultural Waste', category: 'Research product',
    status: 'submitted', summary: 'Compostable packaging film produced from cassava peel and maize husk cellulose, with strength comparable to low-density polyethylene.',
    stage: 'Workshop or laboratory tested', daysAgo: 12, summaryClearance: 'yes', photoClearance: 'yes',
    photo_url: '/img/projects/biodegradable-packaging.jpg',
  },
  {
    code: 'LAS', serial: 1, title: 'Cyber Hygiene Training Suite', category: 'Research output',
    status: 'rejected', summary: 'An interactive cyber-safety curriculum and phishing simulation for TVET staff and students.',
    stage: 'Prototype built', daysAgo: 40, summaryClearance: 'no', photoClearance: 'no',
    reviewer: 'Dr Ahmed Aliyu',
    photo_url: '/img/projects/cyber-hygiene.jpg',
  },
  {
    code: 'ABU', serial: 1, title: 'Briquette Production from Sawdust', category: 'Innovation or prototype',
    status: 'published', summary: 'A manual briquetting press that turns sawdust into clean cooking fuel for peri-urban households, with a local maintenance kit.',
    stage: 'In use', daysAgo: 70, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Fatima Bello',
    photo_url: '/img/projects/briquette.jpg',
  },
  {
    code: 'FED', serial: 1, title: 'Portable Grain Dryer', category: 'Research output',
    status: 'withdrawn', summary: 'A solar-assisted batch dryer that reduces post-harvest losses for smallholder grain farmers.',
    stage: 'Design', daysAgo: 28, summaryClearance: 'pending', photoClearance: 'pending',
    photo_url: '/img/projects/grain-dryer.jpg',
  },
  {
    code: 'UNN', serial: 2, title: 'Low-Cost Neonatal Warmer', category: 'Innovation or prototype',
    status: 'published', summary: 'A passive, electricity-free neonatal warmer using phase-change material to maintain stable temperature for newborns in rural clinics.',
    stage: 'Field tested', daysAgo: 52, summaryClearance: 'yes', photoClearance: 'yes', reviewer: 'Dr Fatima Bello',
    photo_url: '/img/projects/neonatal-warmer.jpg',
  },
  {
    code: 'IBD', serial: 2, title: 'Plastic Waste Recycler', category: 'Research product',
    status: 'submitted', summary: 'A small-scale shredder-extruder that turns PET plastic waste into 3D-printing filament for school workshops.',
    stage: 'Prototype built', daysAgo: 15, summaryClearance: 'yes', photoClearance: 'pending',
    photo_url: '/img/projects/plastic-recycler.jpg',
  },
  {
    code: 'LAS', serial: 2, title: 'Community Air Quality Monitor', category: 'Research output',
    status: 'published', summary: 'A low-cost sensor network that reports PM2.5 and NO2 levels across Lagos neighbourhoods via SMS and a public dashboard.',
    stage: 'Prototype built', daysAgo: 11, summaryClearance: 'yes', photoClearance: 'yes', reviewer: 'Dr Ahmed Aliyu',
    photo_url: '/img/projects/air-sensor.jpg',
  },
  {
    code: 'AUC', serial: 2, title: 'Cold Storage for Perishables', category: 'Innovation or prototype',
    status: 'draft', summary: 'An evaporative-cooling cold room built from local clay and charcoal, keeping tomatoes and leafy greens fresh for up to two weeks.',
    stage: 'Design', daysAgo: 6, summaryClearance: 'pending', photoClearance: 'pending',
    photo_url: '/img/projects/cold-storage.jpg',
  },
  {
    code: 'UNN', serial: 3, title: 'Constructed Wetland for Campus Wastewater', category: 'Environmental Science',
    status: 'published', summary: 'A low-energy constructed wetland that treats campus wastewater using gravel beds and wetland plants, reclaimed water used for campus landscaping.',
    stage: 'Field tested', daysAgo: 38, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Fatima Bello',
    photo_url: '/img/projects/constructed-wetland.jpg',
  },
  {
    code: 'YAB', serial: 2, title: 'Neonatal Jaundice Detector', category: 'Health Sciences',
    status: 'published', summary: 'A low-cost, non-invasive bilirubin screening device that uses transcutaneous light measurement to flag newborn jaundice risk in primary health centres.',
    stage: 'Field tested', daysAgo: 45, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Ahmed Aliyu',
    photo_url: '/img/projects/jaundice-detector.jpg',
  },
  {
    code: 'FPB', serial: 4, title: 'Solar Cold Room for Farm Produce', category: 'Renewable Energy',
    status: 'published', summary: 'A solar-powered cold room that extends the shelf life of tomatoes, peppers and leafy vegetables for smallholder farmers off the grid.',
    stage: 'In use', daysAgo: 29, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Fatima Bello',
    photo_url: '/img/projects/solar-cold-room.jpg',
  },
  {
    code: 'KDP', serial: 1, title: 'Smart Poultry Weighing Scale', category: 'Agriculture',
    status: 'published', summary: 'A connected weighing scale that tracks daily flock weight gain and alerts farmers to underperforming birds via SMS.',
    stage: 'Prototype built', daysAgo: 52, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Ahmed Aliyu',
    photo_url: '/img/projects/poultry-scale.jpg',
  },
  {
    code: 'LAS', serial: 3, title: 'Offline Classroom Learning Box', category: 'Information Technology',
    status: 'published', summary: 'A Raspberry-Pi based offline learning server that delivers curriculum video and quizzes to classrooms without internet access.',
    stage: 'In use', daysAgo: 33, summaryClearance: 'yes', photoClearance: 'yes',
    reviewer: 'Dr Fatima Bello',
    photo_url: '/img/projects/offline-classroom.jpg',
  },
  {
    code: 'YAB', serial: 3, title: 'AI Crop Disease Detection for Smallholder Farms', category: 'Agriculture',
    status: 'published', summary: 'An offline-first mobile app that photographs maize and cassava leaves and flags disease in seconds, giving farmers treatment advice before a field is lost. Built and field-tested by HND Agricultural Technology students.',
    stage: 'Field tested', daysAgo: 18, publishedDaysAgo: 0, publishedHoursAgo: 6,
    summaryClearance: 'yes', photoClearance: 'yes', reviewer: 'Dr Ahmed Aliyu',
    photo_url: '/img/projects/crop-disease-ai.jpg',
  },
  {
    code: 'KDP', serial: 2, title: 'Solar Mini-Grid Powering Off-Grid Communities', category: 'Renewable Energy',
    status: 'published', summary: 'A containerised solar mini-grid with battery storage and pay-as-you-go metering that powers workshops, clinics and hostels in off-grid communities, fabricated and commissioned by electrical engineering students.',
    stage: 'In use', daysAgo: 24, publishedDaysAgo: 0, publishedHoursAgo: 18,
    summaryClearance: 'yes', photoClearance: 'yes', reviewer: 'Dr Fatima Bello',
    photo_url: '/img/projects/solar-mini-grid.jpg',
  },
];

function seedProjects(institutions: InstitutionRecord[], users: UserRecord[]): ProjectRecord[] {
  return PROJECT_SEEDS.map((seed, index) => {
    const inst = institutions.find((x) => x.code === seed.code) ?? institutions[0];
    const createdAt = ago(seed.daysAgo);
    const hasPhoto = seed.hasPhoto ?? true;
    const reviewer = seed.reviewer
      ? users.find((u) => u.full_name.includes(seed.reviewer ?? ''))
      : undefined;
    const submitted = seed.status !== 'draft';
    const answered = seedAnswers({ ...seed, institution: inst });
    const isApproved = ['approved', 'published'].includes(seed.status);
    const snapshot: VersionSnapshot | null = isApproved
      ? {
          summary_version: 2,
          photo_version: hasPhoto ? 2 : 0,
          caption_version: hasPhoto ? 2 : 0,
          restrictions_version: 2,
          photo_present: hasPhoto,
        }
      : null;
    return {
      id: `proj-${String(index + 1).padStart(3, '0')}`,
      project_ref: submitted
        ? makeProjectRef(seed.code, 2026, seed.serial)
        : '',
      institution_id: inst.id,
      institution_name: inst.name,
      title: seed.title,
      category: seed.category,
      project_type: seed.category,
      status: seed.status,
      summary: seed.summary,
      summary_clearance: seed.summaryClearance ?? 'pending',
      photo_clearance: hasPhoto ? (seed.photoClearance ?? 'pending') : (seed.photoClearance ?? 'no_photo'),
      has_photo: hasPhoto,
      photo_url: hasPhoto ? (seed.photo_url ?? PHOTO_BY_CATEGORY[seed.category] ?? DEFAULT_PHOTO) : '',
      photo_caption: hasPhoto ? `${seed.title} — field demonstration` : '',
      restrictions: seed.restrictions ?? 'None',
      declarations: [true, true, true],
      clearance_reference: answered.q35,
      authorising_officer: inst.desk_officer_name,
      authorising_designation: 'Registrar',
      documents: [{ name: 'Pilot test report.pdf', size: 842_000, type: 'application/pdf' }],
      answers: answered,
      summary_version: isApproved ? 2 : 1,
      photo_version: hasPhoto ? (isApproved ? 2 : 1) : 0,
      caption_version: hasPhoto ? (isApproved ? 2 : 1) : 0,
      restrictions_version: isApproved ? 2 : 1,
      approved_snapshot: snapshot,
      score: isApproved ? 82 : undefined,
      grade: isApproved ? 'A' : undefined,
      assigned_reviewer_id: reviewer?.id,
      assigned_reviewer_name: reviewer?.full_name,
      assigned_at: reviewer ? ago(seed.daysAgo - 3) : undefined,
      review_due_at: seed.reviewDue !== undefined ? dateOnly(seed.reviewDue) : reviewer ? dateOnly(7) : undefined,
      hold_note: seed.holdNote,
      action_owner: seed.holdNote ? inst.desk_officer_name : undefined,
      hold_due_at: seed.holdNote ? dateOnly(5) : undefined,
      public_slug: seed.status === 'published' ? randomSlug() : undefined,
      published_at:
        seed.status === 'published'
          ? ago(seed.publishedDaysAgo ?? seed.daysAgo - 10, seed.publishedHoursAgo ?? 0)
          : undefined,
      submitted_at: submitted ? iso(createdAt) : undefined,
      created_at: iso(createdAt),
      updated_at: iso(createdAt),
    };
  });
}

// ----------------------------------------------------------------------------
// Seed users
// ----------------------------------------------------------------------------

const USER_SEEDS: Array<[
  email: string,
  full_name: string,
  role: UserRole,
  password: string,
  institution_id?: string,
  status?: 'active' | 'inactive',
]> = [
  ['admin@nbte.gov.ng', 'System Administrator', 'superadmin', 'admin123'],
  ['desk@nbte.gov.ng', 'Hassan Adamu', 'nbte_desk_officer', 'desk123'],
  ['ir@nbte.gov.ng', 'Amina Mohammed', 'ir_officer', 'ir123'],
  ['review@nbte.gov.ng', 'Dr Fatima Bello', 'review_committee', 'review123'],
  ['ahmed@nbte.gov.ng', 'Dr Ahmed Aliyu', 'review_committee', 'review123'],
  ['ict@nbte.gov.ng', 'Yakubu Sani', 'ict_publisher', 'ict123'],
  ['inst@nbte.gov.ng', 'Musa Ibrahim', 'institution_desk_officer', 'inst123', 'inst-fpb'],
  ['hauwa@nbte.gov.ng', 'Hauwa Yusuf', 'institution_desk_officer', 'inst123', 'inst-fptk'],
  ['chinedu@nbte.gov.ng', 'Chinedu Obi', 'institution_desk_officer', 'inst123', 'inst-ssi'],
  ['aisha@nbte.gov.ng', 'Aisha Bello', 'institution_desk_officer', 'inst123', 'inst-kdp'],
  ['gifted@nbte.gov.ng', 'Gifted Adeyemi', 'review_committee', 'review123', undefined, 'inactive'],
  ['powergrid@powergrid.ng', 'PowerGrid Solutions', 'industry_partner', 'power123', undefined, 'active'],
  ['agrovet@agrovet.ng', 'AgroVet Nigeria', 'industry_partner', 'agro123', undefined, 'active'],
  ['solarnaija@solar.ng', 'SolarNaija Ltd', 'industry_partner', 'solar123', undefined, 'inactive'],
];

function seedUsers(): UserRecord[] {
  return USER_SEEDS.map(([email, full_name, role, password, institution_id, status], i) => ({
    id: `user-${String(i + 1).padStart(3, '0')}`,
    email,
    full_name,
    role,
    institution_id,
    status: status ?? 'active',
    password,
    created_at: ago(180 - i * 5),
  }));
}

// ----------------------------------------------------------------------------
// Seed reviews
// ----------------------------------------------------------------------------

const CHECK_ALL_YES: Record<string, ReviewCheckState> = Object.fromEntries(
  Array.from({ length: 10 }, (_, i) => [`c${i + 1}`, { answer: 'yes' as CheckAnswer }]),
);

function fullScores(base: number): Record<string, number> {
  return Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => [`s${i + 1}`, Math.min(10, Math.max(4, base + ((i % 3) - 1)))]),
  );
}

function seedReviews(projects: ProjectRecord[], users: UserRecord[]): ReviewRecord[] {
  const byRef = (ref: string) => projects.find((p) => p.project_ref === ref);
  const reviewer = (name: string) => users.find((u) => u.full_name.includes(name));

  const rows: Array<{
    ref: string;
    name: string;
    decision: Decision;
    note: string;
    checks?: Record<string, ReviewCheckState>;
    scores?: Record<string, number>;
    reasons?: string[];
    daysAgo: number;
    round?: number;
  }> = [
    {
      ref: 'NBTE/FPB/2026/0001', name: 'Dr Fatima Bello', decision: 'approved', daysAgo: 28,
      note: 'All checks satisfactory. The clearance letter matches the exact summary and photograph supplied.',
      reasons: ['Checks satisfactory'],
    },
    {
      ref: 'NBTE/FPB/2026/0002', name: 'Dr Ahmed Aliyu', decision: 'approved', daysAgo: 18,
      note: 'Technically approved. Photo clearance is still pending at the institution; the gate must hold publication until it is cleared.',
      checks: { ...CHECK_ALL_YES, c9: { answer: 'no', reason: 'The photograph is not yet cleared by the institution.' } },
      reasons: ['Clearance pending'],
    },
    {
      ref: 'NBTE/FPB/2026/0003', name: 'Dr Fatima Bello', decision: 'hold', daysAgo: 12,
      note: 'Supply the independent test report and clarify the feed-spillage figures in Q19. The claim is stronger than the evidence supplied.',
      checks: { ...CHECK_ALL_YES, c4: { answer: 'no', reason: 'No independent test report was supplied.' } },
      reasons: ['Evidence insufficient', 'Claims need correction'],
    },
    {
      ref: 'NBTE/FPTK/2026/0002', name: 'Dr Ahmed Aliyu', decision: 'approved', daysAgo: 32,
      note: 'Clear and well evidenced. Recommended for the showcase.',
      reasons: ['Checks satisfactory'],
    },
    {
      ref: 'NBTE/YAB/2026/0001', name: 'Dr Fatima Bello', decision: 'approved', daysAgo: 40,
      note: 'Household testing is convincing and the summary is accurate.',
      reasons: ['Checks satisfactory'],
    },
    {
      ref: 'NBTE/AUC/2026/0001', name: 'Dr Ahmed Aliyu', decision: 'approved', daysAgo: 20,
      note: 'No photograph was supplied, so clearance is recorded as “No photo”. The project may publish without an image.',
      checks: { ...CHECK_ALL_YES, c9: { answer: 'na', reason: 'No photograph is used for this project.' } },
      reasons: ['Checks satisfactory'],
    },
    {
      ref: 'NBTE/ABU/2026/0001', name: 'Dr Fatima Bello', decision: 'approved', daysAgo: 52,
      note: 'Approved after a satisfactory field demonstration.',
      reasons: ['Checks satisfactory'],
    },
    {
      ref: 'NBTE/LAS/2026/0001', name: 'Dr Ahmed Aliyu', decision: 'reject', daysAgo: 22,
      note: 'The submission is a training curriculum rather than a research or innovation output within the portal scope.',
      checks: { ...CHECK_ALL_YES, c3: { answer: 'no', reason: 'No research contribution or innovative product is described.' } },
      reasons: ['Outside scope'],
    },
  ];

  return rows.flatMap((row, index) => {
    const project = byRef(row.ref);
    if (!project) return [];
    const person = reviewer(row.name);
    const scores = row.scores ?? fullScores(row.decision === 'approved' ? 8 : 5);
    const total = calculateScore(scores);
    return [{
      id: `review-${String(index + 1).padStart(3, '0')}`,
      project_id: project.id,
      project_ref: project.project_ref,
      reviewer_id: person?.id ?? 'user-004',
      reviewer: person?.full_name ?? row.name,
      round: row.round ?? 1,
      checks: row.checks ?? CHECK_ALL_YES,
      scores,
      total,
      grade: gradeForTotal(total),
      decision: row.decision,
      reason_codes: row.reasons ?? ['Checks satisfactory'],
      note: row.note,
      action_owner: row.decision === 'hold' ? project.institution_name : undefined,
      due_at: row.decision === 'hold' ? dateOnly(5) : undefined,
      conflict: true,
      versions_seen: {
        summary_version: project.summary_version,
        photo_version: project.photo_version,
        caption_version: project.caption_version,
        restrictions_version: project.restrictions_version,
        photo_present: project.has_photo,
      },
      created_at: ago(row.daysAgo),
    } satisfies ReviewRecord];
  });
}

// ----------------------------------------------------------------------------
// Seed enquiries
// ----------------------------------------------------------------------------

function seedEnquiries(projects: ProjectRecord[]): EnquiryRecord[] {
  const byRef = (ref: string) => projects.find((p) => p.project_ref === ref);
  const fpb = byRef('NBTE/FPB/2026/0001');
  const fptk = byRef('NBTE/FPTK/2026/0002');
  const rows: Array<Partial<EnquiryRecord> & {
    reference: string; partner_name: string; organisation: string; email: string; message: string;
  }> = [
    {
      reference: 'ENQ-2026-0001', partner_name: 'Adeolu Okafor', organisation: 'GreenTech Solutions',
      email: 'adeolu@greentech.ng', phone: '+234 803 123 4567', consent: true, status: 'new', priority: 'high', reason: 'Partnership',
      project_id: fpb?.id, project_ref: fpb?.project_ref, project_title: fpb?.title,
      message: 'We manufacture solar components in Kaduna and would like to discuss a pilot deployment of the water purification unit in three rural communities. Please share the current test results and any production requirements.',
      ir_notes: 'Potential manufacturing partner. Verify company registration before routing.',
      created_at: ago(2),
    },
    {
      reference: 'ENQ-2026-0002', partner_name: 'Ngozi Eze', organisation: 'AquaPure Nigeria',
      email: 'ngozi@aquapure.ng', phone: '+234 805 888 2200', consent: true, status: 'routed', priority: 'normal', reason: 'Funding',
      project_id: fpb?.id, project_ref: fpb?.project_ref, project_title: fpb?.title,
      message: 'AquaPure would like to explore a pilot deployment of the purification system in three rural local government areas, with co-funding for the first six months.',
      routed_to: 'Federal Polytechnic Bauchi', routed_to_id: 'inst-fpb', routed_by: 'Amina Mohammed',
      routed_at: ago(4), response_due_at: dateOnly(3),
      ir_notes: 'Routed after a scoping call. Institution response is outstanding.',
      created_at: ago(7),
    },
    {
      reference: 'ENQ-2026-0003', partner_name: 'Tunde Balogun', organisation: 'DevHub Africa',
      email: 'tunde@devhub.africa', phone: '+234 809 112 3344', consent: true, status: 'responded', priority: 'normal', reason: 'Collaboration',
      project_id: fptk?.id, project_ref: fptk?.project_ref, project_title: fptk?.title,
      message: 'DevHub Africa is offering pro-bono engineering support to take the poultry climate controller to production. We can provide firmware review and a small manufacturing run.',
      routed_to: 'Federal Polytechnic Kaura Namoda', routed_to_id: 'inst-fptk', routed_by: 'Amina Mohammed',
      routed_at: ago(9), response_due_at: dateOnly(-2),
      institution_response: 'The institution accepted the offer and scheduled a technical call for next week.',
      ir_notes: 'Institution responded within the target window.',
      messages: [{ author: 'Federal Polytechnic Kaura Namoda', body: 'We accept the offer and will share the firmware repository before the call.', created_at: ago(6) }],
      created_at: ago(12),
    },
    {
      reference: 'ENQ-2026-0004', partner_name: 'Unknown sender', organisation: 'QuickCash Promotions',
      email: 'promo@quickcash.example', phone: '', consent: true, status: 'closed', priority: 'low', reason: 'Other', reason_other: 'Automated grant-claim spam',
      message: 'Congratulations! You have won a business grant. Send your bank details to claim the award immediately.',
      close_outcome: 'Spam or invalid', ir_notes: 'Automated spam. Closed without routing.',
      created_at: ago(11),
    },
    {
      reference: 'ENQ-2026-0005', partner_name: 'Halima Bello', organisation: 'MedTech Nigeria',
      email: 'halima@medtech.ng', phone: '+234 802 445 6677', consent: true, status: 'held', priority: 'high', reason: 'Research',
      project_id: fpb?.id, project_ref: fpb?.project_ref, project_title: fpb?.title,
      message: 'MedTech Nigeria seeks a research partner for clinical validation of low-cost diagnostic devices and would like to visit the Bauchi team.',
      ir_notes: 'Waiting for the partner to confirm the proposed visit dates.',
      created_at: ago(3),
    },
  ];

  return rows.map((row, index) => ({
    id: `enq-${String(index + 1).padStart(3, '0')}`,
    reference: row.reference,
    project_id: row.project_id,
    project_ref: row.project_ref,
    project_title: row.project_title,
    partner_name: row.partner_name,
    organisation: row.organisation,
    email: row.email,
    phone: row.phone ?? '',
    message: row.message,
    consent: row.consent ?? true,
    status: row.status ?? 'new',
    priority: row.priority ?? 'normal',
    created_at: row.created_at ?? ago(2),
    routed_to: row.routed_to,
    routed_to_id: row.routed_to_id,
    routed_by: row.routed_by,
    routed_at: row.routed_at,
    response_due_at: row.response_due_at,
    institution_response: row.institution_response,
    close_outcome: row.close_outcome,
    ir_notes: row.ir_notes ?? '',
    messages: row.messages ?? [],
  }));
}

// ----------------------------------------------------------------------------
// Seed notifications and activity
// ----------------------------------------------------------------------------

function seedNotifications(projects: ProjectRecord[]): NotificationRecord[] {
  const pub = projects.find((p) => p.project_ref === 'NBTE/FPB/2026/0001');
  // Deterministic ids: a reseed must overwrite the same rows in Supabase
  // instead of appending duplicates (upsert matches on primary key).
  return [
    {
      id: 'notify-seed-1', audience: 'nbte_desk_officer', title: 'New submission waiting',
      body: 'NBTE/FPTK/2026/0003 — Biogas Digester for Hostel Kitchens needs a reviewer assignment.',
      link: '/assignments', tone: 'primary', created_at: ago(0, 3), read_by: [],
    },
    {
      id: 'notify-seed-2', audience: 'review_committee', title: 'Review due in 6 days',
      body: 'NBTE/FPTK/2026/0001 — Mobile App for Agricultural Market Prices is assigned to you.',
      link: '/reviews', tone: 'warning', created_at: ago(0, 5), read_by: [],
    },
    {
      id: 'notify-seed-3', audience: 'ict_publisher', title: 'Approved, waiting on clearance',
      body: 'NBTE/FPB/2026/0002 is approved but photo clearance is still pending.',
      link: '/projects', tone: 'warning', created_at: ago(0, 7), read_by: [],
    },
    {
      id: 'notify-seed-4', audience: 'institution_desk_officer', title: 'Action needed on a submission',
      body: 'NBTE/FPB/2026/0003 was placed on hold. Read the reviewer note and resubmit.',
      link: '/projects', tone: 'warning', created_at: ago(1), read_by: [],
    },
    {
      id: 'notify-seed-5', audience: 'all', title: 'Project published',
      body: `${pub?.title ?? 'A project'} is now live on the public showcase.`,
      link: '/publications', tone: 'success', created_at: ago(2), read_by: [],
    },
  ];
}

function seedActivity(projects: ProjectRecord[]): ActivityRecord[] {
  // Deterministic ids (see seedNotifications) so reseeds stay idempotent.
  let seq = 0;
  const item = (
    actor: string, role: string, action: string, daysAgo: number, tone: ActivityRecord['tone'],
    oldValue?: string, newValue?: string,
  ): ActivityRecord => ({
    id: `activity-seed-${++seq}`, actor, role, action, old_value: oldValue, new_value: newValue,
    time: daysAgo === 0 ? 'Today' : `${daysAgo}d ago`, created_at: ago(daysAgo), tone,
  });
  const fpb1 = projects.find((p) => p.project_ref === 'NBTE/FPB/2026/0001');
  const fpb3 = projects.find((p) => p.project_ref === 'NBTE/FPB/2026/0003');
  return [
    item('Dr Fatima Bello', 'Reviewer', 'placed on hold', 1, 'warning', 'Under review', 'Hold'),
    item('Yakubu Sani', 'ICT Publisher', 'published to the showcase', 2, 'success', 'Approved', 'Published'),
    item('Hassan Adamu', 'NBTE Desk Officer', 'assigned a reviewer', 3, 'info', 'Submitted', 'Under review'),
    item(fpb1?.institution_name ?? 'Federal Polytechnic Bauchi', 'Institution', 'submitted a project', 3, 'primary'),
    item('Amina Mohammed', 'IR Officer', 'routed an enquiry', 4, 'primary'),
    item(fpb3?.institution_name ?? 'Federal Polytechnic Bauchi', 'Institution', 'updated photo clearance', 5, 'info', 'Pending', 'Yes'),
  ];
}

// ----------------------------------------------------------------------------
// Seed administration
// ----------------------------------------------------------------------------

function seedSettings(): PortalSettings {
  return {
    portalName: 'NBTE TVET Research & Innovation Portal',
    supportEmail: 'innovation@nbte.gov.ng',
    organisation: 'National Board for Technical Education',
    brandTagline: 'Research & Innovation',
    contactPhone: '+234 9 291 0000',
    contactAddress: 'Plot B, Bida Road, Garki, Abuja, FCT, Nigeria',
    academicYear: '2026',
    simulatedEmail: true,
    publicationGate: true,
    showDemoCredentials: true,
    allowSelfRegistration: false,
    requireEmailVerification: true,
    defaultRole: 'institution_desk_officer',
    reviewPassScore: 60,
    submissionOpen: true,
    maintenanceMode: false,
    itemsPerPage: 9,
    demoRibbon: true,
    defaultReviewDays: 14,
    defaultEnquiryDays: 7,
    showScoresToInstitutions: false,
  };
}

const ALL_ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'approve', 'publish'];

function buildPermissions(
  role: UserRole,
  grants: Record<string, PermissionAction[]>,
): Record<string, PermissionAction[]> {
  const matrix: Record<string, PermissionAction[]> = {};
  PERMISSION_MODULES.forEach((module) => {
    matrix[module.key] = grants[module.key] ?? (role === 'superadmin' ? ALL_ACTIONS : []);
  });
  return matrix;
}

function seedPermissions(): PermissionMatrix {
  return {
    superadmin: buildPermissions('superadmin', {}),
    nbte_desk_officer: buildPermissions('nbte_desk_officer', {
      dashboard: ['view'], institutions: ['view', 'create', 'edit'],
      projects: ['view', 'create', 'edit', 'approve'], assignments: ['view', 'edit'],
      reviews: ['view'], enquiries: ['view', 'create', 'edit'],
      categories: ['view'], request_types: ['view'], rules: ['view'],
    }),
    ir_officer: buildPermissions('ir_officer', {
      dashboard: ['view'], institutions: ['view'], projects: ['view'],
      enquiries: ['view', 'create', 'edit'], categories: ['view'],
    }),
    review_committee: buildPermissions('review_committee', {
      dashboard: ['view'], projects: ['view'], reviews: ['view', 'create', 'edit', 'approve'],
      categories: ['view'], rules: ['view'],
    }),
    ict_publisher: buildPermissions('ict_publisher', {
      dashboard: ['view'], projects: ['view'], publications: ['view', 'create', 'edit', 'publish'],
      categories: ['view'],
    }),
    institution_desk_officer: buildPermissions('institution_desk_officer', {
      dashboard: ['view'], projects: ['view', 'create', 'edit'],
      categories: ['view'], request_types: ['view'],
    }),
    industry_partner: buildPermissions('industry_partner', {
      dashboard: ['view'], publications: ['view'], enquiries: ['view', 'create'],
    }),
  };
}

function seedRequestTypes(): RequestTypeRecord[] {
  const rows: Array<[string, string, string, RequestTypeRecord['group'], number, boolean]> = [
    ['REQ-PROJ', 'Project submission', 'Submit a TVET innovation through the 39-question instrument.', 'Submission', 14, true],
    ['REQ-INST', 'Institution registration', 'Register a polytechnic, college or university for portal access.', 'Registry', 10, true],
    ['REQ-STATUS', 'Institution status change', 'Request a change of portal status, ownership or contact details.', 'Registry', 7, true],
    ['REQ-ENQ', 'Industry enquiry', 'Route a partnership or commercialisation enquiry to an institution.', 'Industry', 5, true],
    ['REQ-PUB', 'Publication request', 'Request public release of a cleared project.', 'Submission', 3, true],
    ['REQ-ACCESS', 'Access & permission request', 'Ask for a new role or additional module access.', 'Access', 2, true],
    ['REQ-CORRECT', 'Data correction', 'Correct an institution, project or user record.', 'Support', 4, false],
    ['REQ-SUPPORT', 'Technical support', 'Report a portal defect or request help using the system.', 'Support', 2, false],
  ];
  return rows.map(([code, name, description, group, sla_days, requires_approval], i) => ({
    id: `reqtype-${String(i + 1).padStart(2, '0')}`, code, name, description, group,
    sla_days, requires_approval, active: true, created_at: ago(160 - i * 6),
  }));
}

const CATEGORY_SEEDS: Array<[string, string, string, string]> = [
  ['RES', 'Research output', 'Studies, reports and evidence generated through structured research.', 'blue'],
  ['INN', 'Innovation or prototype', 'Working prototypes, devices and processes at any development stage.', 'violet'],
  ['PRD', 'Research product', 'Packaged products, kits and services ready for adoption.', 'teal'],
  ['ENV', 'Environmental Science', 'Water, waste, climate and natural resource management.', 'green'],
  ['HLT', 'Health Sciences', 'Medical devices, diagnostics and public health tools.', 'rose'],
  ['REN', 'Renewable Energy', 'Solar, wind, biomass and clean cooking technologies.', 'amber'],
  ['AGR', 'Agriculture', 'Agri-tech, post-harvest handling and extension services.', 'mint'],
  ['ICT', 'Information Technology', 'Software, data, AI and digital inclusion solutions.', 'indigo'],
];

function seedCategories(): CategoryRecord[] {
  return CATEGORY_SEEDS.map(([code, name, description, tone], i) => ({
    id: `cat-${code.toLowerCase()}`, code, name, description, tone, active: true, created_at: ago(170 - i * 5),
  }));
}

function seedRules(): RuleRecord[] {
  const rows: Array<[string, string, string, string, RuleSeverity, boolean]> = [
    ['RULE-39Q', 'All 39 questions required', 'A project cannot be submitted until every required question in the instrument is answered.', 'projects', 'critical', true],
    ['RULE-NONE', '“None” choices stand alone', 'Q16, Q21 and Q26 cannot combine their “None” choice with any other option.', 'projects', 'critical', true],
    ['RULE-10CHK', 'Ten review checks', 'Reviewers must answer all ten checks; “Not applicable” needs a reason.', 'reviews', 'critical', true],
    ['RULE-CHK17', 'Checks 1–7 block approval', 'Approved is refused when any of checks 1 to 7 is “No”.', 'reviews', 'critical', true],
    ['RULE-GATE', 'Six-point publication gate', 'Publishing requires Approved status, summary Yes, matching photo clearance, restrictions, declarations and a current approved version.', 'publications', 'critical', true],
    ['RULE-PUB4', 'Four public fields only', 'Only institution, title, summary and a cleared photo with caption are ever public.', 'publications', 'critical', true],
    ['RULE-REF', 'Reference serials never repeat', 'The next serial is the highest existing number for that institution and year plus one, including withdrawn projects.', 'projects', 'warning', true],
    ['RULE-D8', 'Approved content changes re-review', 'Editing the summary, photo, caption or restrictions after approval returns the project to Submitted.', 'publications', 'critical', true],
    ['RULE-INST', 'Institution must be approved', 'Suspended or inactive institutions cannot submit new projects.', 'institutions', 'critical', true],
    ['RULE-ENQ', 'Enquiry consent required', 'An enquiry can only be routed while the project is Published and the partner consented.', 'enquiries', 'critical', true],
    ['RULE-SLA', 'Response targets', 'Reviews default to 14 days and routed enquiries to 7 days.', 'enquiries', 'warning', true],
    ['RULE-AUDIT', 'Audit trail', 'Who, role, time and old to new values are recorded for every workflow change.', 'settings', 'info', true],
  ];
  return rows.map(([code, name, description, module, severity, enabled], i) => ({
    id: `rule-${String(i + 1).padStart(2, '0')}`, code, name, description, module, severity, enabled, created_at: ago(150 - i * 4),
  }));
}

export function createSeedState(): PortalState {
  const institutions = seedInstitutions();
  const users = seedUsers();
  const projects = seedProjects(institutions, users);
  return {
    version: DATA_VERSION,
    institutions,
    projects,
    users,
    reviews: seedReviews(projects, users),
    enquiries: seedEnquiries(projects),
    notifications: seedNotifications(projects),
    activity: seedActivity(projects),
    permissions: seedPermissions(),
    requestTypes: seedRequestTypes(),
    categories: seedCategories(),
    rules: seedRules(),
    settings: seedSettings(),
  };
}

// ----------------------------------------------------------------------------
// State container
// ----------------------------------------------------------------------------

function loadState(): PortalState {
  if (typeof localStorage === 'undefined') return createSeedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as PortalState;
    if (
      parsed &&
      parsed.version === DATA_VERSION &&
      Array.isArray(parsed.institutions) &&
      Array.isArray(parsed.projects) &&
      Array.isArray(parsed.users) &&
      Array.isArray(parsed.reviews) &&
      Array.isArray(parsed.enquiries) &&
      Array.isArray(parsed.notifications) &&
      Array.isArray(parsed.requestTypes) &&
      Array.isArray(parsed.categories) &&
      Array.isArray(parsed.rules) &&
      parsed.permissions &&
      parsed.settings
    ) {
      // Merge missing settings fields from seed so existing saved data picks up new fields
      const seed = seedSettings();
      return {
        ...parsed,
        settings: { ...seed, ...parsed.settings },
      };
    }
  } catch {
    /* fall through to seed */
  }
  return createSeedState();
}

function emptyState(): PortalState {
  return {
    version: DATA_VERSION, institutions: [], projects: [], users: [], reviews: [], enquiries: [],
    notifications: [], activity: [], permissions: seedPermissions(), requestTypes: [], categories: [],
    rules: [], settings: seedSettings(),
  };
}

// In API mode nothing is cached in localStorage: the server decides what this
// user may see, and a shared computer must not keep another user's data.
let state: PortalState = API_ENABLED ? emptyState() : loadState();
const listeners = new Set<() => void>();

// ---------------------------------------------------------------------------
// Backend bootstrap — only active when VITE_DATA_BACKEND=supabase.
// Hydrates the store from Postgres (or seeds an empty database on first run).
// Local mode never reaches this code path.
// ---------------------------------------------------------------------------
if (SUPABASE_ENABLED) {
  void initBackend(state).then((replacement) => {
    if (replacement) commit(replacement);
  });
}

function persist() {
  if (API_ENABLED || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore quota failures */
  }
}

function commit(next: PortalState) {
  const prev = state;
  state = next;
  persist();
  // Write-through to Supabase when that backend is selected (no-op otherwise).
  schedulePush(prev, next);
  listeners.forEach((l) => l());
}

// ---------------------------------------------------------------------------
// API backend — hydrate from Django, and again whenever the session changes
// (sign in, sign out, act-as). Only active when VITE_DATA_BACKEND=api.
// ---------------------------------------------------------------------------
if (API_ENABLED) {
  bindStore((next) => commit(next));
  void hydrate();
  onSessionChange(() => void hydrate());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return state;
}

export function getPortalState() {
  return state;
}

export function usePortalData(): PortalState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function activity(
  actor: string,
  role: string,
  action: string,
  tone: ActivityRecord['tone'] = 'info',
  oldValue?: string,
  newValue?: string,
  projectId?: string,
): ActivityRecord {
  return {
    id: uid(), actor, role, action, old_value: oldValue, new_value: newValue,
    project_id: projectId,
    time: 'Just now', created_at: new Date().toISOString(), tone,
  };
}

function notify(
  audience: UserRole | 'all',
  title: string,
  body: string,
  tone: NotificationRecord['tone'] = 'info',
  link?: string,
): NotificationRecord {
  return { id: uid(), audience, title, body, tone, link, created_at: new Date().toISOString(), read_by: [] };
}

// ----------------------------------------------------------------------------
// Selectors
// ----------------------------------------------------------------------------

export function getInstitution(idOrCode: string) {
  return state.institutions.find((i) => i.id === idOrCode || i.code === idOrCode);
}

export function getProject(idOrRef: string) {
  return state.projects.find((p) => p.id === idOrRef || p.project_ref === idOrRef);
}

export function getEnquiry(idOrRef: string) {
  return state.enquiries.find((e) => e.id === idOrRef || e.reference === idOrRef);
}

export function findUserByEmail(email: string) {
  return state.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
}

export function getReviewsForProject(projectId: string) {
  return state.reviews
    .filter((r) => r.project_id === projectId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function projectsForInstitution(institutionId: string) {
  return state.projects.filter((p) => p.institution_id === institutionId);
}

export function nextProjectRef(institutionId: string, year = new Date().getFullYear()) {
  const inst = getInstitution(institutionId) ?? state.institutions[0];
  return makeProjectRef(inst.code, year, nextSerial(state.projects, inst.code, year));
}

export function nextEnquiryRef(year = new Date().getFullYear()) {
  const prefix = `ENQ-${year}-`;
  const highest = state.enquiries.reduce((max, enquiry) => {
    if (!enquiry.reference.startsWith(prefix)) return max;
    const serial = Number(enquiry.reference.slice(prefix.length));
    return Number.isFinite(serial) ? Math.max(max, serial) : max;
  }, 0);
  return `${prefix}${String(highest + 1).padStart(4, '0')}`;
}

export function institutionCanSubmit(institutionId: string): { ok: boolean; reason: string } {
  const inst = getInstitution(institutionId);
  if (!inst) return { ok: false, reason: 'Institution not found.' };
  if (inst.status === 'suspended') {
    return { ok: false, reason: inst.status_reason ? `Suspended: ${inst.status_reason}` : 'The institution is suspended.' };
  }
  if (inst.status !== 'approved_for_submission') {
    return { ok: false, reason: 'The institution is not approved for submission.' };
  }
  return { ok: true, reason: 'Approved for submission.' };
}

export function validateProject(project: ProjectRecord): ValidationIssue[] {
  return validateAnswers(project.answers, project.declarations);
}

// ----------------------------------------------------------------------------
// Institution actions
// ----------------------------------------------------------------------------

export interface InstitutionInput {
  code: string;
  name: string;
  state: string;
  zone: string;
  category: string;
  ownership: string;
  status: InstitutionStatus;
  portal_enabled?: boolean;
  status_reason?: string;
  hub_status?: InstitutionRecord['hub_status'];
  hub_support?: string;
  desk_officer_name?: string;
  desk_officer_designation?: string;
  desk_officer_email?: string;
  desk_officer_phone?: string;
}

function addInstitutionLocal(input: InstitutionInput) {
  const code = input.code.trim().toUpperCase();
  if (state.institutions.some((i) => i.code === code)) {
    throw new Error(`An institution with code ${code} already exists.`);
  }
  const record: InstitutionRecord = {
    id: uid(),
    code,
    name: input.name,
    state: input.state,
    zone: input.zone,
    category: input.category,
    ownership: input.ownership,
    status: input.status,
    portal_enabled: input.portal_enabled ?? input.status === 'approved_for_submission',
    status_reason: input.status_reason,
    hub_status: input.hub_status ?? 'not participating',
    hub_support: input.hub_support,
    desk_officer_name: input.desk_officer_name ?? 'Desk officer',
    desk_officer_designation: input.desk_officer_designation ?? 'Desk Officer',
    desk_officer_email: input.desk_officer_email ?? '',
    desk_officer_phone: input.desk_officer_phone ?? '',
    created_at: new Date().toISOString(),
  };
  commit({
    ...state,
    institutions: [record, ...state.institutions],
    activity: [activity(record.name, 'NBTE Desk', 'registered a new institution', 'primary'), ...state.activity].slice(0, 60),
  });
  return record;
}

function updateInstitutionLocal(id: string, patch: Partial<InstitutionInput>) {
  const before = state.institutions.find((i) => i.id === id);
  commit({
    ...state,
    institutions: state.institutions.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    activity: before && patch.status && patch.status !== before.status
      ? [activity(before.name, 'NBTE Desk', 'changed portal status', patch.status === 'suspended' ? 'warning' : 'success', before.status, patch.status), ...state.activity].slice(0, 60)
      : state.activity,
  });
}

function deleteInstitutionLocal(id: string) {
  const inst = state.institutions.find((i) => i.id === id);
  commit({
    ...state,
    institutions: state.institutions.filter((i) => i.id !== id),
    activity: inst ? [activity(inst.name, 'NBTE Desk', 'removed the institution from the registry', 'warning'), ...state.activity].slice(0, 60) : state.activity,
  });
}

// ----------------------------------------------------------------------------
// Project actions
// ----------------------------------------------------------------------------

export interface ProjectInput {
  institution_id: string;
  title: string;
  category: string;
  project_type: string;
  summary: string;
  answers: Record<string, string>;
  photo_caption?: string;
  photo_url?: string;
  has_photo?: boolean;
  declarations?: boolean[];
  restrictions?: string;
  clearance_reference?: string;
  authorising_officer?: string;
  authorising_designation?: string;
  documents?: SupportingDoc[];
  status?: ProjectStatus;
  submit?: boolean;
}

function addProjectLocal(input: ProjectInput): ProjectRecord {
  const inst = getInstitution(input.institution_id) ?? state.institutions[0];
  const now = new Date().toISOString();
  const hasPhoto = input.has_photo ?? Boolean(input.photo_url);
  const submit = input.submit ?? false;
  const status: ProjectStatus = input.status ?? (submit ? 'submitted' : 'draft');

  if (submit) {
    const permission = institutionCanSubmit(inst.id);
    if (!permission.ok) throw new Error(permission.reason);
    if (!state.settings.submissionOpen) throw new Error('Submissions are closed by NBTE.');
  }

  const answers = { ...input.answers };
  if (submit) answers.q39 = new Date().toISOString().slice(0, 10);
  const declarations = input.declarations ?? [false, false, false];
  const photoClearance: PhotoClearance = hasPhoto
    ? answers.q33 === 'Yes'
      ? 'yes'
      : answers.q33 === 'No'
        ? 'no'
        : 'pending'
    : 'no_photo';
  const summaryClearance: SummaryClearance =
    answers.q32 === 'Yes' ? 'yes' : answers.q32 === 'No' ? 'no' : 'pending';

  const project: ProjectRecord = {
    id: uid(),
    project_ref: submit ? nextProjectRef(inst.id) : '',
    institution_id: inst.id,
    institution_name: inst.name,
    title: input.title.trim(),
    category: input.category,
    project_type: input.project_type,
    status,
    summary: input.summary,
    summary_clearance: summaryClearance,
    photo_clearance: photoClearance,
    has_photo: hasPhoto,
    photo_url: input.photo_url ?? '',
    photo_caption: input.photo_caption ?? '',
    restrictions: input.restrictions ?? '',
    declarations,
    clearance_reference: input.clearance_reference ?? '',
    authorising_officer: input.authorising_officer ?? '',
    authorising_designation: input.authorising_designation ?? '',
    documents: input.documents ?? [],
    answers,
    summary_version: 1,
    photo_version: hasPhoto ? 1 : 0,
    caption_version: hasPhoto ? 1 : 0,
    restrictions_version: 1,
    approved_snapshot: null,
    submitted_at: submit ? now : undefined,
    created_at: now,
    updated_at: now,
  };

  if (submit) {
    const errors = validateProject(project);
    if (errors.length) throw new Error(errors.map((e) => e.message).join(' '));
  }

  commit({
    ...state,
    projects: [project, ...state.projects],
    notifications: submit
      ? [
          notify('nbte_desk_officer', 'New project submitted', `${project.project_ref} — ${project.title} is waiting for a reviewer.`, 'primary', '/assignments'),
          ...state.notifications,
        ].slice(0, 60)
      : state.notifications,
    activity: [
      activity(inst.name, 'Institution', submit ? `submitted “${project.title}”` : `saved a draft “${project.title}”`, submit ? 'primary' : 'info', undefined, undefined, project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return project;
}

function updateProjectLocal(id: string, patch: Partial<ProjectRecord>) {
  commit({
    ...state,
    projects: state.projects.map((p) =>
      p.id === id ? { ...p, ...patch, updated_at: new Date().toISOString() } : p,
    ),
  });
}

/**
 * Edit public content. Approved projects return to Submitted so the new
 * version is reviewed (D8); published projects are locked.
 */
function updateProjectContentLocal(
  id: string,
  patch: Partial<ProjectRecord>,
  actor = 'Institution',
): ProjectRecord {
  const project = getProject(id);
  if (!project) throw new Error('Project not found.');
  if (project.status === 'published') {
    throw new Error('Published projects are locked. Ask NBTE to unpublish before editing.');
  }
  if (!['draft', 'hold', 'submitted', 'approved', 'under_review', 'rejected'].includes(project.status)) {
    throw new Error('This project cannot be edited in its current status.');
  }

  const next: ProjectRecord = { ...project, ...patch, updated_at: new Date().toISOString() };
  const changes: string[] = [];

  if (patch.summary !== undefined && patch.summary !== project.summary) {
    next.summary_version = project.summary_version + 1;
    changes.push('summary');
  }
  if (patch.photo_url !== undefined && patch.photo_url !== project.photo_url) {
    next.photo_version = project.photo_version + 1;
    changes.push('photo');
  }
  if (patch.has_photo !== undefined && patch.has_photo !== project.has_photo) {
    next.photo_version = Math.max(1, next.photo_version + 1);
    next.photo_clearance = patch.has_photo ? 'pending' : 'no_photo';
    changes.push('photo');
  }
  if (patch.photo_caption !== undefined && patch.photo_caption !== project.photo_caption) {
    next.caption_version = project.caption_version + 1;
    changes.push('caption');
  }
  if (patch.restrictions !== undefined && patch.restrictions !== project.restrictions) {
    next.restrictions_version = project.restrictions_version + 1;
    changes.push('restrictions');
  }

  const publicChange = changes.some((c) => ['summary', 'photo', 'caption', 'restrictions'].includes(c));
  if (project.status === 'approved' && publicChange) {
    next.status = 'submitted';
    next.approved_snapshot = null;
    next.summary_clearance = next.summary_clearance === 'no' ? 'no' : 'pending';
  }
  if (project.status === 'submitted' && publicChange) {
    next.summary_clearance = 'pending';
  }

  commit({
    ...state,
    projects: state.projects.map((p) => (p.id === id ? next : p)),
    notifications:
      project.status === 'approved' && publicChange
        ? [
            notify('nbte_desk_officer', 'Approved project changed', `${next.project_ref} returned to Submitted after a change to ${changes.join(', ')}.`, 'warning', '/assignments'),
            ...state.notifications,
          ].slice(0, 60)
        : state.notifications,
    activity: [
      activity(actor, 'Institution', publicChange ? `edited ${changes.join(', ')}` : 'edited project details', publicChange ? 'warning' : 'info', project.status, next.status, project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return next;
}

export function setProjectStatus(id: string, status: ProjectStatus, actor?: string) {
  const project = getProject(id);
  if (!project) return;
  commit({
    ...state,
    projects: state.projects.map((p) =>
      p.id === id ? { ...p, status, updated_at: new Date().toISOString() } : p,
    ),
    activity: [
      activity(actor ?? project.project_ref, 'Portal', `moved to ${status.replace(/_/g, ' ')}`, ACTIVITY_TONE[status], project.status, status, project.id),
      ...state.activity,
    ].slice(0, 60),
  });
}

function submitProjectLocal(id: string, actor = 'Institution'): ProjectRecord {
  const project = getProject(id);
  if (!project) throw new Error('Project not found.');
  const permission = institutionCanSubmit(project.institution_id);
  if (!permission.ok) throw new Error(permission.reason);
  if (!state.settings.submissionOpen) throw new Error('Submissions are closed by NBTE.');

  const transition = canTransition(project.status, 'submitted', {
    role: 'institution_desk_officer',
    institutionApproved: permission.ok,
  });
  if (!transition.allowed) throw new Error(transition.message);

  const errors = validateProject(project);
  if (errors.length) throw new Error(errors.map((e) => e.message).join(' '));

  const now = new Date().toISOString();
  const ref = project.project_ref || nextProjectRef(project.institution_id);
  const next: ProjectRecord = {
    ...project,
    project_ref: ref,
    status: 'submitted',
    submitted_at: now,
    updated_at: now,
    answers: { ...project.answers, q39: now.slice(0, 10) },
  };
  commit({
    ...state,
    projects: state.projects.map((p) => (p.id === id ? next : p)),
    notifications: [
      notify('nbte_desk_officer', 'New project submitted', `${ref} — ${project.title} is waiting for a reviewer.`, 'primary', '/assignments'),
      ...state.notifications,
    ].slice(0, 60),
    activity: [
      activity(actor, 'Institution', 'submitted a project', 'primary', project.status, 'submitted', project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return next;
}

function resubmitProjectLocal(id: string, actor = 'Institution'): ProjectRecord {
  const project = getProject(id);
  if (!project) throw new Error('Project not found.');
  const transition = canTransition(project.status, 'under_review', { role: 'institution_desk_officer' });
  if (!transition.allowed) throw new Error(transition.message);
  const errors = validateProject(project);
  if (errors.length) throw new Error(errors.map((e) => e.message).join(' '));

  const next: ProjectRecord = {
    ...project,
    status: 'under_review',
    hold_note: undefined,
    action_owner: undefined,
    hold_due_at: undefined,
    summary_clearance: project.summary_clearance === 'no' ? 'no' : 'pending',
    updated_at: new Date().toISOString(),
  };
  commit({
    ...state,
    projects: state.projects.map((p) => (p.id === id ? next : p)),
    notifications: [
      notify('review_committee', 'Project resubmitted', `${next.project_ref} has been resubmitted and returns to your queue.`, 'warning', '/reviews'),
      ...state.notifications,
    ].slice(0, 60),
    activity: [
      activity(actor, 'Institution', 'resubmitted a project after Hold', 'primary', 'Hold', 'Under review', project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return next;
}

function withdrawProjectLocal(id: string, reason: string, actor = 'Institution'): ProjectRecord {
  const project = getProject(id);
  if (!project) throw new Error('Project not found.');
  const transition = canTransition(project.status, 'withdrawn', { role: 'institution_desk_officer' });
  if (!transition.allowed) throw new Error(transition.message);
  if (!reason.trim()) throw new Error('A reason is required to withdraw.');
  const next: ProjectRecord = {
    ...project,
    status: 'withdrawn',
    withdraw_reason: reason,
    updated_at: new Date().toISOString(),
  };
  commit({
    ...state,
    projects: state.projects.map((p) => (p.id === id ? next : p)),
    activity: [
      activity(actor, 'Institution', `withdrew the project: ${reason}`, 'warning', project.status, 'withdrawn', project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return next;
}

function assignReviewerLocal(
  id: string,
  reviewerUserId: string,
  dueAt: string,
  actor = 'NBTE Desk Officer',
): ProjectRecord {
  const project = getProject(id);
  if (!project) throw new Error('Project not found.');
  const reviewer = state.users.find((u) => u.id === reviewerUserId);
  if (!reviewer || reviewer.role !== 'review_committee') throw new Error('Choose an active committee reviewer.');

  const submittedReview = state.reviews.some((r) => r.project_id === id && r.round >= 1);
  if (project.status !== 'submitted' && project.status !== 'under_review') {
    throw new Error('Only Submitted projects can be assigned.');
  }
  if (project.status === 'under_review' && submittedReview) {
    throw new Error('Reassignment is not allowed after a review has been submitted.');
  }

  const next: ProjectRecord = {
    ...project,
    status: 'under_review',
    assigned_reviewer_id: reviewer.id,
    assigned_reviewer_name: reviewer.full_name,
    assigned_at: new Date().toISOString(),
    review_due_at: dueAt,
    updated_at: new Date().toISOString(),
  };
  commit({
    ...state,
    projects: state.projects.map((p) => (p.id === id ? next : p)),
    notifications: [
      notify('review_committee', 'Project assigned', `${next.project_ref} — ${next.title} is due ${dueAt}.`, 'warning', `/reviews/${next.id}`),
      ...state.notifications,
    ].slice(0, 60),
    activity: [
      activity(actor, 'NBTE Desk', `assigned ${reviewer.full_name}`, 'info', project.status, 'under_review', project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return next;
}

export interface ReviewInput {
  project_id: string;
  reviewer_id: string;
  reviewer: string;
  checks: Record<string, ReviewCheckState>;
  scores: Record<string, number>;
  decision: Decision;
  reason_codes: string[];
  note: string;
  action_owner?: string;
  due_at?: string;
  conflict: boolean;
  chair?: string;
  departmental_auth?: string;
}

function submitReviewLocal(input: ReviewInput): ReviewRecord {
  const project = getProject(input.project_id);
  if (!project) throw new Error('Project not found.');
  if (project.status !== 'under_review' && project.status !== 'hold') {
    throw new Error('A review can only be recorded while the project is under review.');
  }

  const draft = {
    checks: input.checks,
    scores: input.scores,
    decision: input.decision,
    reason_codes: input.reason_codes,
    note: input.note,
    action_owner: input.action_owner,
    due_at: input.due_at,
    conflict: input.conflict,
  };
  const validation = validateReview(draft);
  if (!validation.ok) throw new Error(validation.errors.join(' '));

  const total = calculateScore(input.scores);
  const grade = gradeForTotal(total);
  const versionsSeen: VersionSnapshot = {
    summary_version: project.summary_version,
    photo_version: project.photo_version,
    caption_version: project.caption_version,
    restrictions_version: project.restrictions_version,
    photo_present: project.has_photo,
  };

  const round = state.reviews.filter((r) => r.project_id === project.id).length + 1;
  const review: ReviewRecord = {
    id: uid(),
    project_id: project.id,
    project_ref: project.project_ref,
    reviewer_id: input.reviewer_id,
    reviewer: input.reviewer,
    round,
    checks: input.checks,
    scores: input.scores,
    total,
    grade,
    decision: input.decision,
    reason_codes: input.reason_codes,
    note: input.note,
    action_owner: input.action_owner,
    due_at: input.due_at,
    conflict: input.conflict,
    chair: input.chair,
    departmental_auth: input.departmental_auth,
    versions_seen: versionsSeen,
    created_at: new Date().toISOString(),
  };

  const status = nextStatusForDecision(input.decision);
  const next: ProjectRecord = {
    ...project,
    status,
    score: total,
    grade,
    updated_at: new Date().toISOString(),
  };

  if (input.decision === 'approved') {
    next.approved_snapshot = versionsSeen;
    next.hold_note = undefined;
    next.action_owner = undefined;
    next.hold_due_at = undefined;
  } else {
    next.hold_note = input.note;
    next.action_owner = input.action_owner;
    next.hold_due_at = input.due_at;
    next.approved_snapshot = null;
  }

  const notifications: NotificationRecord[] = [];
  if (input.decision === 'approved') {
    notifications.push(notify('ict_publisher', 'Project approved', `${project.project_ref} passed review and is waiting at the publication gate.`, 'success', `/publications/${project.id}`));
    notifications.push(notify('institution_desk_officer', 'Project approved', `${project.project_ref} was approved by the committee. It is not public until the gate passes.`, 'success', `/projects/${project.id}`));
  } else {
    notifications.push(notify('institution_desk_officer', input.decision === 'hold' ? 'Action needed: project on Hold' : 'Project rejected', `${project.project_ref} — ${input.note}`, 'warning', `/projects/${project.id}`));
  }

  commit({
    ...state,
    reviews: [review, ...state.reviews],
    projects: state.projects.map((p) => (p.id === project.id ? next : p)),
    notifications: [...notifications, ...state.notifications].slice(0, 60),
    activity: [
      activity(input.reviewer, 'Reviewer', `recorded a decision: ${input.decision}`, input.decision === 'approved' ? 'success' : 'warning', project.status, status, project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return review;
}

function publishProjectLocal(id: string, actor = 'ICT Publisher'): ProjectRecord {
  const project = getProject(id);
  if (!project) throw new Error('Project not found.');
  if (!state.settings.publicationGate) throw new Error('The publication gate is switched off in settings.');
  const gate = evaluateGate(project);
  if (!gate.ok) throw new Error(gate.reasons.join(' '));

  const next: ProjectRecord = {
    ...project,
    status: 'published',
    public_slug: project.public_slug ?? randomSlug(),
    published_at: new Date().toISOString(),
    unpublish_reason: undefined,
    updated_at: new Date().toISOString(),
  };
  commit({
    ...state,
    projects: state.projects.map((p) => (p.id === id ? next : p)),
    notifications: [
      notify('institution_desk_officer', 'Project published', `${project.project_ref} is now live on the public showcase.`, 'success', '/publications'),
      notify('all', 'New project on the showcase', `${project.title} — ${project.institution_name}`, 'success', '/publications'),
      ...state.notifications,
    ].slice(0, 60),
    activity: [
      activity(actor, 'ICT Publisher', 'published to the showcase', 'success', 'Approved', 'Published', project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return next;
}

function requestClearanceUpdateLocal(id: string, message: string, actor = 'ICT Publisher'): ProjectRecord {
  const project = getProject(id);
  if (!project) throw new Error('Project not found.');
  if (!['approved', 'published'].includes(project.status)) {
    throw new Error('A clearance update can only be requested for an approved or published project.');
  }
  const note = message.trim() || 'Please review the outstanding clearance items so this project can be released.';
  commit({
    ...state,
    notifications: [
      notify(
        'institution_desk_officer',
        'Clearance update requested',
        `${project.project_ref}: ${note}`,
        'warning',
        `/projects/${project.id}`,
      ),
      ...state.notifications,
    ].slice(0, 60),
    activity: [
      activity(actor, 'ICT Publisher', `requested a clearance update: ${note}`, 'warning', undefined, undefined, project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return project;
}

function unpublishProjectLocal(id: string, reason: string, actor = 'ICT Publisher'): ProjectRecord {  const project = getProject(id);
  if (!project) throw new Error('Project not found.');
  if (project.status !== 'published') throw new Error('Only a published project can be unpublished.');
  if (!reason.trim()) throw new Error('A reason is required to unpublish.');
  const next: ProjectRecord = {
    ...project,
    status: 'approved',
    unpublish_reason: reason,
    updated_at: new Date().toISOString(),
  };
  commit({
    ...state,
    projects: state.projects.map((p) => (p.id === id ? next : p)),
    notifications: [
      notify('institution_desk_officer', 'Project unpublished', `${project.project_ref} was removed from the showcase: ${reason}`, 'warning', `/projects/${project.id}`),
      ...state.notifications,
    ].slice(0, 60),
    activity: [
      activity(actor, 'ICT Publisher', `unpublished: ${reason}`, 'warning', 'Published', 'Approved', project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return next;
}

export interface ClearanceInput {
  summary_clearance?: SummaryClearance;
  photo_clearance?: PhotoClearance;
  restrictions?: string;
  clearance_reference?: string;
  authorising_officer?: string;
  authorising_designation?: string;
  has_photo?: boolean;
  photo_url?: string;
  photo_caption?: string;
}

function updateClearancesLocal(id: string, patch: ClearanceInput, actor = 'Institution'): ProjectRecord {
  const project = getProject(id);
  if (!project) throw new Error('Project not found.');
  if (project.status === 'published') {
    // Withdrawing clearance automatically unpublishes (D8).
    const withdrawing =
      (patch.summary_clearance && patch.summary_clearance !== 'yes') ||
      (patch.photo_clearance && patch.photo_clearance !== 'yes');
    if (!withdrawing) throw new Error('Published projects are locked. Ask NBTE to unpublish first.');
  }

  const next: ProjectRecord = {
    ...project,
    ...patch,
    summary_clearance: patch.summary_clearance ?? project.summary_clearance,
    photo_clearance: patch.photo_clearance ?? project.photo_clearance,
    updated_at: new Date().toISOString(),
  };
  next.answers = {
    ...project.answers,
    q32: next.summary_clearance === 'yes' ? 'Yes' : next.summary_clearance === 'no' ? 'No' : 'Pending',
    q33: next.photo_clearance === 'yes' ? 'Yes' : next.photo_clearance === 'no' ? 'No' : next.photo_clearance === 'no_photo' ? 'No photo' : 'Pending',
    ...(patch.restrictions !== undefined ? { q34: patch.restrictions } : {}),
  };

  const wasPublished = project.status === 'published';
  const clearanceWithdrawn = wasPublished &&
    ((project.summary_clearance === 'yes' && next.summary_clearance !== 'yes') ||
      (project.has_photo && project.photo_clearance === 'yes' && next.photo_clearance !== 'yes'));

  if (clearanceWithdrawn) {
    next.status = 'approved';
    next.published_at = undefined;
    next.unpublish_reason = 'Clearance withdrawn by the institution.';
  }

  const restrictionsChanged = patch.restrictions !== undefined && patch.restrictions !== project.restrictions;
  if (restrictionsChanged) {
    next.restrictions_version = project.restrictions_version + 1;
    if (project.status === 'approved') {
      next.status = 'submitted';
      next.approved_snapshot = null;
    }
  }

  const notifications = clearanceWithdrawn
    ? [notify('ict_publisher', 'Clearance withdrawn', `${project.project_ref} was automatically unpublished because a clearance was withdrawn.`, 'warning', `/publications/${project.id}`)]
    : [];

  commit({
    ...state,
    projects: state.projects.map((p) => (p.id === id ? next : p)),
    notifications: [...notifications, ...state.notifications].slice(0, 60),
    activity: [
      activity(actor, 'Institution', clearanceWithdrawn ? 'withdrew a clearance; project unpublished' : 'updated clearance details', clearanceWithdrawn ? 'warning' : 'info', project.status, next.status, project.id),
      ...state.activity,
    ].slice(0, 60),
  });
  return next;
}

function deleteProjectLocal(id: string) {
  const project = getProject(id);
  if (!project) return;
  commit({
    ...state,
    projects: state.projects.filter((p) => p.id !== id),
    reviews: state.reviews.filter((r) => r.project_id !== id),
    notifications: state.notifications,
    activity: project
      ? [activity(project.project_ref, 'Administrator', 'deleted the project record', 'warning'), ...state.activity].slice(0, 60)
      : state.activity,
  });
}

// ----------------------------------------------------------------------------
// Enquiry actions
// ----------------------------------------------------------------------------

export interface EnquiryInput {
  project_id?: string;
  partner_name: string;
  organisation: string;
  email: string;
  phone?: string;
  /** Reason category: Partnership, Improvement, Funding, Buying, Research, Collaboration, Other. */
  reason: string;
  reason_other?: string;
  message: string;
  consent: boolean;
  priority?: 'low' | 'normal' | 'high';
}

function addEnquiryLocal(input: EnquiryInput): EnquiryRecord {
  const project = input.project_id ? getProject(input.project_id) : undefined;
  const reference = nextEnquiryRef();
  const enquiry: EnquiryRecord = {
    id: uid(),
    reference,
    project_id: project?.id,
    project_ref: project?.project_ref,
    project_title: project?.title,
    partner_name: input.partner_name.trim(),
    organisation: input.organisation.trim(),
    email: input.email.trim(),
    phone: input.phone?.trim() ?? '',
    reason: input.reason.trim(),
    reason_other: input.reason_other?.trim() || undefined,
    message: input.message.trim(),
    consent: input.consent,
    status: 'new',
    priority: input.priority ?? 'normal',
    created_at: new Date().toISOString(),
    ir_notes: '',
    messages: [],
  };
  commit({
    ...state,
    enquiries: [enquiry, ...state.enquiries],
    notifications: [
      notify('ir_officer', 'New industry enquiry', `${reference} — ${enquiry.organisation} (${enquiry.reason}) about ${project?.title ?? 'the showcase'}.`, 'primary', `/enquiries/${enquiry.id}`),
      notify('superadmin', 'New industry enquiry', `${reference} — ${enquiry.organisation} (${enquiry.reason}) · awaiting NBTE triage.`, 'info', `/enquiries/${enquiry.id}`),
      ...state.notifications,
    ].slice(0, 60),
    activity: [
      activity(enquiry.organisation, 'Industry partner', 'submitted an enquiry', 'primary', undefined, 'new'),
      ...state.activity,
    ].slice(0, 60),
  });
  return enquiry;
}

function routeEnquiryLocal(
  id: string,
  institutionId: string,
  responseDueAt: string,
  notes = '',
  actor = 'IR Officer',
): EnquiryRecord {
  const enquiry = getEnquiry(id);
  if (!enquiry) throw new Error('Enquiry not found.');
  const project = enquiry.project_id ? getProject(enquiry.project_id) : undefined;
  const check = canRouteEnquiry(enquiry, project);
  if (!check.allowed) throw new Error(check.message);
  const institution = getInstitution(institutionId);
  if (!institution) throw new Error('Choose an institution.');

  const next: EnquiryRecord = {
    ...enquiry,
    status: 'routed',
    routed_to: institution.name,
    routed_to_id: institution.id,
    routed_by: actor,
    routed_at: new Date().toISOString(),
    response_due_at: responseDueAt,
    ir_notes: notes || enquiry.ir_notes,
    messages: [
      ...enquiry.messages,
      { author: actor, body: `Routed to ${institution.name}. Response due ${responseDueAt}.`, created_at: new Date().toISOString() },
    ],
  };
  commit({
    ...state,
    enquiries: state.enquiries.map((e) => (e.id === id ? next : e)),
    notifications: [
      notify('institution_desk_officer', 'Industry enquiry routed to you', `${enquiry.reference} — ${enquiry.organisation}. Respond by ${responseDueAt}.`, 'primary', `/enquiries/${enquiry.id}`),
      ...state.notifications,
    ].slice(0, 60),
    activity: [
      activity(actor, 'IR Officer', `routed ${enquiry.reference} to ${institution.name}`, 'primary', 'new', 'routed'),
      ...state.activity,
    ].slice(0, 60),
  });
  return next;
}

function holdEnquiryLocal(id: string, notes: string, actor = 'IR Officer'): EnquiryRecord {
  const enquiry = getEnquiry(id);
  if (!enquiry) throw new Error('Enquiry not found.');
  const next: EnquiryRecord = { ...enquiry, status: 'held', ir_notes: notes || enquiry.ir_notes };
  commit({
    ...state,
    enquiries: state.enquiries.map((e) => (e.id === id ? next : e)),
    activity: [activity(actor, 'IR Officer', `held ${enquiry.reference} for more information`, 'warning', enquiry.status, 'held'), ...state.activity].slice(0, 60),
  });
  return next;
}

function closeEnquiryLocal(id: string, outcome: string, notes = '', actor = 'IR Officer'): EnquiryRecord {
  const enquiry = getEnquiry(id);
  if (!enquiry) throw new Error('Enquiry not found.');
  if (!outcome) throw new Error('Choose a close outcome.');
  const next: EnquiryRecord = { ...enquiry, status: 'closed', close_outcome: outcome, ir_notes: notes || enquiry.ir_notes };
  commit({
    ...state,
    enquiries: state.enquiries.map((e) => (e.id === id ? next : e)),
    activity: [activity(actor, 'IR Officer', `closed ${enquiry.reference}: ${outcome}`, outcome === 'Spam or invalid' ? 'warning' : 'success', enquiry.status, 'closed'), ...state.activity].slice(0, 60),
  });
  return next;
}

function respondToEnquiryLocal(id: string, body: string, author = 'Institution'): EnquiryRecord {
  const enquiry = getEnquiry(id);
  if (!enquiry) throw new Error('Enquiry not found.');
  if (!body.trim()) throw new Error('Add the institution response.');
  const next: EnquiryRecord = {
    ...enquiry,
    status: 'responded',
    institution_response: body,
    messages: [...enquiry.messages, { author, body, created_at: new Date().toISOString() }],
  };
  commit({
    ...state,
    enquiries: state.enquiries.map((e) => (e.id === id ? next : e)),
    activity: [activity(author, 'Institution', `responded to ${enquiry.reference}`, 'success', enquiry.status, 'responded'), ...state.activity].slice(0, 60),
  });
  return next;
}

function setEnquiryStatusLocal(id: string, status: EnquiryStatus) {
  const enquiry = getEnquiry(id);
  if (!enquiry) return;
  commit({
    ...state,
    enquiries: state.enquiries.map((e) => (e.id === id ? { ...e, status } : e)),
    activity: [activity('IR Officer', 'IR Officer', `moved ${enquiry.reference} to ${status}`, 'info', enquiry.status, status), ...state.activity].slice(0, 60),
  });
}

function updateEnquiryNotesLocal(id: string, notes: string) {
  commit({
    ...state,
    enquiries: state.enquiries.map((e) => (e.id === id ? { ...e, ir_notes: notes } : e)),
  });
}

// ----------------------------------------------------------------------------
// Notifications
// ----------------------------------------------------------------------------

export function notificationsFor(role: UserRole, userId?: string): NotificationRecord[] {
  return state.notifications
    .filter((n) => n.audience === 'all' || n.audience === role)
    .map((n) => ({ ...n, read: Boolean(userId && n.read_by.includes(userId)) }) as NotificationRecord & { read: boolean })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function unreadCount(role: UserRole, userId?: string): number {
  return state.notifications.filter(
    (n) => (n.audience === 'all' || n.audience === role) && (!userId || !n.read_by.includes(userId)),
  ).length;
}

function markNotificationReadLocal(id: string, userId: string) {
  commit({
    ...state,
    notifications: state.notifications.map((n) =>
      n.id === id && !n.read_by.includes(userId) ? { ...n, read_by: [...n.read_by, userId] } : n,
    ),
  });
}

function markAllNotificationsReadLocal(role: UserRole, userId: string) {
  commit({
    ...state,
    notifications: state.notifications.map((n) =>
      (n.audience === 'all' || n.audience === role) && !n.read_by.includes(userId)
        ? { ...n, read_by: [...n.read_by, userId] }
        : n,
    ),
  });
}

// ----------------------------------------------------------------------------
// User actions
// ----------------------------------------------------------------------------

export interface UserInput {
  email: string;
  full_name: string;
  role: UserRole;
  institution_id?: string;
  status?: 'active' | 'inactive';
  password?: string;
  organisation?: string;
  phone?: string;
}

function addUserLocal(input: UserInput) {
  const email = input.email.trim().toLowerCase();
  if (state.users.some((u) => u.email.toLowerCase() === email)) {
    throw new Error('A user with that email already exists.');
  }
  const user: UserRecord = {
    id: uid(),
    email,
    full_name: input.full_name.trim(),
    role: input.role,
    institution_id: input.institution_id,
    status: input.status ?? 'active',
    password: input.password || 'password123',
    created_at: new Date().toISOString(),
    ...(input.organisation ? { organisation: input.organisation } : {}),
    ...(input.phone ? { phone: input.phone } : {}),
  };
  commit({
    ...state,
    users: [user, ...state.users],
    activity: [activity(user.full_name, 'Administrator', 'was added as a portal user', 'primary'), ...state.activity].slice(0, 60),
  });
  return user;
}

function updateUserLocal(id: string, patch: Partial<UserInput>) {
  commit({ ...state, users: state.users.map((u) => (u.id === id ? { ...u, ...patch } : u)) });
}

// ----------------------------------------------------------------------------
// Industry registration — one account per industry (for now)
// ----------------------------------------------------------------------------

export interface IndustryRegistrationInput {
  accountType: 'organisation' | 'personal';
  /** Company/organisation name, or the personal trading name. */
  organisation: string;
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}

/**
 * Register a new industry partner. Enforces the MVP rule of exactly ONE
 * account per industry: the organisation name is matched case-insensitively
 * against both the stored organisation and the display name of every existing
 * active partner (seeded partners carry their company name in full_name).
 */
export function registerIndustryPartner(input: IndustryRegistrationInput): UserRecord {
  const email = input.email.trim().toLowerCase();
  const organisation = input.organisation.trim();

  if (!organisation) throw new Error('Organisation or trading name is required.');
  if (!input.fullName.trim()) throw new Error('Your name is required.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address.');
  if (input.password.length < 6) throw new Error('Password must be at least 6 characters.');

  if (state.users.some((u) => u.email.toLowerCase() === email)) {
    throw new Error('An account with that email already exists. Sign in instead.');
  }

  const norm = (s: string) => s.trim().toLowerCase();
  const orgTaken = state.users.some(
    (u) =>
      u.status === 'active' &&
      u.role === 'industry_partner' &&
      (norm(u.organisation ?? '') === norm(organisation) || norm(u.full_name) === norm(organisation)),
  );
  if (orgTaken) {
    throw new Error(
      `An account for "${organisation}" already exists. NBTE allows one user per industry for now — contact the administrator if you need access.`,
    );
  }

  const user: UserRecord = {
    id: uid(),
    email,
    full_name: input.fullName.trim(),
    role: 'industry_partner',
    status: 'active',
    password: input.password,
    created_at: new Date().toISOString(),
    organisation,
    phone: input.phone?.trim() || undefined,
    account_type: input.accountType,
  };

  commit({
    ...state,
    users: [user, ...state.users],
    activity: [
      activity(user.full_name, 'Industry partner', `registered the account for ${organisation}`, 'primary'),
      ...state.activity,
    ].slice(0, 60),
  });
  return user;
}

function deleteUserLocal(id: string) {
  commit({ ...state, users: state.users.filter((u) => u.id !== id) });
}

// ----------------------------------------------------------------------------
// Settings, permissions and administration
// ----------------------------------------------------------------------------

function updateSettingsLocal(patch: Partial<PortalSettings>) {
  commit({ ...state, settings: { ...state.settings, ...patch } });
}

export function hasPermission(role: UserRole, module: string, action: PermissionAction): boolean {
  if (role === 'superadmin') return true;
  return state.permissions[role]?.[module]?.includes(action) ?? false;
}

function togglePermissionLocal(role: UserRole, module: string, action: PermissionAction): PermissionMatrix {
  if (role === 'superadmin') return state.permissions;
  const current = state.permissions[role]?.[module] ?? [];
  const nextActions = current.includes(action) ? current.filter((a) => a !== action) : [...current, action];
  const permissions: PermissionMatrix = { ...state.permissions, [role]: { ...state.permissions[role], [module]: nextActions } };
  commit({ ...state, permissions });
  return permissions;
}

function setRolePermissionsLocal(role: UserRole, module: string, actions: PermissionAction[]): PermissionMatrix {
  if (role === 'superadmin') return state.permissions;
  const permissions: PermissionMatrix = { ...state.permissions, [role]: { ...state.permissions[role], [module]: actions } };
  commit({ ...state, permissions });
  return permissions;
}

function resetPermissionsLocal() {
  commit({ ...state, permissions: seedPermissions() });
}

export type RequestTypeInput = Omit<RequestTypeRecord, 'id' | 'created_at'>;

function addRequestTypeLocal(input: RequestTypeInput) {
  const code = input.code.trim().toUpperCase();
  if (state.requestTypes.some((r) => r.code === code)) throw new Error(`A request type with code ${code} already exists.`);
  const record: RequestTypeRecord = { ...input, code, id: uid(), created_at: new Date().toISOString() };
  commit({ ...state, requestTypes: [record, ...state.requestTypes], activity: [activity(record.name, 'Administrator', 'request type created', 'primary'), ...state.activity].slice(0, 60) });
  return record;
}

function updateRequestTypeLocal(id: string, patch: Partial<RequestTypeInput>) {
  commit({ ...state, requestTypes: state.requestTypes.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
}

function deleteRequestTypeLocal(id: string) {
  commit({ ...state, requestTypes: state.requestTypes.filter((r) => r.id !== id) });
}

function toggleRequestTypeLocal(id: string) {
  commit({ ...state, requestTypes: state.requestTypes.map((r) => (r.id === id ? { ...r, active: !r.active } : r)) });
}

export type CategoryInput = Omit<CategoryRecord, 'id' | 'created_at'>;

export function categoryUsage(name: string): number {
  return state.projects.filter((p) => p.category === name).length;
}

function addCategoryLocal(input: CategoryInput) {
  const code = input.code.trim().toUpperCase();
  if (state.categories.some((c) => c.code === code)) throw new Error(`A category with code ${code} already exists.`);
  const record: CategoryRecord = { ...input, code, id: uid(), created_at: new Date().toISOString() };
  commit({ ...state, categories: [record, ...state.categories], activity: [activity(record.name, 'Administrator', 'project category created', 'primary'), ...state.activity].slice(0, 60) });
  return record;
}

function updateCategoryLocal(id: string, patch: Partial<CategoryInput>) {
  commit({ ...state, categories: state.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
}

function deleteCategoryLocal(id: string) {
  commit({ ...state, categories: state.categories.filter((c) => c.id !== id) });
}

function toggleCategoryLocal(id: string) {
  commit({ ...state, categories: state.categories.map((c) => (c.id === id ? { ...c, active: !c.active } : c)) });
}

export type RuleInput = Omit<RuleRecord, 'id' | 'created_at'>;

function addRuleLocal(input: RuleInput) {
  const code = input.code.trim().toUpperCase();
  if (state.rules.some((r) => r.code === code)) throw new Error(`A rule with code ${code} already exists.`);
  const record: RuleRecord = { ...input, code, id: uid(), created_at: new Date().toISOString() };
  commit({ ...state, rules: [record, ...state.rules], activity: [activity(record.name, 'Administrator', 'business rule created', 'primary'), ...state.activity].slice(0, 60) });
  return record;
}

function updateRuleLocal(id: string, patch: Partial<RuleInput>) {
  commit({ ...state, rules: state.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
}

function deleteRuleLocal(id: string) {
  commit({ ...state, rules: state.rules.filter((r) => r.id !== id) });
}

function toggleRuleLocal(id: string) {
  commit({ ...state, rules: state.rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)) });
}

export function resetAllData() {
  if (API_ENABLED) {
    // The live database is never reset from the browser; just reload it.
    scheduleHydrate(0);
    return;
  }
  commit(createSeedState());
}

// ----------------------------------------------------------------------------
// Export / import
// ----------------------------------------------------------------------------

export type ExportTable =
  | 'institutions'
  | 'projects'
  | 'users'
  | 'reviews'
  | 'enquiries'
  | 'categories'
  | 'requestTypes'
  | 'rules';

export function exportRows(table: ExportTable) {
  switch (table) {
    case 'institutions':
      return state.institutions.map(({ id, ...rest }) => rest);
    case 'projects':
      return state.projects.map((p) => ({
        project_ref: p.project_ref || 'Draft',
        title: p.title,
        institution: p.institution_name,
        category: p.category,
        status: p.status,
        summary_clearance: p.summary_clearance,
        photo_clearance: p.photo_clearance,
        restrictions: p.restrictions,
        declarations: p.declarations.filter(Boolean).length,
        reviewer: p.assigned_reviewer_name ?? '',
        score: p.score ?? '',
        grade: p.grade ?? '',
        submitted_at: p.submitted_at ?? '',
      }));
    case 'users':
      return state.users.map(({ password, ...rest }) => rest);
    case 'reviews':
      return state.reviews.map((r) => ({
        project_ref: r.project_ref,
        reviewer: r.reviewer,
        round: r.round,
        decision: r.decision,
        total: r.total,
        grade: r.grade ?? '',
        reason_codes: r.reason_codes.join('; '),
        note: r.note,
        created_at: r.created_at,
      }));
    case 'enquiries':
      return state.enquiries.map((e) => ({
        reference: e.reference,
        organisation: e.organisation,
        partner: e.partner_name,
        email: e.email,
        project_ref: e.project_ref ?? '',
        status: e.status,
        consent: e.consent,
        routed_to: e.routed_to ?? '',
        routed_at: e.routed_at ?? '',
        close_outcome: e.close_outcome ?? '',
        created_at: e.created_at,
      }));
    case 'categories':
      return state.categories.map(({ id, ...rest }) => ({ ...rest, projects: categoryUsage(rest.name) }));
    case 'requestTypes':
      return state.requestTypes.map(({ id, ...rest }) => rest);
    case 'rules':
      return state.rules.map(({ id, ...rest }) => rest);
  }
}

export function importRows(table: string, rows: Array<Record<string, unknown>>) {
  let imported = 0;
  if (table === 'institutions') {
    const next = [...state.institutions];
    rows.forEach((row) => {
      const name = String(row.name ?? row.Name ?? '').trim();
      const code = String(row.code ?? row.Code ?? '').trim().toUpperCase();
      if (!name || !code || next.some((i) => i.code === code)) return;
      next.unshift({
        id: uid(), code, name,
        state: String(row.state ?? row.State ?? ''),
        zone: String(row.zone ?? row.Zone ?? ''),
        category: String(row.category ?? row.Category ?? ''),
        ownership: String(row.ownership ?? row.Ownership ?? ''),
        status: (String(row.status ?? 'approved_for_submission') as InstitutionStatus) || 'approved_for_submission',
        portal_enabled: true,
        hub_status: 'not participating',
        desk_officer_name: String(row.desk_officer_name ?? 'Desk officer'),
        desk_officer_designation: String(row.desk_officer_designation ?? 'Desk Officer'),
        desk_officer_email: String(row.desk_officer_email ?? ''),
        desk_officer_phone: String(row.desk_officer_phone ?? ''),
        created_at: new Date().toISOString(),
      });
      imported += 1;
    });
    commit({ ...state, institutions: next });
    return imported;
  }

  if (table === 'projects') {
    const next = [...state.projects];
    rows.forEach((row) => {
      const title = String(row.title ?? row.Title ?? '').trim();
      if (!title) return;
      const inst = getInstitution(String(row.institution_code ?? row.code ?? 'FPB')) ?? state.institutions[0];
      const status = (String(row.status ?? 'submitted') as ProjectStatus) || 'submitted';
      const instant: ProjectRecord = {
        id: uid(), project_ref: '', institution_id: inst.id, institution_name: inst.name,
        title, category: String(row.category ?? 'Innovation or prototype'),
        project_type: String(row.project_type ?? 'Innovation or prototype'), status,
        summary: String(row.summary ?? title), summary_clearance: 'pending', photo_clearance: 'no_photo',
        has_photo: false, photo_url: '', photo_caption: '', restrictions: 'None',
        declarations: [false, false, false], clearance_reference: '', authorising_officer: '',
        authorising_designation: '', documents: [],
        answers: seedAnswers({
          title, institution: inst, category: String(row.category ?? 'Innovation or prototype'),
          summary: String(row.summary ?? title), stage: 'Prototype built', hasPhoto: false,
          summaryClearance: 'pending', photoClearance: 'no_photo',
        }),
        summary_version: 1, photo_version: 0, caption_version: 0, restrictions_version: 1,
        approved_snapshot: null, submitted_at: new Date().toISOString(),
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      };
      instant.project_ref = nextProjectRef(inst.id);
      next.unshift(instant);
      imported += 1;
    });
    commit({ ...state, projects: next });
    return imported;
  }

  if (table === 'users') {
    const next = [...state.users];
    rows.forEach((row) => {
      const email = String(row.email ?? row.Email ?? '').trim().toLowerCase();
      if (!email || next.some((u) => u.email === email)) return;
      next.unshift({
        id: uid(), email, full_name: String(row.full_name ?? row.name ?? email),
        role: String(row.role ?? 'institution_desk_officer') as UserRole,
        status: 'active', password: String(row.password ?? 'password123'),
        created_at: new Date().toISOString(),
      });
      imported += 1;
    });
    commit({ ...state, users: next });
    return imported;
  }

  if (table === 'categories') {
    const next = [...state.categories];
    rows.forEach((row) => {
      const name = String(row.name ?? row.Name ?? '').trim();
      const code = String(row.code ?? row.Code ?? '').trim().toUpperCase();
      if (!name || !code || next.some((c) => c.code === code)) return;
      next.unshift({
        id: uid(), code, name, description: String(row.description ?? ''),
        tone: String(row.tone ?? 'slate'), active: String(row.active ?? 'true') !== 'false',
        created_at: new Date().toISOString(),
      });
      imported += 1;
    });
    commit({ ...state, categories: next });
    return imported;
  }

  if (table === 'requestTypes') {
    const next = [...state.requestTypes];
    rows.forEach((row) => {
      const name = String(row.name ?? row.Name ?? '').trim();
      const code = String(row.code ?? row.Code ?? '').trim().toUpperCase();
      if (!name || !code || next.some((r) => r.code === code)) return;
      next.unshift({
        id: uid(), code, name, description: String(row.description ?? ''),
        group: String(row.group ?? 'Support') as RequestTypeRecord['group'],
        sla_days: Number(row.sla_days ?? 7) || 7,
        requires_approval: String(row.requires_approval ?? 'true') !== 'false',
        active: String(row.active ?? 'true') !== 'false',
        created_at: new Date().toISOString(),
      });
      imported += 1;
    });
    commit({ ...state, requestTypes: next });
    return imported;
  }

  if (table === 'rules') {
    const next = [...state.rules];
    rows.forEach((row) => {
      const name = String(row.name ?? row.Name ?? '').trim();
      const code = String(row.code ?? row.Code ?? '').trim().toUpperCase();
      if (!name || !code || next.some((r) => r.code === code)) return;
      next.unshift({
        id: uid(), code, name, description: String(row.description ?? ''),
        module: String(row.module ?? 'settings'),
        severity: String(row.severity ?? 'info') as RuleSeverity,
        enabled: String(row.enabled ?? 'true') !== 'false',
        created_at: new Date().toISOString(),
      });
      imported += 1;
    });
    commit({ ...state, rules: next });
    return imported;
  }

  return 0;
}


// ============================================================================
// Public actions. In local/Supabase mode these are the local functions above;
// in API mode each also queues its server action (see portalApi.ts).
// ============================================================================

type AnyFn = (...args: any[]) => any;

function bridge<F extends AnyFn>(name: string, fn: F): F {
  if (!API_ENABLED) return fn;
  const route = API_ROUTES[name];
  return ((...args: Parameters<F>) => {
    const result = fn(...args);
    route?.(result, ...args);
    return result;
  }) as F;
}

function toggleBridge<F extends (id: string) => void>(fn: F, path: string, pick: () => Array<{ id: string }>, field: string): F {
  if (!API_ENABLED) return fn;
  return ((id: string) => {
    fn(id);
    const row = pick().find((r) => r.id === id) as Record<string, unknown> | undefined;
    if (row) void mutate('PATCH', `/api/v1/${path}/${id}/`, { [field]: row[field] }).catch(() => undefined);
  }) as F;
}

export const addInstitution = bridge('addInstitution', addInstitutionLocal);
export const updateInstitution = bridge('updateInstitution', updateInstitutionLocal);
export const deleteInstitution = bridge('deleteInstitution', deleteInstitutionLocal);
export const addProject = bridge('addProject', addProjectLocal);
export const updateProject = bridge('updateProject', updateProjectLocal);
export const updateProjectContent = bridge('updateProjectContent', updateProjectContentLocal);
export const submitProject = bridge('submitProject', submitProjectLocal);
export const resubmitProject = bridge('resubmitProject', resubmitProjectLocal);
export const withdrawProject = bridge('withdrawProject', withdrawProjectLocal);
export const assignReviewer = bridge('assignReviewer', assignReviewerLocal);
export const submitReview = bridge('submitReview', submitReviewLocal);
export const publishProject = bridge('publishProject', publishProjectLocal);
export const requestClearanceUpdate = bridge('requestClearanceUpdate', requestClearanceUpdateLocal);
export const unpublishProject = bridge('unpublishProject', unpublishProjectLocal);
export const updateClearances = bridge('updateClearances', updateClearancesLocal);
export const deleteProject = bridge('deleteProject', deleteProjectLocal);
export const addEnquiry = bridge('addEnquiry', addEnquiryLocal);
export const routeEnquiry = bridge('routeEnquiry', routeEnquiryLocal);
export const holdEnquiry = bridge('holdEnquiry', holdEnquiryLocal);
export const closeEnquiry = bridge('closeEnquiry', closeEnquiryLocal);
export const respondToEnquiry = bridge('respondToEnquiry', respondToEnquiryLocal);
export const setEnquiryStatus = bridge('setEnquiryStatus', setEnquiryStatusLocal);
export const updateEnquiryNotes = bridge('updateEnquiryNotes', updateEnquiryNotesLocal);
export const markNotificationRead = bridge('markNotificationRead', markNotificationReadLocal);
export const markAllNotificationsRead = bridge('markAllNotificationsRead', markAllNotificationsReadLocal);
export const addUser = bridge('addUser', addUserLocal);
export const updateUser = bridge('updateUser', updateUserLocal);
export const deleteUser = bridge('deleteUser', deleteUserLocal);
export const updateSettings = bridge('updateSettings', updateSettingsLocal);
export const togglePermission = bridge('togglePermission', togglePermissionLocal);
export const setRolePermissions = bridge('setRolePermissions', setRolePermissionsLocal);
export const resetPermissions = bridge('resetPermissions', resetPermissionsLocal);
export const addRequestType = bridge('addRequestType', addRequestTypeLocal);
export const updateRequestType = bridge('updateRequestType', updateRequestTypeLocal);
export const deleteRequestType = bridge('deleteRequestType', deleteRequestTypeLocal);
export const addCategory = bridge('addCategory', addCategoryLocal);
export const updateCategory = bridge('updateCategory', updateCategoryLocal);
export const deleteCategory = bridge('deleteCategory', deleteCategoryLocal);
export const addRule = bridge('addRule', addRuleLocal);
export const updateRule = bridge('updateRule', updateRuleLocal);
export const deleteRule = bridge('deleteRule', deleteRuleLocal);
export const toggleRequestType = toggleBridge(toggleRequestTypeLocal, 'request-types', () => state.requestTypes, 'active');
export const toggleCategory = toggleBridge(toggleCategoryLocal, 'categories', () => state.categories, 'active');
export const toggleRule = toggleBridge(toggleRuleLocal, 'rules', () => state.rules, 'enabled');

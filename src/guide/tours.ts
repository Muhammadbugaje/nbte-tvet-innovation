// ============================================================================
// NBTE TVET Innovation — Guided tours ("Guide me")
// Plain-data walkthroughs that point at real elements on the real pages.
// ============================================================================

import type { UserRole } from '../types';

export interface GuideStep {
  /** CSS selectors — the first visible match wins. Omit for a centred card. */
  target?: string | string[];
  title: string;
  body: string;
}

export interface GuideTour {
  id: string;
  title: string;
  summary: string;
  /** Page the tour begins on. */
  path: string;
  /** Path prefixes where the tour is offered under "On this page". */
  pages: string[];
  keywords: string;
  group: 'Getting started' | 'Everyday work' | 'Administration';
  /** Omit for everyone. */
  roles?: UserRole[];
  steps: GuideStep[];
}

const ALL_STAFF: UserRole[] = [
  'superadmin',
  'nbte_desk_officer',
  'ir_officer',
  'review_committee',
  'ict_publisher',
];

export const GUIDE_TOURS: GuideTour[] = [
  {
    id: 'navigation-basics',
    title: 'Find your way around',
    summary: 'The sidebar, the top bar, themes and the account menu.',
    path: '/dashboard',
    pages: ['/'],
    keywords: 'menu navigation sidebar topbar theme account sign out basics',
    group: 'Getting started',
    steps: [
      {
        target: ['[data-tour="sidebar-nav"]', '.pp-nav'],
        title: 'Everything has a place',
        body: 'The sidebar groups your work: Home, the institution registry, projects, quality reviews, industry enquiries and system settings. On a phone, open it with the menu button.',
      },
      {
        title: 'Your workspace adapts to your role',
        body: 'You only see the modules your role can access. A review committee member sees Reviews; a publisher sees Publications. Switch role from the account menu to preview another workspace.',
      },
      {
        target: ['[data-tour="topbar-breadcrumb"]', '.app-topbar-title'],
        title: 'You are always oriented',
        body: 'The top bar shows where you are in the portal. Use it as a breadcrumb when you move between project records.',
      },
      {
        target: ['[data-tour="theme-toggle"]', '.theme-toggle'],
        title: 'Light or dark',
        body: 'The theme toggle remembers your choice on this device. System preference is used the first time.',
      },
      {
        target: ['[data-tour="account-menu"]', '.app-user'],
        title: 'Your account',
        body: 'Open the account menu to switch role, jump to settings or sign out. Try the role switcher to see how each workspace changes.',
      },
      {
        target: ['[data-tour="guide-launcher"]'],
        title: 'I am always here',
        body: 'Press Guide me whenever you are stuck. I will take you to the right page and point at each step, one at a time.',
      },
    ],
  },
  {
    id: 'dashboard-overview',
    title: 'Your dashboard at a glance',
    summary: 'The greeting, KPIs, recent submissions and activity feed.',
    path: '/dashboard',
    pages: ['/dashboard'],
    keywords: 'home dashboard kpi stats recent activity overview',
    group: 'Getting started',
    steps: [
      {
        target: ['[data-tour="dash-hero"]', '.dash-hero'],
        title: 'This is your Home',
        body: 'You land here after signing in. The hero sums up what your role should focus on and gives you the shortest route to the next action.',
      },
      {
        target: ['[data-tour="dash-stats"]', '.stats-grid'],
        title: 'The numbers that matter',
        body: 'Each card is a live count from the portal: institutions, projects in the pipeline, publications and open enquiries. Trends show direction of travel.',
      },
      {
        target: ['[data-tour="dash-recent"]', '.dash-area-recent'],
        title: 'Recent submissions',
        body: 'The newest project records across the network. Open Projects for the full filterable catalogue.',
      },
      {
        target: ['[data-tour="dash-activity"]', '.dash-area-activity'],
        title: 'What changed recently',
        body: 'Reviews, approvals, publications and enquiries write to this timeline, so you can see the state of play without opening every record.',
      },
      {
        target: ['[data-tour="dash-workflow"]', '.dash-area-workflow'],
        title: 'The publication pathway',
        body: 'Draft → Submitted → Under review → Cleared → Published. NBTE clearance sits at every gate, and only four fields are ever made public.',
      },
    ],
  },
  {
    id: 'projects-browse',
    title: 'Browse and filter projects',
    summary: 'Find a submission, read its status and open the record.',
    path: '/projects',
    pages: ['/projects'],
    keywords: 'projects submissions filter search status category table',
    group: 'Everyday work',
    steps: [
      {
        target: ['[data-tour="page-header"]', '.page-header'],
        title: 'The project catalogue',
        body: 'Every submission you are allowed to see. Institution desk officers only see their own institution’s projects.',
      },
      {
        target: ['[data-tour="project-filters"]', '.filters-bar'],
        title: 'Narrow the list',
        body: 'Filter by status or category, or search by title, institution and reference. Filters combine, so you can find “Engineering projects under review” in two clicks.',
      },
      {
        target: ['[data-tour="project-table"]', '.table-wrap'],
        title: 'Open any record',
        body: 'Click a row to open the full project: all 39 answers, clearances, publication readiness and workflow controls.',
      },
      {
        target: ['[data-tour="project-submit"]'],
        title: 'Start a submission',
        body: 'The primary button opens the four-step wizard with the 39-question instrument. Answers autosave as you type.',
      },
    ],
  },
  {
    id: 'project-submit',
    title: 'Submit a project',
    summary: 'The four steps, the 39 questions and the clearance declaration.',
    path: '/projects/submit',
    pages: ['/projects/submit'],
    keywords: 'submit project wizard 39 questions draft autosave declaration',
    group: 'Everyday work',
    roles: ['superadmin', 'nbte_desk_officer', 'institution_desk_officer'],
    steps: [
      {
        target: ['[data-tour="wizard-progress"]', '.wizard-progress'],
        title: 'Four clear steps',
        body: 'Project information → 39 questions → clearances and declarations → review. You can move back to any step you have already completed.',
      },
      {
        target: ['[data-tour="wizard-card"]', '.wizard-card'],
        title: 'Your answers autosave',
        body: 'Every field is saved to this browser as a draft, so a refresh will not lose your work. Use “Clear draft” to start again.',
      },
      {
        target: ['[data-tour="wizard-actions"]', '.wizard-actions'],
        title: 'Move at your pace',
        body: 'Continue validates the current step. The final step shows a reference preview before you submit to the NBTE clearance queue.',
      },
    ],
  },
  {
    id: 'reviews-queue',
    title: 'Run a review',
    summary: 'The review queue, the 10-point checklist and the clearance decision.',
    path: '/reviews',
    pages: ['/reviews'],
    keywords: 'review queue checklist score clear return hold committee',
    group: 'Everyday work',
    roles: ['superadmin', 'nbte_desk_officer', 'review_committee'],
    steps: [
      {
        target: ['[data-tour="review-tabs"]', '.segmented'],
        title: 'Queue and history',
        body: 'The queue holds everything submitted or under review. Completed assessments are kept under the second tab for audit.',
      },
      {
        target: ['[data-tour="review-queue"]', '.review-queue'],
        title: 'Pick the next submission',
        body: 'Each card summarises the project, institution and category. Start review opens the full assessment workspace.',
      },
      {
        title: 'Score with the 10-point checklist',
        body: 'Assess all ten technical criteria, give a score out of ten, then recommend Clear, Return or Hold. Clear marks the summary and photo as cleared for publication.',
      },
    ],
  },
  {
    id: 'enquiries-route',
    title: 'Route an industry enquiry',
    summary: 'Track open enquiries, respond and link them to projects.',
    path: '/enquiries',
    pages: ['/enquiries'],
    keywords: 'enquiries industry partner respond route sla open closed',
    group: 'Everyday work',
    roles: ['superadmin', 'nbte_desk_officer', 'ir_officer'],
    steps: [
      {
        target: ['[data-tour="enquiry-status"]', '.segmented'],
        title: 'See what needs attention',
        body: 'Tabs split enquiries into open, answered and closed. The count on each tab updates as responses are recorded.',
      },
      {
        target: ['[data-tour="enquiry-table"]', '.table-wrap'],
        title: 'Open the conversation',
        body: 'Click any enquiry to read the message, see related projects and send a routed response to the organisation.',
      },
      {
        target: ['[data-tour="enquiry-new"]'],
        title: 'Log a new enquiry',
        body: 'Use New Enquiry to capture an industry request and route it to the right institution. The seven-day response rule is a business rule you can review in Rules.',
      },
    ],
  },
  {
    id: 'institutions-manage',
    title: 'Manage institutions',
    summary: 'Add, edit and control portal access for TVET institutions.',
    path: '/institutions',
    pages: ['/institutions'],
    keywords: 'institutions registry add edit status suspended delisted portal',
    group: 'Administration',
    roles: ['superadmin', 'nbte_desk_officer'],
    steps: [
      {
        target: ['[data-tour="page-header"]', '.page-header'],
        title: 'The national registry',
        body: 'Every institution that can submit to the portal. Status controls whether it can access the submission instrument.',
      },
      {
        target: ['[data-tour="institution-filters"]', '.filters-bar'],
        title: 'Find and filter',
        body: 'Search by name, code or state, then narrow by status. The registry keeps ownership and geo-political zone for reporting.',
      },
      {
        target: ['[data-tour="institution-add"]'],
        title: 'Register an institution',
        body: 'Add Institution opens a short form. The code must be unique and is used in every project reference.',
      },
      {
        target: ['[data-tour="institution-table"]', '.table-wrap'],
        title: 'Edit or remove',
        body: 'Row actions let you update details or remove a record. Removing an institution does not delete its projects, so reassign them first.',
      },
    ],
  },
  {
    id: 'users-manage',
    title: 'Manage people and roles',
    summary: 'Create accounts, assign roles and disable access.',
    path: '/users',
    pages: ['/users'],
    keywords: 'users accounts roles password disable enable invite',
    group: 'Administration',
    roles: ['superadmin'],
    steps: [
      {
        target: ['[data-tour="page-header"]', '.page-header'],
        title: 'Who can use the portal',
        body: 'Every account maps to one role. Roles determine which modules appear in the sidebar and which actions are allowed.',
      },
      {
        target: ['[data-tour="user-filters"]', '.filters-bar'],
        title: 'Filter by role',
        body: 'Quickly see everyone in a role or search by name and email. Disabled accounts cannot sign in.',
      },
      {
        target: ['[data-tour="user-add"]'],
        title: 'Create an account',
        body: 'Set the name, email, role and temporary password. Institution desk officers must also be linked to an institution.',
      },
      {
        target: ['[data-tour="user-table"]', '.table-wrap'],
        title: 'Protect your own account',
        body: 'You cannot disable or delete the account you are signed in with. Use Permissions to change what a role can do.',
      },
    ],
  },
  {
    id: 'permissions-matrix',
    title: 'Configure permissions',
    summary: 'The role-by-module access matrix and how changes apply.',
    path: '/permissions',
    pages: ['/permissions'],
    keywords: 'permissions roles access matrix view create edit delete approve publish',
    group: 'Administration',
    roles: ['superadmin'],
    steps: [
      {
        target: ['[data-tour="perm-roles"]', '.perm-role-tabs'],
        title: 'Choose a role',
        body: 'Each tab is a role. The badge shows how many actions that role currently has. Superadmin is locked to full access.',
      },
      {
        target: ['[data-tour="perm-summary"]', '.perm-summary'],
        title: 'Read the coverage',
        body: 'See how many modules and actions the role can use, and the percentage of the matrix it covers.',
      },
      {
        target: ['[data-tour="perm-matrix"]', '.perm-matrix-card'],
        title: 'Toggle any action',
        body: 'Each switch grants or removes one action on one module. Changes save instantly and the sidebar adapts the next time that role signs in.',
      },
      {
        title: 'Prefer a clean slate?',
        body: 'Grant all, Clear all and Reset defaults are in the toolbar. Use them carefully — they affect the selected role only.',
      },
    ],
  },
  {
    id: 'request-types',
    title: 'Shape the request catalogue',
    summary: 'What the portal accepts, how fast, and whether approval is required.',
    path: '/request-types',
    pages: ['/request-types'],
    keywords: 'request types sla approval catalogue submission registry support',
    group: 'Administration',
    roles: ['superadmin'],
    steps: [
      {
        target: ['[data-tour="rt-summary"]', '.summary-strip'],
        title: 'The service catalogue',
        body: 'Request types describe everything the portal accepts — project submissions, registrations, enquiries, access requests and support.',
      },
      {
        target: ['[data-tour="rt-table"]', '.table-wrap'],
        title: 'SLAs and approvals',
        body: 'Each type has a response SLA in days and an approval flag. Toggle it inactive to hide it from new requests without deleting history.',
      },
      {
        target: ['[data-tour="rt-new"]'],
        title: 'Add a type',
        body: 'New request type opens a short form. Codes must be unique and are used in audit records.',
      },
    ],
  },
  {
    id: 'categories-taxonomy',
    title: 'Curate project categories',
    summary: 'The taxonomy behind submissions, filters and the showcase.',
    path: '/categories',
    pages: ['/categories'],
    keywords: 'categories taxonomy engineering ict health energy food agriculture',
    group: 'Administration',
    roles: ['superadmin'],
    steps: [
      {
        target: ['[data-tour="cat-summary"]', '.summary-strip'],
        title: 'A clean taxonomy',
        body: 'Categories power the submission dropdown, the project filters and the public showcase filter chips.',
      },
      {
        target: ['[data-tour="cat-grid"]', '.category-grid'],
        title: 'Usage at a glance',
        body: 'Each card shows how many projects use the category. A category that is in use cannot be deleted until its projects are reassigned.',
      },
      {
        target: ['[data-tour="cat-new"]'],
        title: 'Add or recolour',
        body: 'New category lets you set a code, name, description, colour tile and active state. Inactive categories disappear from new submissions.',
      },
    ],
  },
  {
    id: 'rules-guardrails',
    title: 'Review business rules',
    summary: 'The guardrails behind completeness, review and publication.',
    path: '/rules',
    pages: ['/rules'],
    keywords: 'rules guardrails validation publication gate score sla audit',
    group: 'Administration',
    roles: ['superadmin'],
    steps: [
      {
        target: ['[data-tour="rule-summary"]', '.summary-strip'],
        title: 'Policy encoded as rules',
        body: 'Rules record the non-negotiables: all 39 answers, the 10-point checklist, dual clearance, four public fields and the publication gate.',
      },
      {
        target: ['[data-tour="rule-list"]', '.rule-list'],
        title: 'Severity and state',
        body: 'Critical rules protect publication. You can disable a rule for a demo, but the interface still explains what it enforces.',
      },
      {
        target: ['[data-tour="rule-new"]'],
        title: 'Add a rule',
        body: 'Create a rule with a code, module, plain-language description and severity so future administrators know why it exists.',
      },
    ],
  },
  {
    id: 'settings-overview',
    title: 'Configure the portal',
    summary: 'Branding, workflow gates, access, appearance and backups.',
    path: '/settings',
    pages: ['/settings'],
    keywords: 'settings configuration branding workflow access appearance backup reset',
    group: 'Administration',
    roles: ['superadmin'],
    steps: [
      {
        target: ['[data-tour="settings-nav"]', '.settings-nav'],
        title: 'Five settings areas',
        body: 'General handles branding. Workflow protects the gates. Access summarises roles. Appearance controls theme. Data & backup covers export and reset.',
      },
      {
        target: ['[data-tour="settings-content"]', '.settings-content'],
        title: 'Changes apply immediately',
        body: 'Brand and contact fields need Save. Switches save the moment you press them, and every change is stored in this browser.',
      },
      {
        target: ['[data-tour="settings-data"]'],
        title: 'Back up before you reset',
        body: 'Download a full workbook before resetting demo data. The reset restores the original seed state and cannot be undone.',
      },
    ],
  },
  {
    id: 'publications-publish',
    title: 'Publish to the showcase',
    summary: 'The four public fields, clearance gate and public gallery.',
    path: '/publications',
    pages: ['/publications'],
    keywords: 'publications publish showcase public four fields clearance gallery',
    group: 'Everyday work',
    roles: ALL_STAFF,
    steps: [
      {
        target: ['[data-tour="public-nav"]', '.landing-nav'],
        title: 'This is the public face',
        body: 'Anyone can browse published innovations without signing in. Only the institution, title, summary and cleared photo with caption are shown.',
      },
      {
        target: ['[data-tour="public-search"]', '.landing-search'],
        title: 'Search the showcase',
        body: 'Search by innovation or institution, then filter by category. The same data feeds the public landing page.',
      },
      {
        title: 'Publishing is gated',
        body: 'A project can only be published when the summary and photo are both cleared and the publication gate is on. Open the project record to see the publication package.',
      },
    ],
  },
];

export function toursForPath(pathname: string, role: UserRole | undefined): GuideTour[] {
  return GUIDE_TOURS.filter((tour) => {
    if (tour.roles && (!role || !tour.roles.includes(role))) return false;
    return tour.pages.some((prefix) => {
      if (prefix === '/') return true;
      if (prefix.endsWith('/')) return pathname.startsWith(prefix);
      return pathname === prefix || pathname.startsWith(`${prefix}/`);
    });
  });
}

export function searchTours(query: string, role: UserRole | undefined): GuideTour[] {
  const q = query.trim().toLowerCase();
  return GUIDE_TOURS.filter((tour) => {
    if (tour.roles && (!role || !tour.roles.includes(role))) return false;
    if (!q) return true;
    return (
      tour.title.toLowerCase().includes(q) ||
      tour.summary.toLowerCase().includes(q) ||
      tour.keywords.toLowerCase().includes(q)
    );
  });
}

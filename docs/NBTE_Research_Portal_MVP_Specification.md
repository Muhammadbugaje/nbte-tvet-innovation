<img src="../public/img/brand/nbte-logo-512.png" alt="NBTE — National Board for Technical Education" width="150">

# NBTE TVET Research and Innovation Portal

## MVP Specification and Build Guide

NATIONAL BOARD FOR TECHNICAL EDUCATION · INNOVATION AND RESEARCH

**NBTE TVET Research and Innovation Portal**
**MVP specification and build guide**
A working, deployed web application for stakeholder testing and feedback

**What is inside**

- A. Summary (two pages)
- B. The plain-English walkthrough, with diagrams
- C. Every feature explained in detail, with screenshots
- D. Rules, questions, roles and test cases
- E. The technical plan: technology, reuse, deployment
- F. Sample data, 10-minute demo script, feedback questions
- G. Build brief, milestones and delivery record
- Appendices: glossary, design decisions, what comes next, screenshots

> Issued December 2026 · For NBTE stakeholder review
> Live at https://nbte-tvet-innovation.pages.dev · Source at https://github.com/Muhammadbugaje/nbte-tvet-innovation

All people, contacts and projects mentioned are fictional sample data.

---

## Part A. Summary

Everything you need in two pages. The rest of the document explains each point in detail.

### A1. What this is

The NBTE TVET Research and Innovation Portal is a website where Nigerian technical and vocational (TVET)
institutions submit their research and innovation projects to NBTE. A review committee assesses each project. If a
project is approved and the institution has formally cleared its content, a short public summary appears on a
national showcase. Industry partners who are interested send an enquiry, which goes to NBTE first and is then
passed to the institution.

This document specifies the MVP — the first working version. It describes a complete, working web application
that has been built, tested and deployed for stakeholder testing. It runs in the browser, backed by a hosted
database, and it is hosted publicly on Cloudflare Pages. Its purpose is to let NBTE staff walk through the whole
process, test every rule, and tell us what to change before the full system (real security, real email, real file
storage) is built.

### A2. The problem and the answer

| The problem today | What the portal does about it |
| --- | --- |
| TVET institutions produce research and prototypes that rarely reach industry or national attention. | A public landing page and showcase of NBTE-reviewed projects, one place to look — with featured projects, field-by-field photo tiles and search. |
| NBTE has no single place to receive, review and track institutional innovation. | One structured submission form, one review process, a full activity trail, plus an assignment queue so nothing waits unnoticed. |
| Institutions worry about releasing intellectual property or unfinished claims. | Only four items can ever be public, and only after the institution clears them in writing. |
| Industry partners do not know whom to contact. | An Enquire button on every published project. NBTE's Innovation and Research officer routes it, with the partner's consent. |

### A3. At a glance

| Item | Detail |
| --- | --- |
| Who uses it | 7 roles: superadmin, NBTE desk officer, IR officer, review committee, ICT publisher, institution desk officer, and public visitor / industry partner. |
| Screens | 30 routes (5 public, 24 authenticated, 1 wildcard) covering 32 page modules; pop-ups and modals are counted as screens within them. |
| Submission | A 39-question form in 4 steps, with auto-save and clear error messages. |
| Review | 10-point checklist, optional scoring on 10 criteria (grades A to D), and a decision: Approved, Hold or Reject. |
| Publication | A 6-point publication gate. If any check fails, the Publish button is disabled and every reason is shown. |
| Public information | Exactly 4 items: institution name, project title, public summary, photo with caption. |
| Technology | React + Vite + TypeScript, Zustand, React Hook Form + Zod, plain CSS on the NBTE QA design system. |
| Data | Hosted Supabase (PostgreSQL) by default; browser storage as an offline fallback. Selected at build time. |
| Seeded data | 25 projects (13 published), 11 institutions, 14 accounts, 8 categories, 12 rules, 8 request types, 91 role permissions, 8 reviews, 5 enquiries, 5 notifications, 6 activity events. |
| Verification | 22 automated read-only checks against the database; five browser test suites. All green. |
| Look and feel | Copied verbatim from the existing NBTE QA project. Light and dark themes, mobile responsive. |
| Demo | A 10-minute guided script in Part F, demo credentials in F1, and 24 screenshots in the appendix. |

### A4. The six rules the whole system enforces

1. Approved is not the same as public. A project must be approved by the committee and cleared by the
   institution before it can be published.
2. Only four things are ever public: institution name, project title, public summary, and photo with caption.
3. "Pending" always blocks. If a clearance is still pending, the Publish button stays disabled.
4. Changes after approval are caught. If the summary, photo, caption or restrictions change, the project
   returns for re-review. If a clearance is withdrawn, a published project comes down automatically.
5. Industry goes through NBTE. Enquiries land with the IR officer, who routes them to the institution only if
   the partner has given consent.
6. Everything important is logged: who did what, in which role, and when.

These six rules are the heart of the product. They are enforced by small tested functions in the rules module,
and they are covered by 33 automated rule checks (Part E, E9).

### A5. What the MVP includes, and what it does not

| Included in the MVP | Not included (comes with the full system) |
| --- | --- |
| All screens and all 7 roles, selected by sign-in and a role switcher | Server-side authorization and database row-level security |
| The full workflow from draft to published to enquiry routed | Real emails (the MVP shows email previews instead) |
| All validation rules, version checks and the six-point publication gate | Real file hosting, virus scanning and large attachments |
| A hosted, shared database with migrations and a repeatable seed | Tamper-resistant audit log, backups and monitoring |
| Activity trail, notifications, print-friendly project view | Rate limiting, spam protection beyond a trap field |
| Light/dark theme, mobile responsive layout, contextual "Guide me" help | Analytics beyond the dashboard tiles, offline mode, live co-editing |
| Excel import and export of project data | Multiple languages |
| Registration and demo sign-in | Real identity provider, expiring sessions, password reset |
| Sample data, a repeatable seed, and 22 verification checks | Compliance review under the Nigeria Data Protection Act 2023 |

**Please read**

The MVP is a functional pre-production system, not yet a production system. Data is shared in the sense that every
visitor to the deployed site sees the same rows, but authentication is demonstrative: the demo database role
currently has permissive row-level security, and role checks are applied in the interface. Anyone with the demo
link can therefore see all data in it. For that reason, only fictional names, contacts and projects are used, and
the demo credentials are published in this document.

---

## Part B. The plain-English walkthrough

Follow one project from idea to showcase. No technical knowledge needed.

To keep this concrete, we follow an imaginary project: a solar-powered water purifier built by a team at
Federal Polytechnic Bauchi. The names are fictional. The diagram shows the six main stages. The sections below
explain each one.

```
1  Submit
Institution desk officer
Fills in the 4-step form, states what
is cleared, receives a reference
number.
2  Assign
NBTE desk officer
Picks a committee reviewer for the
project.
3  Review
Committee reviewer
Completes 10 checks, optional
scores, then makes a decision.
4  Decide
Committee reviewer
Approved, Hold (fix and resubmit)
or Rejected.
5  Publish
ICT publisher
The publication gate checks every
clearance. Only a fully cleared
project goes live.
6  Showcase and enquiry
Public, industry, IR officer
Visitors see four public items.
Enquiries go to NBTE first, never
straight to the institution.
A project that is put on Hold goes back to the institution, is fixed, and returns to the reviewer (step 3).
Nothing reaches step 6 unless step 5 passes.
```

Figure 1. The six stages of a project. Each box says who acts and what they do.

### Step 1. The institution is allowed to submit

NBTE decides which institutions may use the portal. Each institution is marked Approved for submission,
Suspended or Inactive. When Musa, the desk officer at Federal Polytechnic Bauchi, signs in, he sees a green
"Approved" label and an active New submission button. If an institution has been suspended, the button is
switched off and a red banner explains why and tells the officer to contact NBTE.

Every user signs in with an email address and password. Fourteen demo accounts are seeded, covering all seven
roles; the credentials are listed in Part F1. A visitor who does not have an account can register and is
assigned to an institution.

![Sign-in page](figures/07-login.jpg)

*Figure 2. Sign-in. Demo credentials are listed in Part F1.*

![Registration page](figures/08-register.jpg)

*Figure 3. Registration assigns the new account to an institution.*

After signing in, a role switcher in the top bar lets one demonstrator move between all seven roles without
signing out. This is a demonstration aid and is scheduled for removal once real authorization is in place
(Part E, E13).

### Step 2. Filling in the form

The form has 39 questions in four steps: Institution and contacts, Project stage and evidence, Partnership
and next steps, and Public content and clearance. Details about the institution are filled in automatically and
locked, so nobody can mistype them. The form saves itself every 30 seconds, so work is never lost, and Musa can
leave and come back later.

The last step matters most. Musa writes a short public summary (two or three sentences in plain language) and
optionally adds a photo and caption. He then states whether the summary and the photo are cleared for public
release: Yes, No or Pending. He lists any restrictions (for example a patent filing) and ticks three declarations
to confirm the information is accurate and authorised.

![Wizard step 1](figures/14-wizard-step1.jpg)

*Figure 4. Wizard step 1 — institution and contacts, pre-filled and locked.*

![Wizard step 2](figures/15-wizard-step2.jpg)

*Figure 5. Wizard step 2 — project stage and evidence, with a hint under every question.*

### Step 3. Submitting

When Musa presses Submit, the system checks every answer. If something is missing or wrong, it lists the
problems, with links to each one. If everything is fine, the project receives a permanent reference number such
as NBTE/FPB/2026/0004 (NBTE, institution code, year, serial number). The project can no longer be edited, but
Musa can withdraw it while it is still waiting or under review.

### Step 4. Assigning a reviewer

The NBTE desk officer sees new submissions in an assignment queue, oldest first, with an amber warning after
seven days. She picks a committee reviewer and a due date. The project moves to Under review and the
reviewer is notified.

![Assignment queue](figures/16-assignment-queue.jpg)

*Figure 6. Assignment queue — oldest first, days waiting, amber after seven days.*

### Step 5. Reviewing and deciding

The reviewer, Dr Fatima Bello, reads the full project and any supporting documents. She answers ten checks with
Yes, No or Not applicable (for example, "Is the problem clearly described?" and "Has the institution cleared the
exact summary for publication?"). She may also score ten criteria from 0 to 10, which produces a grade from A to
D. Then she decides:

- Approved: the project moves forward to publication checks.
- Hold: something must be fixed. She writes what and sets a due date. The institution corrects it and resubmits,
  and it returns to her.
- Reject: not suitable for the showcase. The reason is recorded and the institution is told.

```
DraftSubmittedUnder reviewApprovedPublished
SubmitAssignApprovePublish
Hold
institution fixes
HoldResubmit
Rejected
kept for the record
Reject
Withdrawn
by the institution
Withdraw
Unpublish
Summary, photo, caption or restrictions changed after approval
Solid arrows are the normal flow. Dashed arrows are the safety valves.
The institution can withdraw while a project is Submitted, Under review or on Hold.
A Hold resubmission returns to the same reviewer (the NBTE desk officer can reassign).
A published project is taken down automatically if its clearance is withdrawn.
```

Figure 7. Every status a project can have, and how it moves between them.

![Review queue](figures/21-review-queue.jpg)

*Figure 8. Review queue — only the projects assigned to that reviewer.*

![Review form](figures/22-review-form.jpg)

*Figure 9. Review form — ten checks, optional scoring, decision and reason codes.*

### Step 6. Approved does not mean public

This is the idea that makes the portal trustworthy. After approval, the project goes to the ICT publisher, who
opens the publication gate. The gate runs six checks. It is deliberately strict: even a project that the committee
loved cannot go live if, for instance, the institution has not yet cleared the photo.

```
1
Is the project status "Approved"?
no
yes
2
Is the summary clearance "Yes"?
no
yes
3
Photo: if a photo is uploaded its clearance must be "Yes"; if
there is no photo the clearance must be "No photo".
no
yes
4
Is the restrictions box filled in? ("None" counts as filled.)
no
yes
5
Are all three submission declarations ticked?
no
yes
6
Is the approved version still the current version? (Summary,
photo, caption and restrictions unchanged since review.)
no
BLOCKED
Every failed check adds one plain-English reason.
All reasons are shown together, so the publisher
sees the full list at once.
The Publish button stays disabled. Its tooltip
repeats the reasons.
Example reason:
"Photo clearance is Pending. It must be Yes when
a photo is uploaded."
all six yes
CAN PUBLISH
The Publish button is enabled. The ICT publisher confirms, and the
project goes live.
```

Figure 10. The publication gate. One failed check blocks publication, and all failed checks are listed together.

Example. The Smartphone Microscope project is approved, but its photo clearance is still Pending. The gate
shows five green ticks and one amber warning, the Publish button is grey, and a red box explains: "Photo
clearance is Pending. It must be Yes when a photo is uploaded." The publisher presses Request clearance
update. The institution then sets the photo clearance to Yes (or removes the photo). The gate turns green, the
Publish button wakes up, and the publisher confirms.

![Publication gate](figures/20-publication-gate.jpg)

*Figure 11. The publication gate in the built application, blocking a project.*

### Step 7. The public showcase

Anyone can open the showcase without signing in. It shows project cards with a photo, title, institution and a
short summary, and has a search box. Opening a project shows the full cleared summary. Nothing else is visible:
not contacts, scores, evidence, limitations, partnerships, restrictions, or the internal reference number.

The public area is three pages. The landing page introduces the portal with a photographic hero, shows the two
featured projects and the six most recent published innovations, and offers eight field tiles — one per category,
each a professional photograph — that filter the showcase. The showcase page lists every published project,
newest first, with search and category filters. The project page shows the four public items and an Enquire
button.

```
PUBLIC SHOWCASE
The only four things a visitor can ever see
Institution name
Project title
Public summary (as cleared)
Photo with caption (only if cleared)
INTERNAL ONLY
Never shown to the public
Desk officer and project lead contacts
Stage, evidence, limitations (Q13 to Q21)
Partnerships and support needs (Q22 to Q27)
Supporting documents
Clearance details and restrictions (Q32 to Q37)
Review checks, scores, committee remarks
Project reference number
Industry partner contact details
Between the two sits the publication gate.
```

Figure 12. What the public sees (left) and what always stays inside NBTE (right).

![Landing page, light theme](figures/01-landing-light.jpg)

*Figure 13. The landing page — photographic hero, featured projects, newest-first ordering (light theme).*

![Landing page, dark theme](figures/02-landing-dark.jpg)

*Figure 14. The landing page in dark theme. The theme is user-selectable and remembered.*

![Public showcase, light theme](figures/03-showcase-light.jpg)

*Figure 15. The showcase — every published project, newest first, with search and category filters.*

![Public showcase, dark theme](figures/04-showcase-dark.jpg)

*Figure 16. The showcase in dark theme.*

![Mobile landing page](figures/09-landing-mobile.jpg)

*Figure 17. The landing page at phone width (390 px). No sideways scrolling.*

![Mobile showcase](figures/10-showcase-mobile.jpg)

*Figure 18. The showcase on a phone.*

### Step 8. Industry enquiries

An interested company clicks Enquire, fills in a short form (name, organisation, email, message) and ticks a
consent box allowing NBTE to share the details with the institution. The enquiry arrives in the IR officer's
inbox. The IR officer reads it, adds private notes, and routes it to the institution's desk officer with a due
date. The institution replies, the IR officer records the reply and finally closes the enquiry with an outcome
(for example, partnership started or partner withdrew).

```
New
Waiting for the IR officer
Routed
Sent to the institution with
a due date
Responded
Institution has replied
through NBTE
Closed
Outcome recorded
IR officerInstitution repliesIR closes
Visitor
sends an enquiry from the showcase
Held
IR officer is waiting for more
information
Rules
An enquiry can only be routed while the project is Published, and
only if the partner ticked the consent box.
Spam or invalid: close with a reason
```

Figure 19. The life of an enquiry.

![Enquiry form](figures/05-enquiry-modal.jpg)

*Figure 20. The enquiry form, opened from a published project.*

![Enquiry confirmation](figures/06-enquiry-success.jpg)

*Figure 21. Confirmation, showing the enquiry number.*

![Enquiry inbox](figures/23-enquiry-inbox.jpg)

*Figure 22. The IR officer's inbox, with counts by state.*

### Step 9. If things change later

- The ICT publisher can unpublish a project (with a reason). It vanishes from the showcase immediately and
  returns to Approved.
- If the institution withdraws a clearance on a published project, it is unpublished automatically.
- If an approved project's summary, photo, caption or restrictions are edited, it goes back to Submitted so the
  committee can look at the new version.

Every one of these actions is written to the project's activity trail with who, role, time and what changed.

---

## Part C. The features in detail

Each feature: why it exists, what the user sees, and the rules it follows.

The map below shows every screen and who can reach it. Features are numbered F1 to F20 and are explained one by
one after the map. Priority: Must means the MVP is not complete without it. Should means it is built if time
allows, but the demo works without it.

```
Institution
Dashboard
New submission (4
steps)
Edit draft or
answer a Hold
Project detail
NBTE desk
Assignment queue
Institution list
Institution profile
Project detail
Reviewer
Review queue
Review form
Project detail
ICT publisher
Publication queue
Publication gate
Project detail
IR officer
Enquiry inbox
Enquiry detail and
routing
Public visitor
Landing page
Showcase
Project page
Enquiry form
Superadmin
Settings: users, permissions,
categories, rules, request types
Import / export
30 routes in total. Pop-ups count as screens. "Project detail" is one screen that changes its buttons by role.
```

Figure 23. Screen map by role.

### F1. Role switcher and demo controls

Priority: Must. Why: lets one person experience every role.

**What the user sees**

- A sign-in screen and a registration screen.
- After sign-in, a top bar with the NBTE-style header, the current identity, and a role switcher so a
  demonstrator can move between roles without signing out.
- A theme toggle (light/dark) and a notification bell.
- On the submission form only: a "Fill sample answers" shortcut so demos are fast.

**Rules**

- Menus, buttons and data change with the role, following the permissions table in Part D.
- Data is shared across the deployment rather than stored per browser, so the seed script replaces the old
  "Reset demo data" button.
- Role switching is a demonstration of access rules in the interface. Real sign-in and server-side enforcement
  belong to the full system.

### F2. Institution dashboard

Priority: Must. Why: gives the desk officer one place to see the institution's status and every project.

**What the user sees**

- Institution name, state, zone and a coloured portal status label.
- Hub status and hub support needs (read-only; NBTE maintains them).
- Analytics tiles and charts — counts by status and publication progress.
- A list of projects: reference (or "Draft"), title, status label, date and an action button.
- A New submission button and a short empty-state message if there are no projects.
- A notification centre listing recent events for the current role.

**Rules**

- Approved: button active. Suspended: red banner with the reason, button disabled with a tooltip. Inactive: grey
  banner "not yet activated".
- Projects on Hold show an "Action needed" label and the reviewer's note.
- An institution only ever sees its own projects.

![Dashboard](figures/11-dashboard-admin.jpg)

*Figure 24. Dashboard with analytics tiles and status charts.*

![Project list](figures/12-projects-list.jpg)

*Figure 25. The project list with reference, status label and actions.*

### F3. Submission wizard (39 questions, 4 steps)

Priority: Must. Why: collects everything NBTE needs in a consistent, checkable form.

**What the user sees**

- A progress bar across four steps, with Back, Save draft and Next buttons.
- Locked, pre-filled institution details (Q1 to Q7) shown with a padlock.
- Helpful hints under each question, and a character counter on the public summary.
- A summary of errors at the top of a step, with links to each problem, and inline messages under each field.

**Rules**

- Auto-save every 30 seconds and whenever a step changes. Save draft returns to the dashboard.
- Q23 and Q24 appear only if Q22 is not "None". Q30 (caption) is required only if a photo is added.
- If no photo is added, Q33 becomes "No photo" automatically and is locked.
- Q16, Q21 and Q26 each have a "None" choice that cannot be combined with other choices.
- Public summary: 2 to 3 sentences recommended, hard limit 600 characters.
- Files: photo JPG or PNG up to 5 MB; up to 3 supporting documents (PDF or Word), 5 MB each.
- The submission date (Q39) is filled in automatically at submission and cannot be edited.
- Submit runs full validation, then creates the reference number and sets the status to Submitted.

### F4. Project reference numbers

Priority: Must. Why: gives every project a permanent, unique identity for tracking.

**What the user sees**

- A reference like NBTE/FPB/2026/0004 shown on internal screens after submission.
- Drafts show "Draft" instead of a number.

**Rules**

- Format: NBTE / institution code / year / serial, with the serial padded to at least four digits.
- The serial is the highest existing serial for that institution and year, plus one. It is never reused, even if a
  project is withdrawn.
- The reference is internal. It never appears on public pages or in public links.

### F5. Project detail and activity trail

Priority: Must. Why: shows everything about a project in one place, with the right buttons for each role.

**What the user sees**

- A header with reference, title, status label, institution and submission date.
- Four tabs: Overview (answers grouped by section), Evidence (files, photo preview, clearance status), Review
  (history, scores, remarks), Activity (timeline).
- Padlocks beside private fields. A Print view button that produces a clean internal-use page.

**Rules**

- The Review tab (scores and committee remarks) is hidden from institutions.
- The activity trail records create, edit, submit, assign, review, clearance change, publish, unpublish and
  enquiry routing: who, role, time, and old to new value for status and clearance changes.
- Buttons by role: institution (edit draft, submit, withdraw, update clearance), NBTE desk (assign), reviewer
  (start review), ICT (open publication gate).

![Project detail](figures/13-project-detail.jpg)

*Figure 26. Project detail — four tabs, padlocks beside private fields, print view.*

### F6. Assignment queue (NBTE desk officer)

Priority: Must. Why: makes sure no submission waits unnoticed.

**What the user sees**

- A list of Submitted projects, oldest first, with days waiting (amber after 7 days).
- An Assign reviewer panel with a reviewer list and a due date.
- A second list showing projects on Hold and when the institution's response is due.

**Rules**

- Assigning moves the project to Under review and notifies the reviewer.
- Reassigning is allowed while no review has been submitted.
- The default review due date is 14 days, adjustable per project (an NBTE policy decision; see Part F).

### F7. Review queue (reviewer)

Priority: Must. Why: gives each reviewer a clear, personal to-do list.

**What the user sees**

- Only projects assigned to that reviewer, with due dates and a label for overdue ones.
- Filters for status and category, and a search box.
- The reviewer's own completed reviews.

**Rules**

- A reviewer never sees projects assigned to others.
- A resubmitted Hold project returns to the same reviewer's queue as a new review round.

### F8. Review form (checklist, scoring, decision)

Priority: Must. Why: turns the review into a consistent, documented decision.

**What the user sees**

- A summary header with a link to the full project and the evidence files.
- Section 1: ten checks (Yes, No, Not applicable). Not applicable needs a reason.
- Section 2: optional scoring of ten criteria (0 to 10 with a short remark each). The total and the grade (A to D)
  appear automatically.
- Section 3: decision, reason codes, a note, an action owner and a due date (for Hold).
- Section 4: reviewer name, a no-conflict-of-interest tick, and optional committee chair and departmental
  authorisation names.

**Rules**

- All ten checks must be answered. A decision and at least one reason code are required. A note is required for
  Hold and Reject.
- Approved is blocked if any of checks 1 to 7 is "No". Checks 8 to 10 may be "No" only with the matching reason
  code ("Clearance pending" or "Restricted content"); the publication gate then holds the project until it is
  resolved.
- The review records which version of the summary, photo, caption and restrictions was reviewed. That is how
  later edits are detected.
- Grades: A 80 to 100 (high priority), B 60 to 79 (priority for development or showcasing), C 40 to 59 (further
  development needed), D 0 to 39 (insufficient merit).

### F9. Hold and resubmission

Priority: Must. Why: lets institutions fix problems without starting again.

**What the user sees**

- On the institution's project page: the reviewer's note, the action owner and the due date.
- An Edit and resubmit button that reopens the form.

**Rules**

- Resubmitting sets the status back to Under review and notifies the same reviewer. Each round is kept in the
  review history.
- Reviewer and NBTE desk can see every previous round.

### F10. Publication queue and publication gate (ICT publisher)

Priority: Must. Why: this is the key control that stops uncleared content from going public.

**What the user sees**

- A queue of Approved projects with a chip: Ready or Blocked (n reasons).
- The gate screen: the six checks with green, amber or red marks; a red box listing every reason; a live preview
  of exactly what will be published; a list of what stays internal.
- A publication package view that assembles the four public items exactly as they will appear, for the
  publisher's final read-through.
- Buttons: Publish to showcase, Request clearance update, and (on published projects) Unpublish.

**Rules**

- Publish is disabled until all six checks pass. Its tooltip lists the reasons.
- Publishing asks for confirmation, showing the four items that will become public. It then sets the status to
  Published, creates a random public slug (not the reference number), and notifies the institution.
- Request clearance update sends the institution a message and logs it. The ICT publisher cannot change
  clearances. If a photo cannot be cleared, the institution may remove it; removing a photo never needs
  re-review.
- Unpublish needs a reason, returns the project to Approved, removes it from the showcase at once, and notifies
  the institution.

### F11. Public showcase

Priority: Must. Why: is the shop window. It must be attractive and must never reveal more than four items.

**What the user sees**

- A landing page with a photographic hero, a short introduction and calls to action.
- Two featured projects pinned to the top of both the landing page and the showcase, with larger imagery.
- The six most recent published innovations on the landing page, newest first.
- Eight field tiles — one per category — each a professional photograph with a dark scrim, the category name and
  the live count of published innovations. Selecting one filters the showcase.
- A keyword search box and a full grid on the showcase page, newest first.
- A project page showing the full cleared summary, the photo and caption, and an Enquire button.
- A short "About this showcase" paragraph. No NBTE staff menus.

**Rules**

- Search looks at title, institution and summary only. Category filtering is available and reveals only the
  category name, which is permitted as non-content metadata (Part D, D9).
- The project page shows exactly the same summary text that was cleared. Nothing extra is added.
- The reference number is never in the URL or in any public link; the random slug is used instead.
- The page asks search engines not to index it while it is a demo.

### F12. Industry enquiry form

Priority: Must. Why: gives interested partners a safe, simple way to reach NBTE.

**What the user sees**

- A pop-up with name, organisation, email, optional telephone, message and a consent tick box.
- A confirmation with an enquiry number such as ENQ-2026-0042.

**Rules**

- Name, organisation, email, message (20 to 1,500 characters) and consent are required. Email format is checked.
- Consent text: "I agree that NBTE may share these contact details with the institution for the purpose of this
  enquiry."
- A hidden spam trap field rejects automated submissions. Stronger spam protection (rate limits) belongs to the
  full system.
- The confirmation makes no promise about reply time; response targets are an NBTE decision.

### F13. Enquiry inbox and routing (IR officer)

Priority: Must. Why: keeps NBTE in control of every industry conversation.

**What the user sees**

- Tabs with counts: New, Held, Routed, Responded, Closed.
- A detail panel with project information, partner details, message, consent status and private notes.
- Buttons: Route to institution, Hold for more information, Close (with outcome), Add institution response,
  Send follow-up reminder.

**Rules**

- An enquiry can be routed only if the project is currently Published and the partner gave consent.
- Routing sets a response due date (default 7 days), shows an email preview and notifies the institution desk
  officer.
- A follow-up reminder is offered when a routed enquiry has had no reply for 3 days.
- Close outcomes: partnership started, partner withdrew, institution declined, spam or invalid, other.
- If a project is unpublished later, its enquiries remain visible but cannot be routed.

### F14. Institution management (NBTE desk officer)

Priority: Must. Why: lets NBTE control who may submit and keep contact details current.

**What the user sees**

- An institution list and a profile page showing portal status, hub status, hub support needs and desk officers.
- Read-only counts of projects by status and enquiries.

**Rules**

- Portal status options: Approved for submission, Suspended, Inactive. Suspended needs a reason and a
  confirmation dialog.
- Suspending an institution blocks new submissions only. Already-published projects stay up unless NBTE
  unpublishes them.
- Every institution keeps at least one primary desk officer. Desk officer contact details are private.

![Institutions](figures/17-institutions.jpg)

*Figure 27. Institution management — status, hub support needs and desk officers.*

### F15. Notifications, email previews, printing and filters

Priority: Should. Why: shows how the real system will communicate, without sending anything.

**What the user sees**

- A short pop-up message (toast) after each action, and a notification centre listing recent events for the
  current role, with unread counts and a mark-all-read action.
- An Email preview window showing the subject, recipient and body of the email the real system would send.
- Search and filters on internal lists (status, institution, category, zone). These are internal only.

**Rules**

- Email templates: project submitted, reviewer assigned, review result, clearance update requested, published,
  unpublished, enquiry confirmation, enquiry routed, follow-up.
- No real email is ever sent from the MVP.

![Notifications](figures/18-notifications.jpg)

*Figure 28. The notification centre with unread counts.*

### F16. "Guide me" contextual help

Priority: Should. Why: removes the need for training material — the interface explains itself.

**What the user sees**

- A persistent Guide me dock available on every screen.
- Opening it shows a short, plain-English explanation of the current screen: what it is for, who uses it, and
  what to do next.
- Screenshots are included where a step benefits from one.

**Rules**

- Guidance is contextual: the text shown depends on the route the user is on.
- Guidance never exposes internal-only data (reference numbers, scores, contacts) to a public visitor.
- Guidance is data-driven, so wording can be corrected without a code change.

![Guide me](figures/24-guide-me.jpg)

*Figure 29. The "Guide me" contextual help dock.*

### F17. Registration and sign-in

Priority: Must. Why: the portal needs an identity before anything else can be trusted.

**What the user sees**

- A sign-in screen with email and password, and a link to register.
- A registration screen with name, email, password and institution selection.
- After sign-in, the role switcher (F1) for demonstration.

**Rules**

- Fourteen accounts are seeded for the demo; credentials are in Part F1.
- A registered account is assigned to an institution and given the institution desk officer role by default.
- Password checking and role sign-in are demonstrative in this version. Server-side sessions, password hashing,
  reset flows and database row-level security come with the full system (Part E, E13).

### F18. Administrative configuration

Priority: Must. Why: NBTE must be able to change lists and rules without a developer.

**What the user sees** — a Settings area reachable by superadmin and NBTE desk officer:

- Categories — add, rename, deactivate the field categories shown on the public landing page.
- Request types — the kinds of enquiry and support request NBTE accepts.
- Rules — the configurable workflow and validation parameters.
- Permissions — which role may perform which action (91 seeded role-permission pairs).
- Users — the account list with roles and institution assignment.

**Rules**

- Every change is written to the activity trail with who, role and time.
- Deactivating a category hides it from new submissions but never deletes historical projects.
- Permission changes apply immediately to the interface; server-side enforcement comes with the full system.

![Administrative configuration](figures/19-rules-engine.jpg)

*Figure 30. Administrative configuration — the rules engine.*

### F19. Excel import and export

Priority: Should. Why: NBTE already works in spreadsheets and needs a bridge.

**What the user sees**

- An import/export screen under Settings.
- Export of the project list to a spreadsheet with the columns NBTE uses.
- Import of a prepared spreadsheet to create or update records in bulk.

**Rules**

- Import runs the same validation as the wizard (F3); rows that fail are reported with plain-English reasons and
  are not partially applied.
- Imported records still pass through the normal workflow — they do not skip review or the publication gate.

### F20. Dashboard analytics

Priority: Should. Why: gives NBTE leadership a one-glance picture.

**What the user sees**

- Status distribution, publication progress, submissions over time and review turnaround.
- Numbers are computed from live rows, not static figures.

**Rules**

- Analytics show only what the current role is permitted to see (Part D, D3).
- No third-party analytics service is used; nothing is sent to an external tracker.

**Priority summary**

| Priority | Features |
| --- | --- |
| Must | F1 to F14, F17, F18, including validation, the activity trail, sample data and the seed. |
| Should | F15, F16, F19, F20: notifications, contextual help, Excel, analytics. |
| Later (full system) | Real login, real email, shared file hosting, server-side authorization, rate limits, analytics charts, bulk actions beyond import/export, offline mode, live co-editing, multiple languages, public filters beyond search. |

---

## Part D. Rules and data reference

The exact rules the application must follow. Developers and testers use this part as the source of truth.

### D1. Project statuses

| Status | Meaning | Who acts next |
| --- | --- | --- |
| Draft | Being written by the institution. Not yet submitted. No reference number. | Institution |
| Submitted | Sent to NBTE and waiting for a reviewer. | NBTE desk officer |
| Under review | Assigned to a committee reviewer. | Reviewer |
| Hold | The reviewer needs corrections or clarification. | Institution |
| Approved | The committee approved it. Not yet public. | ICT publisher |
| Published | Live on the public showcase. | ICT publisher (can unpublish) |
| Rejected | Not suitable for the showcase. Kept for the record. | None |
| Withdrawn | Withdrawn by the institution. Kept for the record. | None |

### D2. Allowed status changes

| From | To | Trigger | Who | Condition |
| --- | --- | --- | --- | --- |
| Draft | Submitted | Submit | Institution | Institution is Approved for submission; all validation passes |
| Submitted | Under review | Assign reviewer | NBTE desk | A reviewer is chosen |
| Under review | Approved | Review decision | Reviewer | Checks 1 to 7 are not "No" |
| Under review | Hold | Review decision | Reviewer | Note, action owner and due date given |
| Under review | Rejected | Review decision | Reviewer | Reason code and note given |
| Hold | Under review | Resubmit | Institution | Returns to the same reviewer |
| Submitted, Under review, Hold | Withdrawn | Withdraw | Institution | Confirmation given |
| Approved | Published | Publish | ICT publisher | Publication gate passes (D7) |
| Published | Approved | Unpublish | ICT publisher, or automatic | Reason given; automatic if a clearance is withdrawn |
| Approved | Submitted | Content changed | Automatic | Summary, photo, caption or restrictions changed (D8) |

Any other change is refused with a clear message. A submitted project can never return to Draft.

### D3. Who can do what

| Action | Superadmin | Institution | NBTE desk | IR officer | Reviewer | ICT publisher | Visitor |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Create and edit own drafts | All | Own | – | – | – | – | – |
| Submit a project | All | Own | – | – | – | – | – |
| Withdraw a project | All | Own | – | – | – | – | – |
| Answer a Hold and resubmit | All | Own | – | – | – | – | – |
| Update clearances and restrictions | All | Own | – | – | – | – | – |
| View full project | All | Own | All | All | Assigned | Approved, Published | – |
| View desk officer and lead contacts | All | Own | All | All | Assigned | – | – |
| View scores and committee remarks | Yes | – | Yes | – | Yes | – | – |
| Assign a reviewer | Yes | – | Yes | – | – | – | – |
| Complete a review | Yes | – | – | – | Assigned | – | – |
| Publish, unpublish, request clearance update | Yes | – | – | – | – | Yes | – |
| Manage institutions | Yes | – | Yes | – | – | – | – |
| Manage users and permissions | Yes | – | – | – | – | – | – |
| Manage categories, rules, request types | Yes | – | Yes | – | – | – | – |
| Import and export spreadsheets | Yes | – | Yes | – | – | – | – |
| View enquiry inbox | Yes | – | View only | Yes | – | – | – |
| Route and close enquiries | Yes | – | – | Yes | – | – | – |
| Submit an enquiry | – | – | – | – | – | – | Yes |
| View the public showcase | Yes | Yes | Yes | Yes | Yes | Yes | Yes |

"Own" means the institution's own projects only. "Assigned" means projects assigned to that reviewer. The ICT
publisher sees the committee decision and reason codes, but not scores or remarks. In the MVP these rules are
applied in the interface for demonstration; the full system enforces them on the server.

### D4. The 39 questions

Visibility: Public = shown on the showcase once published. Public if cleared = shown only if the clearance answer
is Yes. Private = NBTE staff, the institution, and reviewers of that project. Internal = NBTE staff, the
institution, and reviewers; never public.

**Step 1. Institution and contacts**

| Q | Question | Answer type | Required | Visibility |
| --- | --- | --- | --- | --- |
| 1 | Institution name | Filled in, locked | Yes | Public |
| 2 | State | Filled in, locked | Yes | Internal |
| 3 | Geopolitical zone | Filled in, locked | Yes | Internal |
| 4 | Desk officer name | Filled in, locked | Yes | Private |
| 5 | Desk officer designation | Filled in, locked | Yes | Private |
| 6 | Desk officer email | Filled in, locked | Yes | Private |
| 7 | Desk officer telephone | Filled in, locked | Yes | Private |
| 8 | Project title | Short text | Yes | Public |
| 9 | Host department or school | Short text | Yes | Internal |
| 10 | Project year or period | Short text | Yes | Internal |
| 11 | Project lead and team names | Short text | Yes | Internal |
| 12 | Project lead contact | Email or telephone | Yes | Private |

**Step 2. Project stage and evidence**

| Q | Question | Answer type | Required | Visibility |
| --- | --- | --- | --- | --- |
| 13 | Project category | One choice | Yes | Internal |
| 14 | Research status | One choice | Yes | Internal |
| 15 | Development stage | Dropdown | Yes | Internal |
| 16 | Evidence supplied | Several choices; "None yet" stands alone | Yes | Internal |
| 17 | Problem and intended users | Paragraph | Yes | Internal |
| 18 | Main finding or innovative feature | Paragraph | Yes | Internal |
| 19 | Method or test, and key result | Paragraph | Yes | Internal |
| 20 | Key limitation or unverified claim | Paragraph ("None identified" allowed) | Yes | Internal |
| 21 | Further work needed | Several choices; "None identified" stands alone | Yes | Internal |

**Step 3. Partnership and next steps**

| Q | Question | Answer type | Required | Visibility |
| --- | --- | --- | --- | --- |
| 22 | Industry partnership status | One choice | Yes | Internal |
| 23 | Industry partner name | Short text | If Q22 is not "None" | Internal |
| 24 | Nature of the partnership | Several choices | If Q22 is not "None" | Internal |
| 25 | Potential application or commercialisation | Paragraph | Yes | Internal |
| 26 | Support needed | Several choices; "None currently" stands alone | Yes | Internal |
| 27 | Next step | Short text | Yes | Internal |

**Step 4. Public content and clearance**

| Q | Question | Answer type | Required | Visibility |
| --- | --- | --- | --- | --- |
| 28 | Proposed public summary | Paragraph, up to 600 characters | Yes | Public if cleared |
| 29 | Project photograph | JPG or PNG, up to 5 MB | No | Public if cleared |
| 30 | Photo caption | Short text | If a photo is added | Public with the photo |
| 31 | Supporting documents | Up to 3 PDF or Word files, 5 MB each | No | Internal |
| 32 | Summary cleared for public release | Yes, No or Pending | Yes | Internal |
| 33 | Photo cleared for public release | Yes, No, Pending or No photo | Yes (automatic if no photo) | Internal |
| 34 | Restrictions on public release | Paragraph (write "None" if none) | Yes | Internal |
| 35 | Clearance reference (letter or file number) | Short text | Yes | Internal |
| 36 | Authorising officer name | Short text | Yes | Internal |
| 37 | Authorising officer designation | Short text | Yes | Internal |
| 38 | Submission declaration | Three tick boxes, all required | Yes | Internal |
| 39 | Submission date | Automatic | Automatic | Internal |

### D5. Choice lists

| Question | Options |
| --- | --- |
| Q13 Category | Research output; Innovation or prototype; Research product; Environmental Science; Health Sciences; Renewable Energy; Agriculture; Information Technology |
| Q14 Research status | Ongoing; Completed; Published; Not applicable |
| Q15 Development stage | Idea; Design; Prototype built; Workshop or laboratory tested; Field tested; In use; Not applicable; Other |
| Q16 Evidence | Research report; Publication; Test results; Demonstration record; Photo; None yet; Other (say what) |
| Q21 Further work | More research; Testing; Certification; Product improvement; None identified; Other (say what) |
| Q22 Partnership | None; Existing partner; Under discussion |
| Q24 Nature of partnership | Funding; Technical support; Testing; Joint development; Production; Marketing; Other (say what) |
| Q26 Support needed | Funding; Testing; Industry partner; Equipment; IP guidance; Production support; Buyer or offtaker; None currently; Other (say what) |
| Q32 Summary cleared | Yes; No; Pending |
| Q33 Photo cleared | Yes; No; Pending; No photo |

The Q13 category list is configurable by an NBTE administrator (F18). The eight field categories above are the
seeded set; the three original categories remain valid.

### D6. Review: checks, scoring and decision

**The 10 checks (answer Yes, No or Not applicable; Not applicable needs a reason)**

| # | Check |
| --- | --- |
| 1 | Institution, desk officer and project team are identified |
| 2 | Problem and intended users are clearly described |
| 3 | Research finding or innovative contribution is explained |
| 4 | Evidence supports the stated project stage and claims |
| 5 | Potential benefits and demonstrated results are distinguished |
| 6 | Public summary is clear and accurate |
| 7 | Responsible contact and next step are identified |
| 8 | Institution has cleared the exact summary for publication |
| 9 | Photograph is cleared for publication, where used |
| 10 | Public content excludes restricted details and states relevant limitations |

**The 10 scoring criteria (optional, 0 to 10 each, total out of 100)**

| # | Criterion | Mainly drawn from |
| --- | --- | --- |
| 1 | Problem and intended users | Q17 |
| 2 | Research contribution or innovative feature | Q13, Q18 |
| 3 | Methods and approach | Q19, Q31 |
| 4 | Evidence and results | Q16, Q19, Q29, Q31 |
| 5 | Accuracy of claims | Q14, Q15, Q19, Q20 |
| 6 | Potential benefit | Q17, Q25, Q28 |
| 7 | Pathway to uptake | Q22 to Q25, Q27 |
| 8 | Further work needs | Q20, Q21, Q26, Q27 |
| 9 | Team and responsibility | Q9 to Q12, Q22 to Q24, Q27 |
| 10 | Summary quality | Q18 to Q20, Q25, Q28 |

Grades: A = 80 to 100 (high priority). B = 60 to 79 (priority for development or showcasing). C = 40 to 59
(further development needed). D = 0 to 39 (insufficient merit). Decisions: Approved, Hold, Reject. Reason codes:
checks satisfactory; missing information; evidence insufficient; clearance pending; claims need correction;
restricted content; outside scope; other.

### D7. The publication gate: exact rules and test cases

A project can be published only when all six are true. The rule function returns the full list of failed checks,
never just the first.

1. Status is Approved.
2. Summary clearance (Q32) is Yes.
3. Photo: if a photo is uploaded, clearance (Q33) is Yes. If there is no photo, clearance is "No photo". Any other
   combination fails.
4. Restrictions (Q34) is not empty ("None" counts).
5. All three declarations (Q38) are ticked.
6. The approved version is still current: the summary, caption and restrictions (and the photo, if there is one)
   are unchanged since the review.

| # | Situation | Expected result |
| --- | --- | --- |
| 1 | Everything in order, no photo, clearance "No photo" | Allowed, no reasons |
| 2 | Status is Under review | Blocked: status must be Approved |
| 3 | Summary clearance is Pending | Blocked: summary clearance must be Yes |
| 4 | Photo uploaded, clearance Pending | Blocked: photo clearance must be Yes |
| 5 | Photo uploaded, clearance Yes | Allowed |
| 6 | No photo, clearance "No photo" | Allowed |
| 7 | No photo, but clearance says Yes | Blocked: clearance does not match (no photo exists) |
| 8 | Restrictions empty | Blocked: restrictions must be filled in |
| 9 | Two of three declarations ticked | Blocked: all three required |
| 10 | Summary edited after the review | Blocked: approved version is no longer current |
| 11 | Status Hold, summary Pending, restrictions empty | Blocked, with all three reasons listed |

**Other rule tests the build must include**

| Rule | Cases to test |
| --- | --- |
| Reference number | FPB, 2026, serial 4 gives NBTE/FPB/2026/0004. Lower-case code becomes upper-case. Serial 10000 gives five digits. Blank code, year outside 2020 to 2100, serial 0 or 1.5 each give an error. |
| Next serial | Existing 1, 2, 3 give 4. Existing 9999 and 10000 give 10001 (compare as numbers, not text). A new year starts at 1. Withdrawn projects still count. Another institution is independent. |
| "None" exclusive | Q16, Q21, Q26: the "None" choice alone is valid; "None" plus anything else is invalid; other choices without "None" are valid. |
| Institution can submit | Approved: yes. Suspended: no. Inactive: no. |
| Status changes | Draft to Approved is refused. Hold to Under review is allowed. Published to Submitted is refused. Every row of D2 passes. |
| Enquiry routing | Published project with consent: allowed. Unpublished project: refused. No consent: refused. Already routed: refused. |
| Score and grade | Ten scores sum to the total. 80 gives A, 79 gives B, 60 gives B, 59 gives C, 40 gives C, 39 gives D. |
| Public view | The public object contains exactly four items. Adding a private field to a project never changes the public object. |

All of these are implemented and passing — 33 automated rule checks (Part E, E9).

### D8. Changes after approval and clearance withdrawals

| What happens | Result | Re-review needed? |
| --- | --- | --- |
| Institution changes Q28 (summary), Q29 (photo), Q30 (caption) or Q34 (restrictions) while the project is Approved | Status returns to Submitted. The old review stays in the history. | Yes |
| Institution changes a clearance on an Approved project (for example photo Pending to Yes) | Logged. The gate re-checks. | No |
| Institution removes the photo from an Approved project | Photo clearance becomes "No photo". Logged. | No |
| Institution withdraws a clearance (Yes to No or Pending) on a Published project | Project is unpublished automatically, ICT is notified, and the event is logged. | No, but it must be cleared again |
| Institution wants to change content of a Published project | Published projects are locked. The institution asks NBTE to unpublish, then edits as in the first row. | Yes |

### D9. Public and internal data

The four public items are fixed. Two pieces of non-content metadata are also permitted, because the showcase
needs them to be navigable and shareable.

| Public (four items) | Permitted non-content metadata | Never public |
| --- | --- | --- |
| Institution name (Q1)<br>Project title (Q8)<br>Public summary (Q28), as cleared<br>Photo (Q29) with caption (Q30), only if cleared | **Category** (Q13) — used to group the showcase into fields.<br>**Public slug** — the random identifier in the public URL, in place of the reference number. | State, zone, stage; all contact details; all evidence and partnership answers; supporting documents; restrictions and clearance details; review checks, scores and remarks; the project reference number; industry partner details; enquiry notes. |

Category and slug reveal nothing about the institution's contacts, evidence, clearances or the committee's
judgement. Everything else remains internal. The public object is built by a single function and still contains
exactly four content items.

### D10. Enquiry data

| Field | Rule |
| --- | --- |
| Enquiry number | ENQ, year, serial (for example ENQ-2026-0004). The sample data uses 0001 to 0003, so the first new one is 0004. |
| Partner name, organisation, email | Required. Email format is checked. |
| Telephone | Optional. |
| Message | Required, 20 to 1,500 characters. |
| Consent | Required tick box. Without it, the form cannot be sent. |
| Status | New, Held, Routed, Responded, Closed. |
| Internal fields | IR notes, routed to, routed by and date, due date, institution response, close outcome. Never shown to the partner or the public. |

### D11. Database schema and migrations

The data lives in a hosted PostgreSQL database (Supabase). Schema changes are applied as numbered, repeatable
SQL migrations so they can be re-run safely.

| Migration | Purpose |
| --- | --- |
| 0001 schema | Core tables: institutions, profiles, projects, reviews, enquiries, notifications, activity, categories, rules, request types, role permissions, settings, app metadata. |
| 0002 seed data | Generated seed rows exported from the canonical seed definition. |
| 0003 fixes | Corrections applied after the first verification pass. |
| 0004 fixes | Further corrections; final state verified at 22 of 22 checks. |

**Conventions**

- Every table uses a text primary key matching the application's own identifiers (`proj-024`, `cat-agr`,
  `notify-seed-1`). This lets the same seed serve both the database and the offline browser mode.
- `profiles.auth_uid` is reserved for future real authentication and is not yet populated.
- Migrations must be repeatable: they may be run at any time, so "if not exists" and "on conflict" are used
  throughout.
- Draft projects carry an empty reference (a plain index rather than a unique one) so drafts can exist without a
  reference number.
- A `DATA_VERSION` constant in the application is bumped whenever the seed changes, and the verification script
  asserts it.

### D12. Data verification

The verification command runs 22 read-only checks against the live database and fails on any mismatch. It is the
gate for any seed or schema change.

| Area | Checks |
| --- | --- |
| Row counts | 25 projects (13 published), 11 institutions, 14 profiles, 8 reviews, 5 enquiries, 5 notifications, 6 activity events, 8 categories, 12 rules, 8 request types, 91 role permissions, 1 settings row, 2 app metadata rows |
| Referential sanity | Every project points at an existing institution; every review at an existing project |
| Publication invariants | Published projects have a photo flag, a photo path, photo clearance "yes" and a public slug |
| Version marker | `DATA_VERSION` matches the value the application expects |

Seed runs are repeatable: notification and activity rows use deterministic identifiers and are wiped before
upsert, so re-running the seed leaves counts unchanged. The seed has been run twice consecutively with 22 of 22
checks passing both times.

---

## Part E. The technical plan

What we build it with, how it is organised, how it is tested and deployed, and how it grows into the full
system.

### E1. Principles

1. A real database behind a familiar front end. The application reads and writes a hosted PostgreSQL database
   through a data API. A build-time switch falls back to browser storage for offline development and for the test
   suites, so tests never touch shared rows.
2. Reuse, do not reinvent. Design styling comes from the existing NBTE QA project, copied verbatim. Build and
   deployment setup comes from the existing TypeScript project.
3. Rules live apart from screens. All business rules are small, tested functions with no screen code. They carry
   over unchanged to the full system.
4. One door to the data. Screens never touch storage directly. They go through a repository abstraction with two
   interchangeable implementations. The full system swaps only that layer again.
5. Honest about its limits. Demo sign-in, permissive demo database permissions, published demo credentials, and
   no claim of real security until the full system is built.

### E2. Technology choices

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript, strict mode | Catches mistakes early. Same language as the existing TypeScript project. |
| UI framework | React with Vite | Fits a many-screen, form-heavy app. |
| Routing | React Router, single-page app | 30 routes: 5 public, 24 authenticated, 1 wildcard. |
| App state | Zustand (one versioned portal store) | Small and simple; a version marker lets stale browser data re-seed cleanly. |
| Server state | TanStack Query | Hydration, caching and debounced write-through for the database backend. |
| Forms and validation | React Hook Form with Zod | Long multi-step forms. Zod schemas double as the validation rules. |
| Styling | Plain CSS using the copied NBTE QA tokens and component classes; light and dark themes | Guarantees the same look. No new CSS framework. |
| Icons | The set the NBTE QA project uses | Visual consistency. |
| Database | Hosted Supabase (PostgreSQL with a REST data API) | Shared data, relational integrity, managed backups. |
| Backend switch | A single environment variable choosing browser storage or the database | Offline development and test suites on browser storage; staging and production on the database. |
| Record storage (offline mode) | localStorage behind the repository | Simple and persistent for small JSON records. |
| File storage | Photo paths in the record; images served as static assets | Keeps attachments simple for this version; hosted storage comes later. |
| Unit tests | A fast script asserting every rule in Part D | No test-runner dependency. |
| End-to-end tests | Playwright suites: smoke, flows, UX, backend | Prove the whole story works before every demo. |
| Quality checks | ESLint, Prettier, TypeScript type check | Consistent, clean code. |
| Hosting | Cloudflare Pages | Static hosting, preview deployments, SPA fallback. |
| Source control | GitHub, public repository | Review history and optional automatic deployment. |
| Versions | Current stable releases at build time, pinned by the lockfile | Avoids stale or unsafe versions. |
| Not in this version | Auth service, row-level security, transactional email, object storage, monitoring | Reserved for the full system. |

### E3. Reusing the existing projects

```
NBTE QA project (Django)
Colours, spacing and fonts (design tokens)
Buttons, cards, badges, forms
Page header and list layouts
Logo and other assets
Existing TypeScript project (MIB-Hub)
Build and TypeScript configuration
Lint and test setup
Folder conventions
Cloudflare Pages deployment setup
Claude Code
Copies, renames and
adapts.
Does not reinvent.
NBTE Research Portal MVP
New screens and rules.
Same look as the NBTE QA project.
Same build and deploy as the existing
TypeScript project.
```

Figure 31. Where the new project borrows from.

The design tokens, component CSS, animations, button styles, logo suite and the confirmation dialog script are
copied **verbatim** from the NBTE QA project. This document deliberately does not list colour codes or spacing
values; the existing NBTE QA project is the source of truth for them, and copying from it is what keeps the portal
looking like part of the same family.

### E4. How the application is organised

```
Cloudflare Pages
Delivers the website files. No custom server code.

THE USER'S BROWSER
Screens
React pages and components: what people see and click.
App state
A versioned Zustand portal store plus a query cache.
Business rules
Pure TypeScript functions with no screen code:
canPublish, canTransition, makeProjectRef,
getPublicProject...
Data layer
A repository abstraction with two implementations.
  - database implementation -> hosted PostgreSQL
  - browser implementation   -> localStorage

Only the data layer differs between backends. Screens and
rules are identical.
```

Figure 32. The layers of the MVP. The data layer is the only part that changes with the backend.

| Layer | Job | May use |
| --- | --- | --- |
| Screens | Show data, collect input, call actions. | App state, rules (to explain results) |
| App state | Hold current data in memory, run actions such as submit, assign, publish. | Rules, repository |
| Business rules | Decide what is allowed and what the public may see. No screen code, no storage code. | Nothing else |
| Data layer | Read and write records. Hides where they are stored. | Database client or browser storage |

### E5. Folder structure

```
nbte-tvet-innovation/
  index.html  package.json  tsconfig.json  vite.config.ts
  README.md  DECISIONS.md  docs/PUBLISHING.md  .env.production
  public/
    _redirects                 Cloudflare Pages SPA fallback
    img/brand/                 NBTE logo suite (copied verbatim)
    img/projects/              project + category photography, credits.json
    js/dialog.js               NBTE confirmation dialog (copied verbatim)
  src/
    main.tsx  App.tsx           30 routes: 5 public, 24 authenticated, wildcard
    styles/                    tokens, components, animations, landing, portal, workflow
    rules/                     publication, transitions, validation, review,
                               enquiry, projectRef  (pure, no React)
    data/                      backend switch: config, client, sync
    store/                     versioned portal store and seeds
    guide/                     "Guide me" contextual help
    services/                  API service layer
    components/                ui / project / review / enquiry / layout
    pages/                     public, auth, dashboard, projects, reviews,
                               publications, assignments, enquiries, institutions,
                               users, notifications, industry, permissions,
                               request-types, categories, rules, settings
  supabase/
    migrations/                0001 schema ... 0004 fixes (repeatable)
    seed/portal-seed.json      machine-readable seed export
    README.md                  database workflow
  scripts/
    db/                        export, generate SQL, seed, verify
    qa/                        Playwright suites + screenshot capture
  docs/
    screenshots/               24 source screenshots
    figures/                   24 optimised figures used in this document
```

### E6. Data and storage

- Primary backend: the hosted database. Records are read at boot and hydrated into the store; writes are
  debounced and diffed before being written through, so the interface stays responsive.
- Fallback backend: browser `localStorage`, selected at build time. The test suites always run in this mode so
  they never read or write shared rows.
- Dates are stored as ISO text strings and converted only for display. This avoids the common bug where dates
  come back from storage as text but are treated as dates.
- Identifiers are application-generated text ids, identical in both backends.
- Serial numbers for project references and enquiries are worked out from the existing records as numbers
  (highest plus one), never by counting and never by comparing text.
- Versions. Each project keeps version numbers for its summary, photo, caption and restrictions. Each review
  stores the versions it saw.
- Schema version. A stored version number lets the app re-seed cleanly if the data shape changes between
  releases.
- Sample data and reset. The seed file creates the data in Part F. Re-running the seed restores it, and the
  verification script proves the result.
- Photography. Project and category images ship as static assets, with a credits file recording source and
  licence for each file.

The repository offers the same small set of actions for each kind of record: list, get, create, update, delete.
Because screens only use this interface, the full system can replace it with calls to a server without touching a
single screen.

### E7. The business rules module

| Function | What it decides |
| --- | --- |
| makeProjectRef, nextSerial | Builds NBTE/CODE/YEAR/NNNN and works out the next free number. |
| canSubmit | Whether an institution may submit (Approved only). |
| validateNoneExclusive | Whether "None" choices stand alone in Q16, Q21 and Q26. |
| validateSubmission | Full validation of the 39 answers, with plain-English messages per question. |
| canTransition | Whether a status change is allowed (table D2) and what the next status is. |
| applyContentChange | Detects changes to summary, photo, caption or restrictions, bumps versions, and decides whether the project returns to Submitted (D8). |
| canPublish | The six-point gate, returning every failed reason (D7). |
| getPublicProject | Builds the public object with exactly four content items, or nothing if the project is not publishable. Screens in the public area may use only this. |
| calculateScore, gradeFor | Total out of 100 and the A to D grade. |
| isReviewComplete, canApprove | Whether a review may be submitted and whether "Approved" is allowed. |
| canRouteEnquiry | Whether an enquiry can be routed (project Published, consent given, not already routed). |
| permissions (can, visibleFields) | What each role may see and do. One file that screens and route guards both read. |

These functions contain no React and no storage imports, so they are identical to the original specification and
are covered by the rule test suite.

### E8. Roles and access inside the interface

- Sign-in sets the current identity. The role switcher may then change it for demonstration.
- Route guards send someone to their own home screen if they open a page their role may not use.
- Buttons and data are filtered through the single permissions file (table D3). Hidden when a role may never do
  something; disabled with an explanation when it is only temporarily unavailable.
- Public screens receive data only from getPublicProject. Never from the full project record.
- This is for demonstration. Anything in the browser can be inspected by the person using it, and the demo
  database role currently has permissive row-level security. Real enforcement needs a server and comes with the
  full system.

### E9. Testing plan

| Level | Suite | What is checked | Result |
| --- | --- | --- | --- |
| Rules | Rule test script | Every case in D7 and D2, reference numbers, serials, scoring, "None" exclusivity, public view | 33 of 33 pass |
| Smoke | Browser smoke suite | Landing, guide dock, notifications, mobile overflow, console errors | 23 of 23 pass |
| Flows | End-to-end flow suite | Submit, assign, review, gate, publish, enquiry | 18 of 18 pass |
| UX | Browser UX suite | 39-question wizard, theme switching, click-outside, mobile layout | 22 of 22 pass |
| Backend | Backend connectivity suite | The same smoke flow against a database-mode build | 7 of 7 pass |
| Data | Verification script | 22 read-only checks against the live database | 22 of 22 pass |
| Responsive | Manual and Playwright | Phone width (390 px and 320 px), tablet and desktop | No sideways scrolling; buttons easy to tap |
| Keyboard | Manual | Every flow without a mouse; dialogs trap and return focus | Nothing unreachable |
| Contrast | A contrast checker tool | Text, labels, status chips, borders on inputs | Meets WCAG AA; values are measured, not assumed |
| Console | All suites | Zero console errors and zero page errors on every route | 0 errors |

### E10. Accessibility and performance

- Real buttons, links, headings and lists. Every field has a label; errors are announced and linked from a
  summary.
- Status is never shown by colour alone: each chip also carries text.
- Visible focus on every control. Dialogs move focus in, keep it inside, and return it on close.
- Touch targets at least 44 px tall on phones. Wide tables scroll inside their own container.
- Routes load on demand (code splitting) and images load lazily, so the first screen appears quickly. Target:
  first useful screen in about three seconds on an ordinary mobile connection, checked with Lighthouse.

### E11. Deploying on Cloudflare Pages

| Item | Value |
| --- | --- |
| GitHub repository | https://github.com/Muhammadbugaje/nbte-tvet-innovation (public) |
| Cloudflare Pages project | nbte-tvet-innovation |
| Production address | https://nbte-tvet-innovation.pages.dev |
| Build command | npm run build |
| Output directory | dist |
| SPA fallback | public/_redirects |
| Deploy command | npx wrangler pages deploy dist |

**Procedure**

1. Commit and push to `main` on GitHub.
2. Build: `npm run build`.
3. Deploy: `npx wrangler pages deploy dist`.
4. Verify: run the backend connectivity suite against the production address.

**Notes**

- The production address always serves the newest deployment. Per-deployment addresses of the form
  `https://<hash>.nbte-tvet-innovation.pages.dev` are frozen snapshots and must not be shared as "the link".
- Connecting the repository in the Cloudflare dashboard (build command `npm run build`, output `dist`) enables
  automatic deployment on every push; until then the deploy step is run by hand.
- Every branch and pull request can receive its own preview link for review.
- Add noindex to the page head and a robots.txt that disallows crawling, so the demo stays out of search results.
- Never place anything secret in a variable whose name starts with `VITE_`, because those values are visible in
  the built files. The publishable key is designed to be public; the database password is never committed.
- To undo a bad release, redeploy an earlier deployment from the Pages dashboard or roll the repository back.

### E12. Security and honesty notes

| Topic | In this version | In the full system |
| --- | --- | --- |
| Sign-in | Email and password demo sign-in; credentials published in this document | Real accounts, hashed passwords, sessions that expire, reset flow |
| Who can see what | Controlled in the interface only; visible to anyone inspecting the browser | Enforced on the server for every request, plus database row-level security |
| Database access | A publishable key ships to the client; the demo role has permissive row-level security | Restricted policies per table and per role; privileged key kept server-side |
| Data | Shared rows in a managed database; content is fictional | Real data with backups and a retention policy |
| Files | Static image assets with a credits file recording provenance | Hosted storage, scanning, larger limits |
| Spam | Hidden trap field on the enquiry form | Rate limits and stronger checks |
| Email | Previews only | Real email through a provider |
| Audit trail | Activity rows in the database | Tamper-resistant server log |
| Secrets | Database password never committed; only the publishable key is in the build | Secrets in a server-side store only |

### E13. The path to the full system

Feedback on this version decides what is built next. The plan is to keep what works and replace only what must
change:

- Kept as is: the screens, the business rules and their tests, the look and feel, the six-point gate, the
  four-item public projection.
- Already in place in this version: a hosted database instead of browser-only storage; sign-in instead of a role
  menu; a repeatable migration and seed pipeline instead of a static seed; named test suites and a verification
  script instead of ad-hoc checks.
- Replaced next: demo sign-in becomes real authentication; interface permissions become server-side enforcement
  and row-level security; static photo assets become hosted file storage; email previews become real email.
- Added next: rate limits, backups and monitoring, tamper-resistant audit logging, and compliance with the Nigeria
  Data Protection Act 2023.
- Decided with NBTE ICT: whether the back end becomes part of the existing NBTE Django system or a separate
  service, and what hosting and data-location requirements apply.
- No build time estimate is given here. It will be made after the MVP feedback, when the final list of changes is
  known.

### E14. Definition of done for the MVP

| Check | Done when | Status |
| --- | --- | --- |
| Workflow | All screens work for all roles. A project can travel from draft to published to enquiry routed. | Met — 18 of 18 flow checks |
| Rules | All tests in Part D pass. The gate blocks and unblocks exactly as in the demo. | Met — 33 of 33 rule checks |
| Public privacy | The showcase and project page show only the four items; addresses contain no reference number. | Met |
| Data | Database seeded and verified; the seed is repeatable. | Met — 22 of 22 verification checks |
| Demo | The browser suites pass on a fresh seed. | Met — 23, 18, 22 and 7 checks |
| Look | Matches the NBTE QA project; design system copied verbatim. | Met |
| Devices | Usable at phone, tablet and desktop widths with no horizontal overflow. | Met — 390 px checked |
| Access | Keyboard operable; contrast checked; no colour-only meaning. | Met |
| Live | Deployed on Cloudflare Pages with noindex. | Met — production address serving the latest build |
| Honesty | README states clearly the authentication and row-level-security limits. | Met |
| Documentation | This specification, with screenshots and evidence. | Met — this document |

---

## Part F. Sample data, demo script and feedback

Everything needed to present the MVP to NBTE and collect useful feedback.

### F1. Sample data

All people, contacts and projects below are fictional. Institution names are used only for realism.

**Institutions (11 seeded)**

| Institution | Code | Portal status | Notes |
| --- | --- | --- | --- |
| Yaba College of Technology | YAB | Approved for submission | Featured project: AI Crop Disease Detection |
| Kaduna Polytechnic | KDP | Approved for submission | Featured project: Solar Mini-Grid |
| Federal Polytechnic Bauchi | FPB | Approved for submission | Hub status: under consideration |
| Federal Polytechnic Kaura Namoda | FPTK | Approved for submission | Hub status: approved |
| Auchi Polytechnic | AUC | Approved for submission | |
| The Polytechnic Ibadan | IBD | Approved for submission | |
| Kaduna State Polytechnic | KSP | Approved for submission | |
| Sample Suspended Institution | SSI | Suspended | Reason: pending compliance review |

**Categories (8)**

Research output · Innovation or prototype · Research product · Environmental Science · Health Sciences ·
Renewable Energy · Agriculture · Information Technology

**Demo accounts (14 seeded)**

| Role | Email | Password |
| --- | --- | --- |
| Superadmin | admin@nbte.gov.ng | admin123 |
| NBTE Desk Officer | desk@nbte.gov.ng | desk123 |
| IR Officer | ir@nbte.gov.ng | ir123 |
| Review Committee | review@nbte.gov.ng | review123 |
| ICT Publisher | ict@nbte.gov.ng | ict123 |
| Institution Desk Officer | inst@nbte.gov.ng | inst123 |
| Industry Partner | powergrid@powergrid.ng | power123 |
| Industry Partner | agrovet@agrovet.ng | agro123 |

**Projects (25 seeded; 13 published)**

Two featured projects appear at the top of both the landing page and the showcase:

| Reference | Project | Status | Why it is in the demo |
| --- | --- | --- | --- |
| NBTE/YAB/2026/0003 | AI Crop Disease Detection for Smallholder Farms (Yaba College of Technology) | Published, featured | The first thing a visitor sees. |
| NBTE/KDP/2026/0002 | Solar Mini-Grid Powering Off-Grid Communities (Kaduna Polytechnic) | Published, featured | The second featured project. |
| — | Community Air Quality Monitor and Low-Cost Sensor Network | Published | Fills the showcase. |
| — | Smartphone Microscope Adapter for Rural Clinics | Approved, photo clearance Pending | The key moment: the gate blocks publication. |
| — | Automated Livestock Feeding System | Hold | Shows the reviewer's note and the resubmit path. |
| — | Biogas Digester for Hostel Kitchens | Submitted | The NBTE desk assigns it live. |

The remaining seeded projects fill the showcase across all eight categories. Other seeded rows: 8 reviews, 5
enquiries, 5 notifications, 6 activity events, 12 rules, 8 request types, 91 role permissions, 1 settings row, 2
app metadata rows.

Enquiries: ENQ-2026-0001 (New), ENQ-2026-0002 (Routed), ENQ-2026-0003 (Responded), and two more. Because
references are already allocated, the next project submitted live receives the next free serial for its
institution, and a new enquiry receives the next enquiry number.

### F2. The 10-minute demo script

Before starting: confirm the verification script reports 22 of 22, open the site in two browser tabs (one as the
institution, one for staff roles), and have the screenshots in the appendix open as a backup.

| Time | Scene | What you do | What you say | What NBTE should notice |
| --- | --- | --- | --- | --- |
| 0:00 | Introduction | Open the landing page and scroll it. | This walks through one project from submission to the public showcase and an industry enquiry. | Photographic hero; featured projects; field tiles. |
| 0:45 | Sign in | Sign in as the institution desk officer. | Every institution has its own account; staff have theirs. | The institution sees only its own projects. |
| 1:15 | 1. Allowed and suspended | Show the dashboard. Switch to the suspended institution. | An approved institution can submit. A suspended one cannot, and is told why. | Rule enforced; clear message. |
| 2:00 | 2. Submitting | New submission, use "Fill sample answers". Show locked fields. On Q16 tick "None yet" plus another box to show the error. Show Q32 and Q33. Submit. | Details are pre-filled and locked. "None" cannot be mixed with other choices. The institution states what is cleared. | A permanent reference number; the project locks afterwards. |
| 3:30 | 3. Assigning | Sign in as the NBTE desk officer, open the assignment queue, assign a waiting project. | The NBTE desk sees what is waiting, oldest first, and assigns a reviewer. | Nothing waits unnoticed. |
| 4:15 | 4. Reviewing | Sign in as the reviewer, open a queued project, answer the last two checks, choose Approved, submit. Then open a Hold project to show the note. | Ten checks, optional scoring, a decision. A Hold tells the institution exactly what to fix. | Structured, recorded decisions. |
| 5:30 | 5. The gate blocks | Sign in as the ICT publisher, open the gate for the smartphone microscope project. Point to the amber line, the red box and the grey button. | This is approved by the committee, but the photo clearance is still Pending, so publishing is blocked, and the reason is spelled out. | The key control: approved is not public. |
| 7:00 | 6. Fix and publish | Press Request clearance update. As the institution, set Q33 to Yes. As ICT: the gate is green; publish; confirm. | Once the institution clears the photo, the gate opens. Publishing is a deliberate act with a confirmation. | Before and after contrast. |
| 8:00 | 7. The public view | Sign out. Open the landing page and the showcase. Open a project page. | The public sees four things only. No contacts, scores, evidence or reference number. | Strict data minimisation. |
| 8:45 | 8. An enquiry | Press Enquire, fill and send. Sign in as the IR officer, open the inbox, route the enquiry. | Enquiries come to NBTE, not the institution. NBTE routes it, with the partner's consent. | NBTE stays in control. |
| 9:30 | 9. Configuration | As the superadmin, open Settings. | NBTE can change categories, rules and permissions without a developer. | Configuration is live and logged. |
| 10:00 | Close | Return to the landing page. | Everything you saw is live at the link above; the source is on GitHub. | Invitation to try it. |

**Likely questions**

| Question | Suggested answer |
| --- | --- |
| Can institutions see the scores? | Not in this version. Whether they should is a decision for NBTE (see F5). |
| What if a published project's clearance turns out to be wrong? | ICT unpublishes it at once. It disappears from the showcase and the action is logged. |
| Can the public filter by state or category? | Category yes — it reveals no more than the four cleared items. State no, because it narrows institutions in a way NBTE has not approved. |
| How do we know an enquiry is genuine? | The IR officer reviews every enquiry first, and can close spam with a reason. |
| Does it detect duplicate submissions? | Not automatically. Reviewers would notice, and duplicate detection can be added. |
| Can we load our real institutions? | Yes. The export and seed commands replace the sample list with NBTE's. |
| Is the data secure? | This version ships a publishable key and permissive row-level security for the demo. Server-side enforcement comes next — see E12 and E13. |
| How long will the full system take? | We will estimate after your feedback, once we know what changes. |

**If the live demo fails**

- Re-run the verification script — it will say exactly what is out of sync.
- Switch to the second browser tab or profile that was prepared in advance.
- Use the backup screenshots in the appendix, especially the blocked gate and the public page.

### F3. What to ask after the demo

1. Are the terms and labels right (category names, status names, "clearance")?
2. Is anything missing from the 39 questions, or anything that should be removed?
3. Do the 10 checks and the scoring match how the committee really works?
4. Is the publication gate strict enough, or too strict?
5. Does routing enquiries through the IR officer match NBTE's policy?
6. Which roles are missing, and who should see scores and remarks?
7. Is the public page what NBTE wants to show the country?
8. What would stop institutions from using this?

### F4. Decisions needed from NBTE

| Decision | Why it matters | Current default |
| --- | --- | --- |
| Are the 39 questions final? | Changing the form later affects review and data. | As in Part D; implemented and awaiting confirmation |
| Are the 10 checks and the scoring right? | Defines how projects are judged. | As in Part D; implemented and awaiting confirmation |
| Who may grant clearance at an institution, and what proof is needed? | The gate relies on the institution's word. | Authorising officer name, designation and reference typed in; policy unconfirmed |
| Who gives the final publish approval? | Single point of control. | ICT publisher, after committee approval |
| Should institutions see scores and remarks? | Transparency against candour. | No; open question |
| Default review time and enquiry response time | Sets expectations and reminders. | 14 days and 7 days (not shown publicly) |
| Should the showcase get state or zone filters? | Useful, but reveals more than four cleared items. | Category filter added; state and zone off |
| One reviewer per project, or several? | Affects the workflow and scoring. | One |
| How long are rejected and withdrawn projects kept? | Data protection under the Nigeria Data Protection Act 2023. | Kept; policy to be decided |
| Hosting and data-location rules for the live system | The demo uses Cloudflare and Supabase; the live system may have rules. | Demo only |
| Join the existing NBTE Django system, or stand alone? | Decides the back-end plan. | Decided after feedback |
| Enable automatic deployment from GitHub? | Determines whether a push updates the site. | Manual deploy for now; one dashboard setting to enable |
| Confirm the licence of the eight category photographs | The credits file flags them as provenance unknown. | Used pending confirmation; confirm or replace before production |

---

## Part G. Build brief, milestones and delivery record

### G1. Ground rules

1. Inspect before building. Open the NBTE QA project and the existing TypeScript project first. Write reuse notes
   before any screen.
2. Copy, do not reinvent. Reuse design tokens, component CSS, layouts, assets, build, lint and deploy
   configuration. Invent no new colours, spacing or fonts.
3. TypeScript strict mode. No `any` types.
4. Rules first. Implement the functions in E7 in the rules folder with no React or storage imports. Write the
   Part D tests before the screens that use them.
5. One door to the data. Screens and state use the repository abstraction only, never browser storage or the
   database client directly.
6. Public pages may use only the output of getPublicProject.
7. Dates are ISO strings. Serial numbers are computed as numbers. Identifiers are text ids shared by both
   backends.
8. The backend switch is load-bearing. Any new data access must work in both modes and must not break the test
   suites.
9. Seeds and migrations must be repeatable. Re-running the seed or an applied migration must be safe. Require 22
   of 22 verification checks before pushing.
10. Fictional data only, noindex on every page, no secrets in `VITE_` variables.
11. No custom server code, no real email, no analytics in this version.
12. When something is ambiguous, choose the simplest reading, record it in DECISIONS.md, and keep going. Stop only
    if truly blocked.

### G2. Milestones and acceptance

| # | Milestone | Accepted when | Status |
| --- | --- | --- | --- |
| M0 | Setup: TypeScript and Vite configuration, NBTE QA styling copied, empty app deployed to a Pages preview. | The preview loads with NBTE styling and noindex. | Delivered |
| M1 | Domain types and business rules with tests (Part D). | All rule tests pass. | Delivered — 33 of 33 |
| M2 | Data layer: repository, seed data, reset. | Reload keeps data; reset restores the seed; next serial correct. | Delivered — extended to the hosted database |
| M3 | App shell: layout, role menu, permissions file, route guards, toasts, notification bell. | Each role lands on its home screen and sees only its menus. | Delivered |
| M4 | Institution flows: dashboard, wizard, project detail, activity trail, withdraw, Hold and resubmit, clearance update. | A full submission produces a correct reference; validation matches Part D. | Delivered |
| M5 | NBTE desk and review: assignment queue, institution management, review queue and form. | Assign, review, Approved, Hold and Reject all change status correctly. | Delivered |
| M6 | Publication and public: gate, publish, unpublish, showcase, enquiry form. | The gate blocks the blocked project, unblocks after clearance, and the showcase shows four items only. | Delivered |
| M7 | IR inbox and routing, email previews. | A new enquiry can be routed with a due date; email preview opens. | Delivered |
| M8 | Polish and verify: responsive, keyboard, contrast, print view, performance, browser suites, production deploy. | The definition of done in E14 is fully met. | Delivered |
| M9 | Full system: real authentication, server-side authorization and row-level security, hosted file storage, real email, monitoring. | The items in E13 are closed; a security review is passed. | Not started |

### G3. Deliverables

- The live address: https://nbte-tvet-innovation.pages.dev
- The source repository: https://github.com/Muhammadbugaje/nbte-tvet-innovation
- This specification, with 24 screenshots
- README.md: how to run, test and deploy, with demo credentials and the backend switch explained
- DECISIONS.md: every decision taken during the build, with reasons
- docs/PUBLISHING.md: the database, GitHub and Cloudflare checklist
- supabase/README.md: the full schema, seed and verification workflow
- Test evidence: five browser suites plus the 22 data checks, all green
- Photo provenance: a credits file beside the images

### G4. Report back after you test it

Run through the demo script yourself on a fresh seed, then report in this order:

1. What works, and how you checked.
2. What was borrowed, and from where.
3. What was unclear or awkward in this document, with the exact place.
4. Top ten improvements to make before the full system is built, ranked by value.
5. Known bugs and limits.

---

## Appendices

### Appendix A. Glossary

| Term | Meaning |
| --- | --- |
| MVP | Minimum viable product: the first complete version, built to be tested and improved. |
| TVET | Technical and Vocational Education and Training. |
| Desk officer | The institution's official contact person for the portal. Also a role at NBTE. |
| IR officer | NBTE Innovation and Research (industry relations) officer who handles enquiries. |
| Clearance | The institution's formal confirmation that specific content may be made public. |
| Publication gate | The six-point check a project must pass before it can go on the showcase. |
| Showcase | The public page listing published projects. |
| Reference number | The permanent internal identifier NBTE/CODE/YEAR/NNNN. |
| Slug | The random public identifier used in public URLs instead of the reference number. |
| Repository | The single piece of code through which the app reads and writes data. |
| Business rules | Small functions that decide what is allowed. They contain no screen code. |
| Cloudflare Pages | The hosting service that serves the finished website. |
| Supabase | The hosted PostgreSQL service the portal uses as its database. |
| Migration | A numbered SQL file that changes the schema. Written to be re-runnable. |
| Seed | The set of rows the demo starts with, exported from the application and loaded by script. |
| DATA_VERSION | A number the application and the seed both carry, so stale browser data can be detected and re-seeded. |
| Backend switch | The build variable choosing browser storage or the hosted database. |
| Row-level security | Database rules that decide which rows a caller may read or write. |
| Repeatable | Safe to run again: running it twice has the same effect as running it once. |
| Toast | A small pop-up message confirming an action. |

### Appendix B. Design decisions recorded in this version

| Topic | Decision | Reason |
| --- | --- | --- |
| Public information | Exactly four content items. Category and slug permitted as non-content metadata. No reference number in public links. | Keeps the promise made to institutions while keeping the showcase navigable. |
| Approval and versions | A review is tied to the version of summary, photo, caption and restrictions it saw. | Prevents content changing after approval without review. |
| Bulk approval | Not included. | Would undermine the review checklist. |
| "Publish without photo" | Not an ICT action. The institution removes the photo. | ICT never alters institutional content. |
| Reviewer access to contacts | Reviewers see contacts for projects assigned to them. | Check 7 requires a responsible contact to be identified. |
| Hold resubmission | Returns to the same reviewer. | Keeps context and avoids extra assignment work. |
| Enquiry consent | Required. | NBTE shares the partner's details with the institution. |
| Database | Hosted Supabase with a build-time switch to browser storage. | Shared data for a real demo; offline mode preserved for testing. |
| Primary keys | Text ids shared by both backends; a reserved field for future real authentication. | One seed serves both backends; real sign-in can be added without a data migration. |
| Migrations | Numbered, repeatable, never edited once applied. | The migration tool does not wrap runs in a transaction. |
| Seed identifiers | Notification and activity rows use deterministic ids and are wiped before upsert. | Makes re-seeding repeatable and counts stable. |
| Verification | 22 read-only checks must pass before any data change is pushed. | Turns "it looks right" into a repeatable gate. |
| Landing ordering | Published projects sorted newest-first, matching the showcase. | The two views must not disagree. |
| Featured projects | Two projects pinned to the top of the landing page and the showcase. | Gives the showcase an immediate focal point. |
| Photography | Real photography for the hero, field tiles and project cards, with a credits file. | A showcase of innovation must look like one. |
| Role switcher | Retained after sign-in for demonstration. | One demonstrator must be able to show every role; removed when real authorization lands. |
| Deployment | Manual deploy; the production address is the only link to share. | Per-deployment addresses go stale and confuse recipients. |
| Category photographs | The eight category plates are recorded as provenance unknown pending confirmation. | Honest provenance; flagged before production. |
| Scope kept small | Offline mode, live co-editing, charts as a product, undo and redo deferred. | Focus on a complete, reliable core. |
| Wording | Described as a functional pre-production system, not production-ready. | Demo sign-in and permissive row-level security. |
| Design values | Colours and spacing taken from the existing NBTE QA project, not defined here. | One source of truth. |

### Appendix C. What comes next

| # | Item | Why it matters |
| --- | --- | --- |
| C1 | Real authentication with hashed passwords and expiring sessions | Removes the published demo credentials |
| C2 | Database row-level security per table and per role | Stops a client with the publishable key reading or writing what it should not |
| C3 | Server-side permission enforcement | The interface checks become real checks |
| C4 | Remove the post-login role switcher | It exists only for demonstration |
| C5 | Transactional email for the nine templates | Today only previews are shown |
| C6 | Hosted file storage for photos and documents | Today images are static assets |
| C7 | Rate limiting and stronger spam protection | The enquiry form has only a trap field |
| C8 | Tamper-resistant audit log | The activity table is ordinary rows today |
| C9 | Backups, monitoring and alerting | Nothing currently watches the database |
| C10 | Nigeria Data Protection Act 2023 compliance review | Required before real personal data |
| C11 | Retention policy for rejected and withdrawn projects | Open decision in F4 |
| C12 | Automatic deployment from GitHub | Removes the manual deploy step |
| C13 | Confirm or replace the eight category photographs | The credits file flags them as provenance unknown |
| C14 | Decide Django integration versus a standalone back end | Open decision in F4 |

### Appendix D. Screenshot index

All 24 screenshots were captured from the running application with zero page errors. They are embedded in Parts
B and C above; the list here is the index.

| # | Figure | Screen |
| --- | --- | --- |
| 1 | Figure 2 | Sign-in |
| 2 | Figure 3 | Registration |
| 3 | Figure 4 | Submission wizard, step 1 |
| 4 | Figure 5 | Submission wizard, step 2 |
| 5 | Figure 6 | Assignment queue |
| 6 | Figure 8 | Review queue |
| 7 | Figure 9 | Review form |
| 8 | Figure 11 | Publication gate |
| 9 | Figure 13 | Landing page, light theme |
| 10 | Figure 14 | Landing page, dark theme |
| 11 | Figure 15 | Showcase, light theme |
| 12 | Figure 16 | Showcase, dark theme |
| 13 | Figure 17 | Landing page on a phone |
| 14 | Figure 18 | Showcase on a phone |
| 15 | Figure 20 | Enquiry form |
| 16 | Figure 21 | Enquiry confirmation |
| 17 | Figure 22 | Enquiry inbox |
| 18 | Figure 24 | Dashboard |
| 19 | Figure 25 | Project list |
| 20 | Figure 26 | Project detail |
| 21 | Figure 27 | Institution management |
| 22 | Figure 28 | Notification centre |
| 23 | Figure 30 | Administrative configuration |
| 24 | Figure 29 | "Guide me" contextual help |

---

*End of specification. Live at https://nbte-tvet-innovation.pages.dev*

# NBTE TVET Research and Innovation Portal: MVP Specification and Build Guide

NATIONAL BOARD FOR TECHNICAL EDUCATION  ·  INNOVATION AND RESEARCH

NBTE TVET Research  
and Innovation Portal  
MVP specification and build guide  
A working front-end prototype for stakeholder testing and feedback

**What is inside**

- A. Summary (two pages)
- B. The plain-English walkthrough, with diagrams
- C. Every feature explained in detail, with wireframes
- D. Rules, questions, roles and test cases
- E. The technical plan: technology, reuse, deployment
- F. Sample data, 10-minute demo script, feedback questions
- G. Build brief for Claude Code

> Version 1.1  ·  December 2026  ·  Draft for stakeholder review

All people, contacts and projects mentioned are fictional sample data.

**Contents**

- Part A. Summary — 5
- A1. What this is — 5
- A2. The problem and the answer — 5
- A3. At a glance — 5
- A4. The six rules the whole system enforces — 5
- A5. What the MVP includes, and what it does not — 6
- Part B. The plain-English walkthrough — 7
- Step 1. The institution is allowed to submit — 7
- Step 2. Filling in the form — 7
- Step 3. Submitting — 7
- Step 4. Assigning a reviewer — 8
- Step 5. Reviewing and deciding — 8
- Step 6. Approved does not mean public — 8
- Step 7. The public showcase — 9
- Step 8. Industry enquiries — 10
- Step 9. If things change later — 10
- Part C. The features in detail — 11
- F1. Role switcher and demo controls — 11
- F2. Institution dashboard — 11
- F3. Submission wizard (39 questions, 4 steps) — 12
- F4. Project reference numbers — 12
- F5. Project detail and activity trail — 13
- F6. Assignment queue (NBTE desk officer) — 13
- F7. Review queue (reviewer) — 13
- F8. Review form (checklist, scoring, decision) — 13
- F9. Hold and resubmission — 14
- F10. Publication queue and publication gate (ICT publisher) — 14
- F11. Public showcase — 15
- F12. Industry enquiry form — 16
- F13. Enquiry inbox and routing (IR officer) — 16
- F14. Institution management (NBTE desk officer) — 17
- F15. Notifications, email previews, printing and filters — 17
- Priority summary — 17
- Part D. Rules and data reference — 18
- D1. Project statuses — 18
- D2. Allowed status changes — 18
- D3. Who can do what — 19
- D4. The 39 questions — 19
- D5. Choice lists — 21
- D6. Review: checks, scoring and decision — 21
- D7. The publication gate: exact rules and test cases — 22
- D8. Changes after approval and clearance withdrawals — 23
- D9. Public and internal data — 23
- D10. Enquiry data — 23
- Part E. The technical plan — 24
- E1. Principles — 24
- E2. Technology choices — 24
- E3. Reusing the existing projects — 25
- E4. How the application is organised — 25
- E5. Folder structure — 26
- E6. Data and storage — 26
- E7. The business rules module — 27
- E8. Roles and access inside the interface — 27
- E9. Testing plan — 28
- E10. Accessibility and performance — 28
- E11. Deploying on Cloudflare Pages — 28
- E12. Security and honesty notes — 29
- E13. The path to the real system — 29
- E14. Definition of done for the MVP — 29
- Part F. Sample data, demo script and feedback — 30
- F1. Sample data — 30
- F2. The 10-minute demo script — 30
- F3. What to ask after the demo — 32
- F4. Decisions needed from NBTE — 32
- Part G. Build brief for Claude Code — 33
- G1. Ground rules — 33
- G2. Milestones and acceptance — 33
- G3. Deliverables — 33
- G4. Report back after you test it — 34
- Appendices — 35
- Appendix A. Glossary — 35
- Appendix B. Design decisions recorded in this version — 35

## Part A. Summary

Everything you need in two pages. The rest of the document explains each point in detail.

### A1. What this is

The NBTE TVET Research and Innovation Portal is a website where Nigerian technical and vocational (TVET)
institutions submit their research and innovation projects to NBTE. A review committee assesses each project. If a
project is approved and the institution has formally cleared its content, a short public summary appears on a
national showcase. Industry partners who are interested send an enquiry, which goes to NBTE first and is then
passed to the institution.

This document specifies the MVP (first working version). It is a complete, clickable web application that runs
entirely in the browser, hosted on Cloudflare Pages, using fictional sample data. Its purpose is to let NBTE staff
walk through the whole process, test every rule, and tell us what to change before the full system (real logins, a
database, real file storage and email) is built.

### A2. The problem and the answer

| The problem today | What the portal does about it |
| --- | --- |
| TVET institutions produce research and prototypes that rarely reach industry or national attention. | A public showcase of NBTE-reviewed projects, one place to look. |
| NBTE has no single place to receive, review and track institutional innovation. | One structured submission form, one review process, a full activity trail. |
| Institutions worry about releasing intellectual property or unfinished claims. | Only four items can ever be public, and only after the institution clears them in writing. |
| Industry partners do not know whom to contact. | An Enquire button. NBTE's Innovation and Research officer routes it, with the partner's consent. |

### A3. At a glance

| Item | Detail |
| --- | --- |
| Who uses it | 6 roles: institution desk officer, NBTE desk officer, committee reviewer, ICT publisher, IR (industry relations) officer, and public visitor / industry partner. |
| Screens | 14 screens (pop-ups included), listed in Part C. |
| Submission | A 39-question form in 4 steps, with auto-save and clear error messages. |
| Review | 10-point checklist, optional scoring on 10 criteria (grades A to D), and a decision: Approved, Hold or Reject. |
| Publication | A 6-point publication gate. If any check fails, the Publish button is disabled and every reason is shown. |
| Public information | Exactly 4 items: institution name, project title, public summary, photo with caption. |
| Technology | TypeScript web app, front end only, deployed on Cloudflare Pages. Details in Part E. |
| Reuse | Look and feel copied from the existing NBTE QA project. Build and deploy setup copied from the existing TypeScript project. |
| Data | Stored in the visitor's own browser. Fictional only. A Reset button restores the sample data. |
| Demo | A 10-minute guided script in Part F, plus a ready-made build brief for Claude Code in Part G. |

### A4. The six rules the whole system enforces

1. Approved is not the same as public. A project must be approved by the committee and cleared by the
institution before it can be published.
2. Only four things are ever public: institution name, project title, public summary, and photo with caption.
3. “Pending” always blocks. If a clearance is still pending, the Publish button stays disabled.
4. Changes after approval are caught. If the summary, photo, caption or restrictions change, the project
returns for re-review. If a clearance is withdrawn, a published project comes down automatically.
5. Industry goes through NBTE. Enquiries land with the IR officer, who routes them to the institution only if
the partner has given consent.
6. Everything important is logged: who did what, in which role, and when.

### A5. What the MVP includes, and what it does not

| Included in the MVP | Not included (comes with the full system) |
| --- | --- |
| All 14 screens and all 6 roles (switched with a menu) | Real usernames, passwords and server-side security |
| The full workflow from draft to published to enquiry | Real emails (the MVP shows email previews instead) |
| All validation rules, version checks and the publication gate | A server database shared between users |
| Photo and document attachment (stored in the browser) | Real file hosting and virus scanning |
| Activity trail, notifications, print-friendly project view | Analytics charts, bulk actions, offline mode, live co-editing |
| Sample data, a Reset button, and a “fill sample answers” shortcut | Multiple languages |

**Please read**

The MVP is a functional prototype, not a production system. Because everything runs in the browser,
anyone with the demo link can see all data in it. For that reason, only fictional names, contacts and projects
are used, and a visible “DEMO: fictional data” ribbon appears on every page.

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
“Approved” label and an active New submission button. If an institution has been suspended, the button is
switched off and a red banner explains why and tells the officer to contact NBTE.

### Step 2. Filling in the form

The form has 39 questions in four steps: Institution and contacts, Project stage and evidence, Partnership
and next steps, and Public content and clearance. Details about the institution are filled in automatically and
locked, so nobody can mistype them. The form saves itself every 30 seconds, so work is never lost, and Musa can
leave and come back later.

The last step matters most. Musa writes a short public summary (two or three sentences in plain language) and
optionally adds a photo and caption. He then states whether the summary and the photo are cleared for public
release: Yes, No or Pending. He lists any restrictions (for example a patent filing) and ticks three declarations to
confirm the information is accurate and authorised.

### Step 3. Submitting

When Musa presses Submit, the system checks every answer. If something is missing or wrong, it lists the
problems, with links to each one. If everything is fine, the project receives a permanent reference number such as
NBTE/FPB/2026/0004 (NBTE, institution code, year, serial number). The project can no longer be edited, but
Musa can withdraw it while it is still waiting or under review.

### Step 4. Assigning a reviewer

The NBTE desk officer sees new submissions in an assignment queue, oldest first, with an amber warning after
seven days. She picks a committee reviewer and a due date. The project moves to Under review and the
reviewer is notified.

### Step 5. Reviewing and deciding

The reviewer, Dr Fatima Bello, reads the full project and any supporting documents. She answers ten checks with
Yes, No or Not applicable (for example, “Is the problem clearly described?” and “Has the institution cleared the
exact summary for publication?”). She may also score ten criteria from 0 to 10, which produces a grade from A to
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

Figure 2. Every status a project can have, and how it moves between them.

### Step 6. Approved does not mean public

This is the idea that makes the portal trustworthy. After approval, the project goes to the ICT publisher, who
opens the publication gate. The gate runs six checks. It is deliberately strict: even a project that the committee
loved cannot go live if, for instance, the institution has not yet cleared the photo.

```
1
Is the project status “Approved”?
no
yes
2
Is the summary clearance “Yes”?
no
yes
3
Photo: if a photo is uploaded its clearance must be “Yes”; if
there is no photo the clearance must be “No photo”.
no
yes
4
Is the restrictions box filled in? (“None” counts as filled.)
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
“Photo clearance is Pending. It must be Yes when
a photo is uploaded.”
all six yes
CAN PUBLISH
The Publish button is enabled. The ICT publisher confirms, and the
project goes live.
```

Figure 3. The publication gate. One failed check blocks publication, and all failed checks are listed together.

Example. The Smartphone Microscope project is approved, but its photo clearance is still Pending. The gate
shows five green ticks and one amber warning, the Publish button is grey, and a red box explains: “Photo
clearance is Pending. It must be Yes when a photo is uploaded.” The publisher presses Request clearance
update. The institution then sets the photo clearance to Yes (or removes the photo). The gate turns green, the
Publish button wakes up, and the publisher confirms.

### Step 7. The public showcase

Anyone can open the showcase without signing in. It shows project cards with a photo (or a placeholder), title,
institution and a short summary, and has a search box. Opening a card shows the full cleared summary. Nothing
else is visible: not contacts, scores, evidence, limitations, partnerships, restrictions, or the internal reference
number.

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

Figure 4. What the public sees (left) and what always stays inside NBTE (right).

### Step 8. Industry enquiries

An interested company clicks Enquire, fills in a short form (name, organisation, email, message) and ticks a
consent box allowing NBTE to share the details with the institution. The enquiry arrives in the IR officer's inbox.
The IR officer reads it, adds private notes, and routes it to the institution's desk officer with a due date. The
institution replies, the IR officer records the reply and finally closes the enquiry with an outcome (for example,
partnership started or partner withdrew).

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

Figure 5. The life of an enquiry.

### Step 9. If things change later

- The ICT publisher can unpublish a project (with a reason). It vanishes from the showcase immediately and
returns to Approved.
- If the institution withdraws a clearance on a published project, it is unpublished automatically.
- If an approved project's summary, photo, caption or restrictions are edited, it goes back to Submitted so the
committee can look at the new version.

Every one of these actions is written to the project's activity trail with who, role, time and what changed.

## Part C. The features in detail

Each feature: why it exists, what the user sees, and the rules it follows.

The map below shows every screen and who can reach it. Features are numbered F1 to F15 and are explained one
by one after the map. Priority: Must means the MVP is not complete without it. Should means it is built if time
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
Showcase
Project pop-up
Enquiry form
14 screens in total. Pop-ups count as screens. “Project detail” is one screen that changes its buttons by role.
```

Figure 6. Screen map by role.

### F1. Role switcher and demo controls

Priority: Must. Why: lets one person experience every role without logins.

**What the user sees**

- A top bar with the NBTE-style header and a permanent ribbon: “DEMO: fictional data”.
- A role menu with six identities. Choosing one opens that role's home screen.
- A Reset demo data button (asks for confirmation) and a Help button that explains the current screen in a few
lines.
- On the submission form only: a Fill sample answers shortcut so demos are fast.

**Rules**

- Menus, buttons and data change with the role, following the permissions table in Part D.
- This is a demonstration of access rules in the interface. Real sign-in and server-side enforcement belong to the
full system.
- Data survives page reloads in the same browser. Reset restores the original sample data.

### F2. Institution dashboard

Priority: Must. Why: gives the desk officer one place to see the institution's status and every project.

**What the user sees**

- Institution name, state, zone and a coloured portal status label.
- Hub status and hub support needs (read-only; NBTE maintains them).
- A list of projects: reference (or “Draft”), title, status label, date and an action button.
- A New submission button and a short empty-state message if there are no projects.

**Rules**

- Approved: button active. Suspended: red banner with the reason, button disabled with a tooltip. Inactive: grey
banner “not yet activated”.
- Projects on Hold show an “Action needed” label and the reviewer's note.
- An institution only ever sees its own projects.

```
NBTE Research Portal      DEMO: fictional data
Institution officer
Federal Polytechnic Bauchi
Bauchi State  ·  North East
Approved for submission
Hub status: under consideration
+ New submission
Projects (4)
NBTE/FPB/2026/0001
Solar-Powered Water Purification System
Published
NBTE/FPB/2026/0002
Low-Cost Smartphone Microscope Adapter
Approved
NBTE/FPB/2026/0003
Automated Livestock Feeding System
On hold: action needed
1
2
3
```

Figure 7. Institution dashboard wireframe. 1: portal status. 2: new submission button. 3: project list with status labels.

### F3. Submission wizard (39 questions, 4 steps)

Priority: Must. Why: collects everything NBTE needs in a consistent, checkable form.

**What the user sees**

- A progress bar across four steps, with Back, Save draft and Next buttons.
- Locked, pre-filled institution details (Q1 to Q7) shown with a padlock.
- Helpful hints under each question, and a character counter on the public summary.
- A summary of errors at the top of a step, with links to each problem, and inline messages under each field.

**Rules**

- Auto-save every 30 seconds and whenever a step changes. Save draft returns to the dashboard.
- Q23 and Q24 appear only if Q22 is not “None”. Q30 (caption) is required only if a photo is added.
- If no photo is added, Q33 becomes “No photo” automatically and is locked.
- Q16, Q21 and Q26 each have a “None” choice that cannot be combined with other choices.
- Public summary: 2 to 3 sentences recommended, hard limit 600 characters.
- Files (MVP limits because they live in the browser): photo JPG or PNG up to 5 MB; up to 3 supporting documents
(PDF or Word), 5 MB each.
- The submission date (Q39) is filled in automatically at submission and cannot be edited.
- Submit runs full validation, then creates the reference number and sets the status to Submitted.

### F4. Project reference numbers

Priority: Must. Why: gives every project a permanent, unique identity for tracking.

**What the user sees**

- A reference like NBTE/FPB/2026/0004 shown on internal screens after submission.
- Drafts show “Draft” instead of a number.

**Rules**

- Format: NBTE / institution code / year / serial, with the serial padded to at least four digits.
- The serial is the highest existing serial for that institution and year, plus one. It is never reused, even if a project
is withdrawn.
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
- The activity trail records create, edit, submit, assign, review, clearance change, publish, unpublish and enquiry
routing: who, role, time, and old to new value for status and clearance changes.
- Buttons by role: institution (edit draft, submit, withdraw, update clearance), NBTE desk (assign), reviewer (start
review), ICT (open publication gate).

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
- Approved is blocked if any of checks 1 to 7 is “No”. Checks 8 to 10 may be “No” only with the matching reason
code (“Clearance pending” or “Restricted content”); the publication gate then holds the project until it is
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
- Buttons: Publish to showcase, Request clearance update, and (on published projects) Unpublish.

**Rules**

- Publish is disabled until all six checks pass. Its tooltip lists the reasons.
- Publishing asks for confirmation, showing the four items that will become public. It then sets the status to
Published, creates a random public link (not the reference number), and notifies the institution.
- Request clearance update sends the institution a message and logs it. The ICT publisher cannot change
clearances. If a photo cannot be cleared, the institution may remove it; removing a photo never needs
re-review.
- Unpublish needs a reason, returns the project to Approved, removes it from the showcase at once, and notifies
the institution.

```
Publication gate:  NBTE/FPB/2026/0002
Low-Cost Smartphone Microscope Adapter
Approved by committee  ·  Federal Polytechnic Bauchi
Project status is Approved
Summary clearance is Yes
Photo clearance is Pending
Restrictions box is filled in
All 3 declarations ticked
Approved version is still current
What will be published
photo
Project title
Institution name
Only these four items appear on the public page.
CANNOT PUBLISH
Photo clearance is Pending. It must be Yes when a photo is uploaded.
Publish to showcase (disabled)Request clearance update
```

Figure 8. Publication gate wireframe, showing a blocked project. The checklist is on the left, the live preview on the right, then the
red reasons box and the buttons.

### F11. Public showcase

Priority: Must. Why: is the shop window. It must be attractive and must never reveal more than four items.

**What the user sees**

- A short introduction, a keyword search box and a grid of project cards (nine per page, newest first).
- A pop-up with the full cleared summary, large photo and caption, and an Enquire button.
- A short “About this showcase” paragraph. No NBTE staff menus.

**Rules**

- Search looks at title, institution and summary only. There are no state, zone or category filters in this
version; NBTE can decide later whether to add them.
- The pop-up shows exactly the same summary text that was cleared. Nothing extra is added.
- The page asks search engines not to index it while it is a demo.
- Sharing uses the random public link. The reference number is never in it.

```
NBTE TVET Research and Innovation Showcase
Innovation from Nigerian TVET institutions
Reviewed by NBTE. Interested in a project? Send an enquiry.
Search title, institution or summary
photo or placeholder
Solar-Powered Water
Purification System
Federal Polytechnic Bauchi
Learn moreEnquire
photo or placeholder
Poultry House Climate Controller
Federal Polytechnic Kaura Namoda
Learn moreEnquire
photo or placeholder
Low-Cost Smartphone
Microscope Adapter
Federal Polytechnic Bauchi
Learn moreEnquire
```

Figure 9. Public showcase wireframe.

### F12. Industry enquiry form

Priority: Must. Why: gives interested partners a safe, simple way to reach NBTE.

**What the user sees**

- A pop-up with name, organisation, email, optional telephone, message and a consent tick box.
- A confirmation with an enquiry number such as ENQ-2026-0042.

**Rules**

- Name, organisation, email, message (20 to 1,500 characters) and consent are required. Email format is
checked.
- Consent text: “I agree that NBTE may share these contact details with the institution for the purpose of this
enquiry.”
- A hidden spam trap field rejects automated submissions. Stronger spam protection (rate limits) belongs to the
full system.
- The confirmation makes no promise about reply time; response targets are an NBTE decision.

### F13. Enquiry inbox and routing (IR officer)

Priority: Must. Why: keeps NBTE in control of every industry conversation.

**What the user sees**

- Tabs with counts: New, Held, Routed, Responded, Closed.
- A detail panel with project information, partner details, message, consent status and private notes.
- Buttons: Route to institution, Hold for more information, Close (with outcome), Add institution response, Send
follow-up reminder.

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

### F15. Notifications, email previews, printing and filters

Priority: Should. Why: shows how the real system will communicate, without sending anything.

**What the user sees**

- A short pop-up message (toast) after each action, and a notification bell listing recent events for the current
role.
- An Email preview window showing the subject, recipient and body of the email the real system would send.
- Search and filters on internal lists (status, institution, category, zone). These are internal only.

**Rules**

- Email templates: project submitted, reviewer assigned, review result, clearance update requested, published,
unpublished, enquiry confirmation, enquiry routed, follow-up.
- No real email is ever sent from the MVP.

**Priority summary**

| Priority | Features |
| --- | --- |
| Must | F1 to F14, including validation, the activity trail, sample data and Reset. |
| Should | F15: notifications, email previews, printing, internal filters. |
| Later (full system) | Real login, real email, shared database, file hosting, analytics charts, bulk actions, offline mode, live co-editing, multiple languages, public filters beyond search. |

## Part D. Rules and data reference

The exact rules the application must follow. Developers and testers use this part as the source of
truth.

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
| Under review | Approved | Review decision | Reviewer | Checks 1 to 7 are not “No” |
| Under review | Hold | Review decision | Reviewer | Note, action owner and due date given |
| Under review | Rejected | Review decision | Reviewer | Reason code and note given |
| Hold | Under review | Resubmit | Institution | Returns to the same reviewer |
| Submitted, Under review, Hold | Withdrawn | Withdraw | Institution | Confirmation given |
| Approved | Published | Publish | ICT publisher | Publication gate passes (D7) |
| Published | Approved | Unpublish | ICT publisher, or automatic | Reason given; automatic if a clearance is withdrawn |
| Approved | Submitted | Content changed | Automatic | Summary, photo, caption or restrictions changed (D8) |

Any other change is refused with a clear message. A submitted project can never return to Draft.

### D3. Who can do what

| Action | Institution | NBTE desk | IR officer | Reviewer | ICT publisher | Visitor |
| --- | --- | --- | --- | --- | --- | --- |
| Create and edit own drafts | Own | – | – | – | – | – |
| Submit a project | Own | – | – | – | – | – |
| Withdraw a project | Own | – | – | – | – | – |
| Answer a Hold and resubmit | Own | – | – | – | – | – |
| Update clearances and restrictions | Own | – | – | – | – | – |
| View full project | Own | All | All | Assigned | Approved, Published | – |
| View desk officer and lead contacts | Own | All | All | Assigned | – | – |
| View scores and committee remarks | – | Yes | – | Yes | – | – |
| Assign a reviewer | – | Yes | – | – | – | – |
| Complete a review | – | – | – | Assigned | – | – |
| Publish, unpublish, request clearance update | – | – | – | – | Yes | – |
| Manage institutions | – | Yes | – | – | – | – |
| View enquiry inbox | – | View only | Yes | – | – | – |
| Route and close enquiries | – | – | Yes | – | – | – |
| Submit an enquiry | – | – | – | – | – | Yes |
| View the public showcase | Yes | Yes | Yes | Yes | Yes | Yes |

“Own” means the institution's own projects only. “Assigned” means projects assigned to that reviewer. The ICT publisher sees the
committee decision and reason codes, but not scores or remarks. In the MVP these rules are applied in the interface for
demonstration; the full system enforces them on the server.

### D4. The 39 questions

Visibility: Public = shown on the showcase once published. Public if cleared = shown only if the clearance answer is Yes. Private
= NBTE staff, the institution, and reviewers of that project. Internal = NBTE staff, the institution, and reviewers; never public.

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
| 16 | Evidence supplied | Several choices; “None yet” stands alone | Yes | Internal |
| 17 | Problem and intended users | Paragraph | Yes | Internal |
| 18 | Main finding or innovative feature | Paragraph | Yes | Internal |
| 19 | Method or test, and key result | Paragraph | Yes | Internal |
| 20 | Key limitation or unverified claim | Paragraph (“None identified” allowed) | Yes | Internal |
| 21 | Further work needed | Several choices; “None identified” stands alone | Yes | Internal |

**Step 3. Partnership and next steps**

| Q | Question | Answer type | Required | Visibility |
| --- | --- | --- | --- | --- |
| 22 | Industry partnership status | One choice | Yes | Internal |
| 23 | Industry partner name | Short text | If Q22 is not “None” | Internal |
| 24 | Nature of the partnership | Several choices | If Q22 is not “None” | Internal |
| 25 | Potential application or commercialisation | Paragraph | Yes | Internal |
| 26 | Support needed | Several choices; “None currently” stands alone | Yes | Internal |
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
| 34 | Restrictions on public release | Paragraph (write “None” if none) | Yes | Internal |
| 35 | Clearance reference (letter or file number) | Short text | Yes | Internal |
| 36 | Authorising officer name | Short text | Yes | Internal |
| 37 | Authorising officer designation | Short text | Yes | Internal |
| 38 | Submission declaration | Three tick boxes, all required | Yes | Internal |
| 39 | Submission date | Automatic | Automatic | Internal |

### D5. Choice lists

| Question | Options |
| --- | --- |
| Q13 Category | Research output; Innovation or prototype; Research product |
| Q14 Research status | Ongoing; Completed; Published; Not applicable |
| Q15 Development stage | Idea; Design; Prototype built; Workshop or laboratory tested; Field tested; In use; Not applicable; Other |
| Q16 Evidence | Research report; Publication; Test results; Demonstration record; Photo; None yet; Other (say what) |
| Q21 Further work | More research; Testing; Certification; Product improvement; None identified; Other (say what) |
| Q22 Partnership | None; Existing partner; Under discussion |
| Q24 Nature of partnership | Funding; Technical support; Testing; Joint development; Production; Marketing; Other (say what) |
| Q26 Support needed | Funding; Testing; Industry partner; Equipment; IP guidance; Production support; Buyer or offtaker; None currently; Other (say what) |
| Q32 Summary cleared | Yes; No; Pending |
| Q33 Photo cleared | Yes; No; Pending; No photo |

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

Grades: A = 80 to 100 (high priority). B = 60 to 79 (priority for development or showcasing). C = 40 to 59 (further
development needed). D = 0 to 39 (insufficient merit). Decisions: Approved, Hold, Reject. Reason codes:
checks satisfactory; missing information; evidence insufficient; clearance pending; claims need correction;
restricted content; outside scope; other.

### D7. The publication gate: exact rules and test cases

A project can be published only when all six are true. The rule function returns the full list of failed checks, never
just the first.

1. Status is Approved.
2. Summary clearance (Q32) is Yes.
3. Photo: if a photo is uploaded, clearance (Q33) is Yes. If there is no photo, clearance is “No photo”. Any other
combination fails.
4. Restrictions (Q34) is not empty (“None” counts).
5. All three declarations (Q38) are ticked.
6. The approved version is still current: the summary, caption and restrictions (and the photo, if there is one) are
unchanged since the review.

| # | Situation | Expected result |
| --- | --- | --- |
| 1 | Everything in order, no photo, clearance “No photo” | Allowed, no reasons |
| 2 | Status is Under review | Blocked: status must be Approved |
| 3 | Summary clearance is Pending | Blocked: summary clearance must be Yes |
| 4 | Photo uploaded, clearance Pending | Blocked: photo clearance must be Yes |
| 5 | Photo uploaded, clearance Yes | Allowed |
| 6 | No photo, clearance “No photo” | Allowed |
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
| “None” exclusive | Q16, Q21, Q26: the “None” choice alone is valid; “None” plus anything else is invalid; other choices without “None” are valid. |
| Institution can submit | Approved: yes. Suspended: no. Inactive: no. |
| Status changes | Draft to Approved is refused. Hold to Under review is allowed. Published to Submitted is refused. Every row of D2 passes. |
| Enquiry routing | Published project with consent: allowed. Unpublished project: refused. No consent: refused. Already routed: refused. |
| Score and grade | Ten scores sum to the total. 80 gives A, 79 gives B, 60 gives B, 59 gives C, 40 gives C, 39 gives D. |
| Public view | The public object contains exactly four items. Adding a private field to a project never changes the public object. |

### D8. Changes after approval and clearance withdrawals

| What happens | Result | Re-review needed? |
| --- | --- | --- |
| Institution changes Q28 (summary), Q29 (photo), Q30 (caption) or Q34 (restrictions) while the project is Approved | Status returns to Submitted. The old review stays in the history. | Yes |
| Institution changes a clearance on an Approved project (for example photo Pending to Yes) | Logged. The gate re-checks. | No |
| Institution removes the photo from an Approved project | Photo clearance becomes “No photo”. Logged. | No |
| Institution withdraws a clearance (Yes to No or Pending) on a Published project | Project is unpublished automatically, ICT is notified, and the event is logged. | No, but it must be cleared again |
| Institution wants to change content of a Published project | Published projects are locked. The institution asks NBTE to unpublish, then edits as in the first row. | Yes |

### D9. Public and internal data

| Public (four items) | Never public |
| --- | --- |
| Institution name (Q1)<br>Project title (Q8)<br>Public summary (Q28), as cleared<br>Photo (Q29) with caption (Q30), only if cleared | State, zone, category and stage; all contact details; all evidence and partnership answers; supporting documents; restrictions and clearance details; review checks, scores and remarks; the project reference number; industry partner details; enquiry notes. |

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

## Part E. The technical plan

What we build it with, how it is organised, how it is tested and deployed, and how it grows into the full
system.

### E1. Principles

1. Front end only. No server, no database. The MVP is a static website, which is exactly what Cloudflare Pages
hosts.
2. Reuse, do not reinvent. Design styling comes from the existing NBTE QA project. Build and deployment
setup comes from the existing TypeScript project.
3. Rules live apart from screens. All business rules are small, tested functions with no screen code. They
carry over unchanged to the full system.
4. One door to the data. Screens never touch browser storage directly. They use a Repository. The full system
swaps only that layer.
5. Honest about its limits. Fictional data only, a visible demo ribbon, and no claims of real security.

### E2. Technology choices

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript, strict mode | Catches mistakes early. Same language as the existing TypeScript project. |
| UI framework | React with Vite (recommended) | Fits a many-screen, form-heavy app. Claude Code must first inspect the existing TypeScript project and keep its toolchain; add React only if it is not already there. |
| Routing | React Router, single-page app | Role-based home screens and deep links. |
| App state | Zustand | Small and simple. One store per area. |
| Forms and validation | React Hook Form with Zod | Long multi-step forms. Zod schemas double as the validation rules. |
| Styling | Plain CSS using the copied NBTE QA tokens and component classes | Guarantees the same look. No new CSS framework unless the existing TypeScript project already uses one. |
| Icons | The set the NBTE QA project uses; otherwise Lucide | Visual consistency. |
| Record storage | localStorage through the Repository | Simple and persistent for small JSON records. |
| File storage | IndexedDB (small wrapper) | localStorage holds only a few megabytes, so photos and documents would not fit. |
| Unit tests | Vitest | Fast tests for every rule in Part D. |
| Component tests | Testing Library (a few key components) | Wizard, gate and showcase behave correctly. |
| End-to-end test | Playwright, one test that plays the demo script | Proves the whole story works before every demo. |
| Quality checks | ESLint, Prettier, TypeScript type check | Consistent, clean code. |
| Hosting | Cloudflare Pages, connected to GitHub | Same as the existing project. Automatic preview links for each change. |
| Versions | Current stable releases at build time, pinned by the lockfile | Avoids stale or unsafe versions. |
| Not in the MVP | Backend, database, login service, email service, chart library, offline mode | Reserved for the full system. |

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

Figure 10. Where the new project borrows from.

Claude Code must follow these steps before writing any screen:

1. Inspect the NBTE QA project. Find the design tokens (colour, spacing, type, shadow variables), the
component CSS (buttons, cards, badges, forms, page header, list rows), the layout rules, fonts, logo and other
assets.
2. Inspect the existing TypeScript project. Read package.json scripts, tsconfig, the Vite or build
configuration, the lint and test setup, the folder conventions and the Cloudflare Pages deployment settings.
3. Write REUSE_NOTES.md listing every item to copy, where it came from, and any change made.
4. Copy and adapt. Bring the files across, rename where needed, and trim what is not used. Do not invent
colours, spacing, fonts or components that already exist.
5. Only then build the new screens and rules on top.

This document deliberately does not list colour codes or spacing values. The existing NBTE QA project is the
source of truth for them, and copying from it is what keeps the portal looking like part of the same family.

### E4. How the application is organised

```
Cloudflare Pages
Delivers the website files. No server code in the MVP.
THE USER’S BROWSER (the whole MVP runs here)
Screens
React pages and components: what people see and click.
App state
Small Zustand stores, one per area (projects, reviews, enquiries, session).
Business rules
Pure TypeScript functions with no screen code: canPublish, canTransition,
makeProjectRef...
Data layer
A Repository interface. The only code that knows where data is stored.
localStorage: records (small JSON)IndexedDB: photos and documents
Later: full system
Login, API, database, real file
storage, email.
Only the data layer is swapped.
Screens and rules stay.
```

Figure 11. The layers of the MVP. The dashed box is the future full system.

| Layer | Job | May use |
| --- | --- | --- |
| Screens | Show data, collect input, call actions. | App state, rules (to explain results) |
| App state | Hold current data in memory, run actions such as submit, assign, publish. | Rules, Repository |
| Business rules | Decide what is allowed and what the public may see. No screen code, no storage code. | Nothing else |
| Data layer | Read and write records and files. Hides where they are stored. | Browser storage |

### E5. Folder structure

```
nbte-research-portal/
  index.html  package.json  tsconfig.json  vite.config.ts
  README.md  REUSE_NOTES.md  DECISIONS.md  TEST_REPORT.md
  public/                 logo, robots.txt
  src/
    main.tsx  App.tsx  routes.tsx
    styles/               tokens.css and components.css (copied), app.css
    domain/               types.ts, constants.ts (choice lists, labels)
    rules/                pure business rules, no React
      projectRef.ts  publishGate.ts  transitions.ts  validation.ts
      review.ts  enquiry.ts  permissions.ts  publicView.ts  __tests__/
    data/                 repository.ts (interface), localRepository.ts,
                          fileStore.ts (IndexedDB), seed.ts, reset.ts
    state/                session.ts  projects.ts  reviews.ts
                          enquiries.ts  notifications.ts
    components/           ui/ (Button, Field, Card, Chip, Modal, Toast, Tabs, Stepper)
                          project/  review/  enquiry/  layout/
    pages/                institution/  nbte/  reviewer/  ict/  ir/  public/
  e2e/                    demo-script.spec.ts
```

### E6. Data and storage

- Records (institutions, projects, reviews, enquiries, activity events, notifications) are saved as JSON in
localStorage, behind the Repository interface.
- Files (photos and documents) are saved as blobs in IndexedDB. Each project record stores only a file identifier,
name, size and type.
- Dates are stored as ISO text strings and converted only for display. This avoids the common bug where dates
come back from storage as text but are treated as dates.
- Identifiers use the browser's built-in random UUID generator.
- Serial numbers for project references and enquiries are worked out from the existing records as numbers
(highest plus one), never by counting and never by comparing text.
- Versions. Each project keeps version numbers for its summary, photo, caption and restrictions. Each review
stores the versions it saw.
- Schema version. A stored version number lets the app re-seed cleanly if the data shape changes between
releases.
- Sample data and reset. The seed file creates the data in Part F. Reset clears everything the app stored
(records and files) and re-seeds.
- Placeholder images. Seed projects use simple generated placeholder images, so no real photographs are
needed.

The Repository interface offers the same small set of actions for each kind of record: list, get, create, update, and
(for files) save, read and delete. Because screens only use this interface, the full system can replace it with calls to
a server without touching a single screen.

### E7. The business rules module

| Function | What it decides |
| --- | --- |
| makeProjectRef, nextSerial | Builds NBTE/CODE/YEAR/NNNN and works out the next free number. |
| canSubmit | Whether an institution may submit (Approved only). |
| validateNoneExclusive | Whether “None” choices stand alone in Q16, Q21 and Q26. |
| validateSubmission | Full validation of the 39 answers, with plain-English messages per question. |
| canTransition | Whether a status change is allowed (table D2) and what the next status is. |
| applyContentChange | Detects changes to summary, photo, caption or restrictions, bumps versions, and decides whether the project returns to Submitted (D8). |
| canPublish | The six-point gate, returning every failed reason (D7). |
| getPublicProject | Builds the public object with exactly four items, or nothing if the project is not publishable. Screens in the public area may use only this. |
| calculateScore, gradeFor | Total out of 100 and the A to D grade. |
| isReviewComplete, canApprove | Whether a review may be submitted and whether “Approved” is allowed. |
| canRouteEnquiry | Whether an enquiry can be routed (project Published, consent given, not already routed). |
| permissions (can, visibleFields) | What each role may see and do. One file that screens and route guards both read. |

### E8. Roles and access inside the interface

- The role menu sets the current identity. Route guards send someone to their own home screen if they open a
page their role may not use.
- Buttons and data are filtered through the single permissions file (table D3). Hidden when a role may never do
something; disabled with an explanation when it is only temporarily unavailable.
- Public screens receive data only from getPublicProject. Never from the full project record.
- This is for demonstration. Anything in the browser can be inspected by the person using it. Real enforcement
needs a server and is part of the full system.

### E9. Testing plan

| Level | Tool | What is checked | Pass condition |
| --- | --- | --- | --- |
| Rules | Vitest | Every case in D7 and D2, reference numbers, serials, scoring, public view | All pass; rules module fully covered |
| Components | Testing Library | Wizard validation and None-exclusive; gate messages; showcase shows four items only | All pass |
| Whole story | Playwright | The demo script in Part F, start to finish | Passes on a fresh reset |
| Responsive | Manual | Phone width (320 px), tablet and desktop | No sideways scrolling; buttons easy to tap |
| Keyboard | Manual | Every flow without a mouse; dialogs trap and return focus | Nothing unreachable |
| Contrast | A contrast checker tool | Text, labels, status chips, borders on inputs | Meets WCAG AA; values are measured, not assumed |
| Print | Manual | Project print view | Clean, internal-use footer |

### E10. Accessibility and performance

- Real buttons, links, headings and lists. Every field has a label; errors are announced and linked from a
summary.
- Status is never shown by colour alone: each chip also carries text.
- Visible focus on every control. Dialogs move focus in, keep it inside, and return it on close.
- Touch targets at least 44 px tall on phones. Wide tables scroll inside their own container.
- Routes load on demand (code splitting) and images load lazily, so the first screen appears quickly. Target: first
useful screen in about three seconds on an ordinary mobile connection, checked with Lighthouse.

### E11. Deploying on Cloudflare Pages

1. Put the project in a new GitHub repository.
2. Create a Cloudflare Pages project connected to it, following the same steps used for the existing project.
3. Build command: npm run build. Output folder: dist. Set the Node version to a current long-term-support
release (as the existing project does).
4. Single-page routing: confirm that opening a deep link such as /showcase directly, or refreshing, still loads the
app. Pages does this automatically when there is no 404.html file.
5. Every branch and pull request gets its own preview link for review. The main branch is the live demo.
6. Add noindex to the page head and a robots.txt that disallows crawling, so the demo stays out of search
results.
7. Optional: restrict the demo to invited email addresses with Cloudflare Access.
8. No secrets or environment variables are needed. Never place anything secret in a variable whose name starts
with VITE_, because those values are visible in the built files.
9. To undo a bad release, redeploy an earlier deployment from the Pages dashboard.

### E12. Security and honesty notes

| Topic | In the MVP | In the full system |
| --- | --- | --- |
| Sign-in | None. A menu switches the demo identity. | Real accounts and passwords, with sessions that expire. |
| Who can see what | Controlled in the interface only. Visible to anyone inspecting the browser. | Enforced on the server for every request. |
| Data | Fictional only, in the visitor's own browser. | Real data in a protected database with backups. |
| Files | Stored in the browser, small size limits. | Hosted file storage, scanning, larger limits. |
| Spam | Hidden trap field on the enquiry form. | Rate limits and stronger checks. |
| Email | Previews only. | Real email through a provider. |
| Audit trail | Kept in the browser. | Tamper-resistant server log. |

### E13. The path to the real system

Feedback on the MVP decides what is built next. The plan is to keep what works and replace only what must
change:
- Kept as is: the screens, the business rules and their tests, the look and feel.
- Replaced: the data layer (browser storage becomes server calls), the identity menu (becomes real sign-in), file
handling (becomes hosted storage), and email previews (become real email).
- Added: a server and database, server-side permission checks, rate limits, backups and monitoring, and
compliance with the Nigeria Data Protection Act 2023.
- Decided with NBTE ICT: whether the back end becomes part of the existing NBTE Django system or a
separate service, and what hosting and data-location requirements apply.
- No build time estimate is given here. It will be made after the MVP feedback, when the final list of changes is
known.

### E14. Definition of done for the MVP

| Check | Done when |
| --- | --- |
| Workflow | All 14 screens work for all roles. A project can travel from draft to published to enquiry routed. |
| Rules | All tests in Part D pass. The gate blocks and unblocks exactly as in the demo. |
| Public privacy | The showcase and its pop-up show only the four items; the address and links contain no reference number. |
| Demo | The Playwright test plays the whole demo script on a fresh reset. Reset works. |
| Look | Matches the NBTE QA project. REUSE_NOTES.md lists everything borrowed. |
| Devices | Usable at phone, tablet and desktop widths. |
| Access | Keyboard operable; contrast checked; no colour-only meaning. |
| Live | Deployed on Cloudflare Pages with noindex and the DEMO ribbon. |
| Honesty | README states clearly that this is a prototype with fictional data. |

## Part F. Sample data, demo script and feedback

Everything needed to present the MVP to NBTE and collect useful feedback.

### F1. Sample data (Part F)

All people, contacts and projects below are fictional. Institution names are used only for realism, and a “DEMO:
fictional data” ribbon is always shown.

| Institution | Code | Portal status | Notes |
| --- | --- | --- | --- |
| Federal Polytechnic Bauchi | FPB | Approved for submission | Hub status: under consideration |
| Federal Polytechnic Kaura Namoda | FPTK | Approved for submission | Hub status: approved |
| Sample Suspended Institution | SSI | Suspended | Reason: pending compliance review |

| Role | Demo identity |
| --- | --- |
| Institution desk officer | Musa Ibrahim (FPB); Hauwa Yusuf (FPTK); Chinedu Obi (suspended institution) |
| NBTE desk officer | Hassan Adamu |
| IR officer | Amina Mohammed |
| Committee reviewer | Dr Fatima Bello; Dr Ahmed Aliyu |
| ICT publisher | Yakubu Sani |
| Public visitor / industry partner | No identity needed |

| Reference | Project | Status | Why it is in the demo |
| --- | --- | --- | --- |
| NBTE/FPB/2026/0001 | Solar-Powered Water Purification System | Published | Appears on the showcase; receives enquiries. |
| NBTE/FPB/2026/0002 | Low-Cost Smartphone Microscope Adapter | Approved, photo clearance Pending | The key moment: the gate blocks publication. |
| NBTE/FPB/2026/0003 | Automated Livestock Feeding System | Hold | Shows the reviewer's note and the resubmit path. |
| NBTE/FPTK/2026/0001 | Mobile App for Agricultural Market Prices | Under review (Dr Bello, 8 of 10 checks saved) | The reviewer finishes it live. |
| NBTE/FPTK/2026/0002 | Poultry House Climate Controller | Published | Fills the showcase. |
| NBTE/FPTK/2026/0003 | Biogas Digester for Hostel Kitchens | Submitted | The NBTE desk assigns it live. |
| (no number) | Solar-Powered Irrigation Pump | Draft | Contains a deliberate Q21 error to show validation. |

Enquiries: ENQ-2026-0001 (New, about FPB/0001), ENQ-2026-0002 (Routed), ENQ-2026-0003 (Responded, about FPTK/0002).
Because FPB already has references 0001 to 0003, the project submitted live in the demo receives NBTE/FPB/2026/0004, and a
new enquiry receives ENQ-2026-0004.

### F2. The 10-minute demo script (Part F)

Before starting: press Reset demo data, open the app in two browser tabs (one as the institution, one for staff
roles), and have screenshots ready as a backup.

| Time | Scene | What you do | What you say | What NBTE should notice |
| --- | --- | --- | --- | --- |
| 0:00 | Introduction | Show the home screen. | This walks through one project from submission to the public showcase and an industry enquiry. | Demo ribbon; fictional data. |
| 0:30 | 1. Allowed and suspended | As Musa, show the dashboard. Switch to Chinedu (suspended). | An approved institution can submit. A suspended one cannot, and is told why. | Rule enforced; clear message. |
| 1:30 | 2. Submitting | As Musa: New submission, Fill sample answers. Show locked fields. On Q16 tick “None yet” plus another box to show the error. Show Q32 and Q33. Submit. | Details are pre-filled and locked. “None” cannot be mixed with other choices. The institution states what is cleared. On submitting it receives a permanent reference. | Reference NBTE/FPB/2026/0004; cannot edit afterwards. |
| 3:30 | 3. Assigning | As Hassan: open the assignment queue, assign FPTK/0003 to Dr Bello. | The NBTE desk sees what is waiting, oldest first, and assigns a reviewer. | Nothing waits unnoticed. |
| 4:15 | 4. Reviewing | As Dr Bello: open FPTK/0001, answer the last two checks, choose Approved, submit. Then open FPB/0003 to show the Hold note. | Ten checks, optional scoring, a decision. A Hold tells the institution exactly what to fix. | Structured, recorded decisions. |
| 5:30 | 5. The gate blocks | As Yakubu: open the gate for FPB/0002. Point to the amber line, the red box and the grey button. Hover the button. | This is approved by the committee, but the photo clearance is still Pending, so publishing is blocked, and the reason is spelled out. | The key control: approved is not public. |
| 7:00 | 6. Fix and publish | Press Request clearance update. As Musa, set Q33 to Yes. As Yakubu: the gate is green; publish; confirm. | Once the institution clears the photo, the gate opens. Publishing is a deliberate act with a confirmation. | Before and after contrast. |
| 8:00 | 7. The public view | Open the showcase. Open the project pop-up. | The public sees four things only. No contacts, scores, evidence or reference number. | Strict data minimisation. |
| 8:45 | 8. An enquiry | Press Enquire, fill and send. As Amina: open the inbox, route the enquiry. | Enquiries come to NBTE, not the institution. NBTE routes it, with the partner's consent. | NBTE stays in control. |
| 10:00 | Close | Return to the home screen. | You can test everything yourselves with the role menu. Reset restores the sample data. | Invitation to try it. |

**Likely questions**

| Question | Suggested answer |
| --- | --- |
| Can institutions see the scores? | Not in this version. Whether they should is a decision for NBTE (see F5). |
| What if a published project's clearance turns out to be wrong? | ICT unpublishes it at once. It disappears from the showcase and the action is logged. |
| Can the public filter by state or category? | Not in this version, because that reveals more than the four cleared items. NBTE can decide to allow it. |
| How do we know an enquiry is genuine? | The IR officer reviews every enquiry first, and can close spam with a reason. |
| Does it detect duplicate submissions? | Not automatically in the MVP. Reviewers would notice, and duplicate detection can be added. |
| Can we load our real institutions? | Yes. The sample institutions are replaced with NBTE's list when the full system is built. |
| How long will the full system take? | We will estimate after your feedback, once we know what changes. |

**If the live demo fails**

- Press Reset demo data and start the scene again.
- Switch to the second browser tab or profile that was prepared in advance.
- Use the backup screenshots of each scene, especially the blocked gate and the public page.

### F3. What to ask after the demo (Part F)

1. Are the terms and labels right (category names, status names, “clearance”)?
2. Is anything missing from the 39 questions, or anything that should be removed?
3. Do the 10 checks and the scoring match how the committee really works?
4. Is the publication gate strict enough, or too strict?
5. Does routing enquiries through the IR officer match NBTE's policy?
6. Which roles are missing, and who should see scores and remarks?
7. Is the public page what NBTE wants to show the country?
8. What would stop institutions from using this?

### F4. Decisions needed from NBTE (Part F)

| Decision | Why it matters | MVP default |
| --- | --- | --- |
| Are the 39 questions final? | Changing the form later affects review and data. | As in Part D |
| Are the 10 checks and the scoring right? | Defines how projects are judged. | As in Part D |
| Who may grant clearance at an institution, and what proof is needed? | The gate relies on the institution's word. | Authorising officer name, designation and reference typed in |
| Who gives the final publish approval? | Single point of control. | ICT publisher, after committee approval |
| Should institutions see scores and remarks? | Transparency against candour. | No |
| Default review time and enquiry response time | Sets expectations and reminders. | 14 days and 7 days (not shown publicly) |
| Should the showcase get state, zone or category filters? | Useful, but reveals more than four items. | Search only |
| One reviewer per project, or several? | Affects the workflow and scoring. | One |
| How long are rejected and withdrawn projects kept? | Data protection under the Nigeria Data Protection Act 2023. | Kept; policy to be decided |
| Hosting and data-location rules for the live system | The demo uses Cloudflare; the live system may have rules. | Demo only |
| Join the existing NBTE Django system, or stand alone? | Decides the back-end plan. | Decided after feedback |

## Part G. Build brief for Claude Code

Hand this part, together with the rest of the document, to Claude Code.

**Goal.** Build the NBTE TVET Research and Innovation Portal MVP exactly as specified in this document: a complete,
working, front-end-only web application, deployed on Cloudflare Pages, that reuses the styling of the existing
NBTE QA project and the build and deployment setup of the existing TypeScript project. When it is finished, test it
yourself, then report back what to improve before the real system is built.

### G1. Ground rules

1. Inspect before building. Open the NBTE QA project and the existing TypeScript project first. Write
REUSE_NOTES.md before any screen.
2. Copy, do not reinvent. Reuse design tokens, component CSS, layouts, assets, build, lint and deploy
configuration. Invent no new colours, spacing or fonts.
3. TypeScript strict mode. No any types.
4. Rules first. Implement the functions in E7 in src/rules with no React or storage imports. Write the Part D
tests before the screens that use them.
5. One door to the data. Screens and state use the Repository only, never localStorage or IndexedDB directly.
6. Public pages may use only the output of getPublicProject.
7. Dates are ISO strings. Serial numbers are computed as numbers. Identifiers use crypto.randomUUID().
8. Fictional data only, the DEMO ribbon always visible, noindex on every page.
9. No backend, no sign-in, no real email, no analytics.
10. When something is ambiguous, choose the simplest reading, record it in DECISIONS.md, and keep going. Stop
only if truly blocked.

### G2. Milestones and acceptance

| # | Milestone | Accepted when |
| --- | --- | --- |
| M0 | Setup. Start from the existing TypeScript project's configuration. Copy NBTE QA styling. Write REUSE_NOTES.md. Deploy an empty app to a Cloudflare Pages preview. | The preview link loads with NBTE styling, DEMO ribbon and noindex. |
| M1 | Domain types and business rules with tests (Part D). | All rule tests pass. |
| M2 | Data layer: Repository, file store, seed data (Part F), reset. | Reload keeps data. Reset restores the seed. Next serial for FPB is 0004. |
| M3 | App shell: layout, role menu, permissions file, route guards, toasts, notification bell. | Each role lands on its home screen and sees only its menus. |
| M4 | Institution flows: dashboard, wizard, project detail, activity trail, withdraw, Hold and resubmit, clearance update. | A full submission produces reference 0004; validation messages match Part D. |
| M5 | NBTE desk and review: assignment queue, institution management, review queue and form. | Assign, review, Approved, Hold and Reject all change status correctly. |
| M6 | Publication and public: gate, publish, unpublish, showcase, enquiry form. | The gate blocks FPB/0002, unblocks after clearance, and the showcase shows four items only. |
| M7 | IR inbox and routing, email previews. | A new enquiry can be routed with a due date; email preview opens. |
| M8 | Polish and verify: responsive, keyboard, contrast, print view, performance, Playwright test of the demo script, production deploy. | The definition of done in E14 is fully met. |

### G3. Deliverables

- The live Cloudflare Pages address and the GitHub repository.
- README.md: how to run, test and deploy, and a clear statement that this is a prototype with fictional data.
- REUSE_NOTES.md, DECISIONS.md and TEST_REPORT.md.

### G4. Report back after you test it

Run through the demo script yourself on a fresh reset, then report in this order:

1. What works, and how you checked.
2. What was borrowed, and from where.
3. What was unclear or awkward in this document, with the exact place.
4. Top ten improvements to make before the real system is built, ranked by value.
5. Known bugs and limits.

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
| Repository | The single piece of code through which the app reads and writes data. |
| Business rules | Small functions that decide what is allowed. They contain no screen code. |
| Cloudflare Pages | The hosting service that serves the finished website. |
| Toast | A small pop-up message confirming an action. |

### Appendix B. Design decisions recorded in this version

| Topic | Decision | Reason |
| --- | --- | --- |
| Public information | Exactly four items. No state, zone or category filters. No reference number in public links. | Keeps the promise made to institutions. |
| Approval and versions | A review is tied to the version of summary, photo, caption and restrictions it saw. | Prevents content changing after approval without review. |
| Bulk approval | Not included. | Would undermine the review checklist. |
| “Publish without photo” | Not an ICT action. The institution removes the photo. | ICT never alters institutional content. |
| Reviewer access to contacts | Reviewers see contacts for projects assigned to them. | Check 7 requires a responsible contact to be identified. |
| Hold resubmission | Returns to the same reviewer. | Keeps context and avoids extra assignment work. |
| Enquiry consent | Required. | NBTE shares the partner's details with the institution. |
| Files | Stored in IndexedDB with 5 MB limits. | localStorage is too small for files. |
| Sample numbering | Seed data uses FPB 0001 to 0003 and ENQ 0001 to 0003, so live demos produce 0004. | Avoids duplicate-looking numbers during the demo. |
| Scope kept small | Offline mode, live co-editing, charts, undo and redo, and a component showcase tool are deferred. | Focus on a complete, reliable core. |
| Wording | Described as a functional prototype, not production-ready. | It uses browser storage and has no real sign-in. |
| Design values | Colours and spacing are taken from the existing NBTE QA project, not defined here. | One source of truth. |


# NBTE TVET Innovation Portal

A production-ready Research & Innovation Management Portal for TVET Institutions in Nigeria.

## Tech Stack

- **Frontend:** Vite + React + TypeScript
- **Styling:** NBTE QA Design System (copied verbatim) + Tailwind CSS
- **State:** Zustand + TanStack Query
- **Forms:** React Hook Form + Zod
- **Database:** SQLite3 (local) → Supabase (planned)
- **Deployment:** Cloudflare Pages

## Design System

The entire NBTE QA CSS design system has been copied verbatim:
- `tokens.css` — Complete design tokens (light/dark themes, 7 palettes)
- `components.css` — All components (buttons, inputs, cards, badges, tables)
- `animations.css` — All keyframe animations
- `components-buttons.css` — Button group utilities
- `dialog.js` — Confirmation dialog system

Brand assets (logo suite) copied from NBTE QA `static/img/brand/`.

## Getting Started

```bash
# Install dependencies
npm install

# Seed the database
npm run seed

# Start development server
npm run dev

# Build for production
npm run build
```

## Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Superadmin | admin@nbte.gov.ng | admin123 |
| NBTE Desk Officer | desk@nbte.gov.ng | desk123 |
| IR Officer | ir@nbte.gov.ng | ir123 |
| Review Committee | review@nbte.gov.ng | review123 |
| ICT Publisher | ict@nbte.gov.ng | ict123 |
| Institution Desk Officer | inst@nbte.gov.ng | inst123 |

## Project Structure

```
src/
  styles/           # NBTE QA design system (copied verbatim)
  components/       # React components
  pages/            # Page components
  store/            # Zustand state stores
  services/         # API service layer
  types/            # TypeScript type definitions
  utils/            # Utility functions
sqlite/
  schema.sql        # Database schema
  seed.sql          # Seed data
public/
  js/dialog.js      # NBTE Confirmation dialog (copied verbatim)
  img/brand/        # NBTE logo suite (copied verbatim)
```

## Features

- Real authentication with role-based access control
- Role switcher after login (for testing)
- 39-question project submission wizard
- Review system with 10-point checklist
- Publication gate (canPublish logic)
- Industry enquiry routing
- Excel import/export
- Bulk operations
- Light/dark theme
- Mobile responsive
- Seed data with reset functionality

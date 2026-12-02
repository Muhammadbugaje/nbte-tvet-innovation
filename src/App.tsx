// ============================================================================
// NBTE TVET Innovation — Main App with Routing
// ============================================================================

import { Suspense, lazy } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthUser } from './store/authStore';
import { AppShell } from './components/layout/AppShell';
import { Toaster } from './components/ui/Toaster';
import { GuideMeLauncher } from './components/portal/GuideMeLauncher';
import { GuideMe } from './components/guide/GuideMe';

// --- Lazy-loaded pages ---
const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const GuidesPage = lazy(() => import('./pages/GuidesPage'));
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const ProjectsListPage = lazy(() => import('./pages/projects/ProjectsListPage'));
const ProjectSubmitPage = lazy(() => import('./pages/projects/ProjectSubmitPage'));
const ProjectDetailPage = lazy(() => import('./pages/projects/ProjectDetailPage'));
const ReviewsListPage = lazy(() => import('./pages/reviews/ReviewsListPage'));
const ProjectReviewPage = lazy(() => import('./pages/reviews/ProjectReviewPage'));
const AssignmentQueuePage = lazy(() => import('./pages/assignments/AssignmentQueuePage'));
const PublicationsShowcasePage = lazy(() => import('./pages/publications/PublicationsShowcasePage'));
const PublicationPackagePage = lazy(() => import('./pages/publications/PublicationPackagePage'));
const EnquiriesListPage = lazy(() => import('./pages/enquiries/EnquiriesListPage'));
const EnquiryDetailPage = lazy(() => import('./pages/enquiries/EnquiryDetailPage'));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'));
const ExcelImportExportPage = lazy(() => import('./pages/settings/ExcelImportExportPage'));
const PermissionsPage = lazy(() => import('./pages/settings/PermissionsPage'));
const CategoriesPage = lazy(() => import('./pages/settings/CategoriesPage'));
const RulesPage = lazy(() => import('./pages/settings/RulesPage'));
const RequestTypesPage = lazy(() => import('./pages/settings/RequestTypesPage'));
const InstitutionsListPage = lazy(() => import('./pages/institutions/InstitutionsListPage'));
const UsersListPage = lazy(() => import('./pages/users/UsersListPage'));
const IndustryPartnersPage = lazy(() => import('./pages/industry/IndustryPartnersPage'));
const NotificationsPage = lazy(() => import('./pages/notifications/NotificationsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

// --- Route guards ---

function RequireAuth({ children }: { children: ReactNode }) {
  const user = useAuthUser();
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireRole({ children, allowedRoles }: { children: ReactNode; allowedRoles: string[] }) {
  const user = useAuthUser();
  if (!user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function PublicHome() {
  return <LandingPage />;
}

function Loading() {
  return (
    <div className="app-loading" role="status" aria-live="polite">
      Loading…
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          {/* Public routes */}
          <Route path="/" element={<PublicHome />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/guides" element={<GuidesPage />} />
          <Route path="/publications" element={<PublicationsShowcasePage />} />

          {/* Authenticated application shell */}
          <Route
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route path="dashboard" element={<DashboardPage />} />
            <Route
              path="projects"
              element={
                <RequireRole allowedRoles={['superadmin', 'nbte_desk_officer', 'ir_officer', 'review_committee', 'ict_publisher', 'institution_desk_officer']}>
                  <ProjectsListPage />
                </RequireRole>
              }
            />
            <Route
              path="projects/submit"
              element={
                <RequireRole allowedRoles={['superadmin', 'nbte_desk_officer', 'institution_desk_officer']}>
                  <ProjectSubmitPage />
                </RequireRole>
              }
            />
            <Route
              path="projects/:id"
              element={
                <RequireRole allowedRoles={['superadmin', 'nbte_desk_officer', 'ir_officer', 'review_committee', 'ict_publisher', 'institution_desk_officer']}>
                  <ProjectDetailPage />
                </RequireRole>
              }
            />

            <Route
              path="reviews"
              element={
                <RequireRole allowedRoles={['superadmin', 'review_committee', 'nbte_desk_officer']}>
                  <ReviewsListPage />
                </RequireRole>
              }
            />
            <Route
              path="reviews/:id"
              element={
                <RequireRole allowedRoles={['superadmin', 'review_committee', 'nbte_desk_officer']}>
                  <ProjectReviewPage />
                </RequireRole>
              }
            />
            <Route
              path="publications/:id"
              element={
                <RequireRole allowedRoles={['superadmin', 'ict_publisher']}>
                  <PublicationPackagePage />
                </RequireRole>
              }
            />
            <Route
              path="assignments"
              element={
                <RequireRole allowedRoles={['superadmin', 'nbte_desk_officer']}>
                  <AssignmentQueuePage />
                </RequireRole>
              }
            />
            <Route
              path="enquiries"
              element={
                <RequireRole allowedRoles={['superadmin', 'nbte_desk_officer', 'ir_officer', 'institution_desk_officer', 'industry_partner']}>
                  <EnquiriesListPage />
                </RequireRole>
              }
            />
            <Route
              path="enquiries/:id"
              element={
                <RequireRole allowedRoles={['superadmin', 'nbte_desk_officer', 'ir_officer', 'institution_desk_officer', 'industry_partner']}>
                  <EnquiryDetailPage />
                </RequireRole>
              }
            />
            <Route
              path="institutions"
              element={
                <RequireRole allowedRoles={['superadmin', 'nbte_desk_officer']}>
                  <InstitutionsListPage />
                </RequireRole>
              }
            />
            <Route
              path="users"
              element={
                <RequireRole allowedRoles={['superadmin']}>
                  <UsersListPage />
                </RequireRole>
              }
            />
            <Route
              path="notifications"
              element={
                <RequireRole allowedRoles={['superadmin', 'nbte_desk_officer', 'ir_officer', 'review_committee', 'ict_publisher', 'institution_desk_officer', 'industry_partner']}>
                  <NotificationsPage />
                </RequireRole>
              }
            />
            <Route
              path="industry-partners"
              element={
                <RequireRole allowedRoles={['superadmin', 'ir_officer', 'nbte_desk_officer']}>
                  <IndustryPartnersPage />
                </RequireRole>
              }
            />
            <Route
              path="permissions"
              element={
                <RequireRole allowedRoles={['superadmin']}>
                  <PermissionsPage />
                </RequireRole>
              }
            />
            <Route
              path="request-types"
              element={
                <RequireRole allowedRoles={['superadmin']}>
                  <RequestTypesPage />
                </RequireRole>
              }
            />
            <Route
              path="categories"
              element={
                <RequireRole allowedRoles={['superadmin']}>
                  <CategoriesPage />
                </RequireRole>
              }
            />
            <Route
              path="rules"
              element={
                <RequireRole allowedRoles={['superadmin']}>
                  <RulesPage />
                </RequireRole>
              }
            />
            <Route
              path="settings"
              element={
                <RequireRole allowedRoles={['superadmin']}>
                  <SettingsPage />
                </RequireRole>
              }
            />
            <Route
              path="settings/import-export"
              element={
                <RequireRole allowedRoles={['superadmin']}>
                  <ExcelImportExportPage />
                </RequireRole>
              }
            />
            {/* Backwards-compatible redirects from the earlier nested paths */}
            <Route path="settings/permissions" element={<Navigate to="/permissions" replace />} />
            <Route path="settings/request-types" element={<Navigate to="/request-types" replace />} />
            <Route path="settings/categories" element={<Navigate to="/categories" replace />} />
            <Route path="settings/rules" element={<Navigate to="/rules" replace />} />

            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
      <Toaster />
      <GuideMeLauncher />
      <GuideMe />
      <div className="demo-ribbon" role="note" aria-label="Demo notice">
        <span aria-hidden="true">●</span> DEMO · fictional data
      </div>
    </BrowserRouter>
  );
}

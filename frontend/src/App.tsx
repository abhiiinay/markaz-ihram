import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import RequireAuth from '@/components/RequireAuth'
import AppShell from '@/layouts/AppShell'
import { homeFor, useMe } from '@/lib/auth'

// Each page is its own file, downloaded the first time it is opened, so phones
// load the portal quickly instead of fetching every screen up front.
const LoginPage = lazy(() => import('@/pages/LoginPage'))
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'))
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'))
const StaffListPage = lazy(() => import('@/features/staff/StaffListPage'))
const StaffFormPage = lazy(() => import('@/features/staff/StaffFormPage'))
const StaffDetailPage = lazy(() => import('@/features/staff/StaffDetailPage'))
const StaffTypePage = lazy(() => import('@/features/staff/StaffTypePage'))
const CounselingListPage = lazy(() => import('@/features/counseling/CounselingListPage'))
const CounselingFormPage = lazy(() => import('@/features/counseling/CounselingFormPage'))
const CounselingClientPage = lazy(() => import('@/features/counseling/CounselingClientPage'))
const CounselingPrintPage = lazy(() => import('@/features/counseling/CounselingPrintPage'))
const SessionFormPage = lazy(() => import('@/features/counseling/SessionFormPage'))
const ProfilePage = lazy(() => import('@/features/profile/ProfilePage'))
const AssessmentListPage = lazy(() => import('@/features/remedial/AssessmentListPage'))
const AssessmentFormPage = lazy(() => import('@/features/remedial/AssessmentFormPage'))
const AssessmentPage = lazy(() => import('@/features/remedial/AssessmentPage'))
const TrainingListPage = lazy(() => import('@/features/remedial/TrainingListPage'))
const TrainingPage = lazy(() => import('@/features/remedial/TrainingPage'))
const TrainingPrintPage = lazy(() => import('@/features/remedial/TrainingPrintPage'))
const ActivityPage = lazy(() => import('@/features/activity/ActivityPage'))
const DeletedRecordsPage = lazy(() => import('@/features/deleted/DeletedRecordsPage'))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'))

/** Any other address: the user's own home route, or login. */
function HomeRedirect() {
  const me = useMe()
  if (me.isPending) return <p className="p-6 text-muted-foreground">Loading…</p>
  if (me.isError) return <Navigate to="/login" replace />
  return <Navigate to={homeFor[me.data.role]} replace />
}

export default function App() {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Loading…</p>}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route element={<RequireAuth roles={['admin']} />}>
              <Route path="/activity" element={<ActivityPage />} />
              <Route path="/deleted" element={<DeletedRecordsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/staff" element={<StaffListPage />} />
              <Route path="/staff/new" element={<StaffTypePage />} />
              <Route path="/staff/new/:type" element={<StaffFormPage />} />
              <Route path="/staff/:id" element={<StaffDetailPage />} />
              <Route path="/staff/:id/edit" element={<StaffFormPage />} />
            </Route>
            <Route element={<RequireAuth roles={['admin', 'psychologist']} />}>
              {/* The keys keep the two lists from sharing state when you move between them. */}
              <Route path="/counseling" element={<CounselingListPage key="active" />} />
              <Route path="/counseling/completed" element={<CounselingListPage key="completed" completed />} />
              <Route path="/counseling/new" element={<CounselingFormPage />} />
              <Route path="/counseling/:id" element={<CounselingClientPage />} />
              <Route path="/counseling/:id/edit" element={<CounselingFormPage />} />
              <Route path="/counseling/:id/print" element={<CounselingPrintPage />} />
              <Route path="/counseling/:id/sessions/new" element={<SessionFormPage />} />
              <Route path="/counseling/:id/sessions/:sessionId/edit" element={<SessionFormPage />} />
            </Route>
            <Route element={<RequireAuth roles={['admin', 'teacher']} />}>
              <Route path="/assessments" element={<AssessmentListPage />} />
              <Route path="/assessments/new" element={<AssessmentFormPage />} />
              <Route path="/assessments/:id" element={<AssessmentPage />} />
              <Route path="/assessments/:id/edit" element={<AssessmentFormPage />} />
              {/* The keys keep the two lists from sharing state when you move between them. */}
              <Route path="/training" element={<TrainingListPage key="active" />} />
              <Route path="/training/completed" element={<TrainingListPage key="completed" completed />} />
              <Route path="/training/:id" element={<TrainingPage />} />
              <Route path="/training/:id/print" element={<TrainingPrintPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </Suspense>
  )
}

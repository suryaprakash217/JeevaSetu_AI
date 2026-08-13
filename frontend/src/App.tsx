import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from '@/store/auth'

// Layouts
import { AuthLayout } from '@/layouts/AuthLayout'
import { AppLayout } from '@/layouts/AppLayout'
import { CommandLayout } from '@/layouts/CommandLayout'

// ── Auth ──────────────────────────────────────────────────────────────────────
import LoginPage from '@/pages/auth/Login'

// ── Public ───────────────────────────────────────────────────────────────────
import LandingPage from '@/pages/Landing'
import UnauthorizedPage from '@/pages/Unauthorized'

// ── Patient ──────────────────────────────────────────────────────────────────
import PatientRegistration from '@/pages/patient/Registration'
import PatientDashboard from '@/pages/patient/Dashboard'
import PatientVoiceTriage from '@/pages/patient/VoiceTriage'
import PatientTriageResult from '@/pages/patient/TriageResult'
import PatientTeleconsult from '@/pages/patient/Teleconsult'
import PatientAppointment from '@/pages/patient/Appointment'
import PatientFollowup from '@/pages/patient/Followup'
import PatientEmergency from '@/pages/patient/Emergency'

// ── ASHA Worker ───────────────────────────────────────────────────────────────
import AshaWorkerDashboard from '@/pages/asha/Dashboard'
import AshaPatientList from '@/pages/asha/PatientList'
import AshaPatientProfile from '@/pages/asha/PatientProfile'
import AshaHighRiskQueue from '@/pages/asha/HighRiskQueue'
import AshaFollowup from '@/pages/asha/Followup'
import AshaInventory from '@/pages/asha/Inventory'
import AshaTeleconsultRequests from '@/pages/asha/TeleconsultRequests'
import AshaAIAssistant from '@/pages/asha/AIAssistant'

// ── Command Center ────────────────────────────────────────────────────────────
import CommandOverview from '@/pages/command/Overview'
import CommandGujaratMap from '@/pages/command/GujaratMap'
import CommandRiskMap from '@/pages/command/RiskMap'
import CommandPHCStatus from '@/pages/command/PHCStatus'
import CommandStockMap from '@/pages/command/StockMap'
import CommandTeleconsultQueue from '@/pages/command/TeleconsultQueue'
import CommandHighRiskAlerts from '@/pages/command/HighRiskAlerts'
import CommandAnalytics from '@/pages/command/Analytics'

// ─────────────────────────────────────────────────────────────────────────────

function RequireAuth({ children, roles }: { children: JSX.Element; roles?: string[] }) {
  const { user, token } = useAuthStore()
  if (!token || !user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/unauthorized" replace />
  return children
}

/** After login, send each role to their home screen. */
function RoleRedirect() {
  const { user, token } = useAuthStore()
  if (!token || !user) return <Navigate to="/login" replace />
  switch (user.role) {
    case 'administrator':
    case 'phc_staff':  return <Navigate to="/command" replace />
    case 'asha_worker': return <Navigate to="/asha" replace />
    default:            return <Navigate to="/patient/dashboard" replace />
  }
}

export default function App() {
  return (
    <Routes>
      {/* ── Public ── */}
      <Route path="/" element={<LandingPage />} />
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* ── Role-based home redirect ── */}
      <Route path="/home" element={<RoleRedirect />} />

      {/* ── Patient routes (light AppLayout) ── */}
      <Route element={<AppLayout />}>
        <Route path="/patient/register" element={<PatientRegistration />} />

        <Route path="/patient/dashboard" element={
          <RequireAuth roles={['patient']}><PatientDashboard /></RequireAuth>
        } />
        <Route path="/patient/triage" element={
          <RequireAuth roles={['patient', 'asha_worker', 'phc_staff', 'administrator']}>
            <PatientVoiceTriage />
          </RequireAuth>
        } />
        <Route path="/patient/triage/result" element={
          <RequireAuth roles={['patient', 'asha_worker', 'phc_staff', 'administrator']}>
            <PatientTriageResult />
          </RequireAuth>
        } />
        <Route path="/patient/teleconsult" element={
          <RequireAuth roles={['patient', 'asha_worker', 'phc_staff', 'administrator']}>
            <PatientTeleconsult />
          </RequireAuth>
        } />
        <Route path="/patient/appointment" element={
          <RequireAuth roles={['patient']}><PatientAppointment /></RequireAuth>
        } />
        <Route path="/patient/followup" element={
          <RequireAuth roles={['patient']}><PatientFollowup /></RequireAuth>
        } />
        <Route path="/patient/emergency" element={<PatientEmergency />} />

        {/* ── ASHA Worker routes ── */}
        <Route path="/asha" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <AshaWorkerDashboard />
          </RequireAuth>
        } />
        <Route path="/asha/patients" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <AshaPatientList />
          </RequireAuth>
        } />
        <Route path="/asha/patient/:id" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <AshaPatientProfile />
          </RequireAuth>
        } />
        <Route path="/asha/high-risk" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <AshaHighRiskQueue />
          </RequireAuth>
        } />
        <Route path="/asha/followup" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <AshaFollowup />
          </RequireAuth>
        } />
        <Route path="/asha/inventory" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <AshaInventory />
          </RequireAuth>
        } />
        <Route path="/asha/teleconsult" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <AshaTeleconsultRequests />
          </RequireAuth>
        } />
        <Route path="/asha/ai" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <AshaAIAssistant />
          </RequireAuth>
        } />
        {/* /asha/alerts redirects to command/alerts for admin, asha sees HighRisk */}
        <Route path="/asha/alerts" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <AshaHighRiskQueue />
          </RequireAuth>
        } />
        <Route path="/asha/register" element={
          <RequireAuth roles={['asha_worker', 'phc_staff', 'administrator']}>
            <PatientRegistration />
          </RequireAuth>
        } />
      </Route>

      {/* ── Command Center routes (dark CommandLayout) ── */}
      <Route element={<CommandLayout />}>
        <Route path="/command" element={
          <RequireAuth roles={['phc_staff', 'administrator']}>
            <CommandOverview />
          </RequireAuth>
        } />
        <Route path="/command/map" element={
          <RequireAuth roles={['phc_staff', 'administrator']}>
            <CommandGujaratMap />
          </RequireAuth>
        } />
        <Route path="/command/risk-map" element={
          <RequireAuth roles={['phc_staff', 'administrator']}>
            <CommandRiskMap />
          </RequireAuth>
        } />
        <Route path="/command/phc" element={
          <RequireAuth roles={['phc_staff', 'administrator']}>
            <CommandPHCStatus />
          </RequireAuth>
        } />
        <Route path="/command/stock" element={
          <RequireAuth roles={['phc_staff', 'administrator']}>
            <CommandStockMap />
          </RequireAuth>
        } />
        <Route path="/command/teleconsult" element={
          <RequireAuth roles={['phc_staff', 'administrator']}>
            <CommandTeleconsultQueue />
          </RequireAuth>
        } />
        <Route path="/command/alerts" element={
          <RequireAuth roles={['phc_staff', 'administrator']}>
            <CommandHighRiskAlerts />
          </RequireAuth>
        } />
        <Route path="/command/analytics" element={
          <RequireAuth roles={['phc_staff', 'administrator']}>
            <CommandAnalytics />
          </RequireAuth>
        } />
      </Route>

      {/* ── Catch-all ── */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

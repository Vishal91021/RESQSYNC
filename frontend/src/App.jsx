import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { incidentsApi } from './api/incidentsApi';
import { ReportIncidentModal } from './components/incidents/ReportIncidentModal';
import { SidebarNav } from './components/layout/SidebarNav';
import { TopBar } from './components/layout/TopBar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LiveSyncProvider, useLiveSync } from './context/LiveSyncContext';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CommandCenterPage } from './pages/CommandCenterPage';
import { DashboardPage } from './pages/DashboardPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { MatchingPage } from './pages/MatchingPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { SheltersPage } from './pages/SheltersPage';
import { TeamsPage } from './pages/TeamsPage';
import { UnitsPage } from './pages/UnitsPage';
import { VerifyResetOtpPage } from './pages/VerifyResetOtpPage';
import { VoiceAssistantWidget } from './components/voice/VoiceAssistantWidget';

function AppShell() {
  const navigate = useNavigate();
  const { pushToast } = useLiveSync();

  const [reportOpen, setReportOpen] = useState(false);
  const [pickingLocation, setPickingLocation] = useState(false);
  const [pickedCoords, setPickedCoords] = useState(null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [latestCreatedIncident, setLatestCreatedIncident] = useState(null);

  const handleToggleMapPick = () => {
    setReportOpen(false);
    setPickingLocation(true);
    navigate('/map');
  };

  const handlePickLocation = (lat, lng) => {
    setPickedCoords({ lat, lng });
    setPickingLocation(false);
    setReportOpen(true);
  };

  const handleCreateIncident = async (payload) => {
    const res = await incidentsApi.create(payload);
    setLatestCreatedIncident(res.incident || { ...payload, _ts: Date.now() });
    pushToast('Incident report saved to database');
    setRefreshSignal((s) => s + 1);
  };

  return (
    <div className="app-shell">
      <TopBar onOpenReport={() => setReportOpen(true)} />
      <div className="app-body">
        <SidebarNav />
        <main className="app-main">
          <Routes>
            <Route
              path="/dashboard"
              element={<DashboardPage latestCreatedIncident={latestCreatedIncident} />}
            />
            <Route path="/incidents" element={<IncidentsPage />} />
            <Route
              path="/map"
              element={
                <CommandCenterPage
                  pickingLocation={pickingLocation}
                  onPickLocation={handlePickLocation}
                  refreshSignal={refreshSignal}
                />
              }
            />
            <Route path="/units" element={<UnitsPage />} />
            <Route path="/resources" element={<ResourcesPage />} />
            <Route path="/matching" element={<MatchingPage />} />
            <Route path="/teams" element={<TeamsPage />} />
            <Route path="/shelters" element={<SheltersPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      <ReportIncidentModal
        open={reportOpen}
        pickedCoords={pickedCoords}
        onToggleMapPick={handleToggleMapPick}
        onClose={() => setReportOpen(false)}
        onSubmit={handleCreateIncident}
      />
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        className="app-shell"
        style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', color: 'var(--text-secondary)' }}
      >
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <LiveSyncProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/verify-reset-otp" element={<VerifyResetOtpPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/*"
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            />
          </Routes>
          <VoiceAssistantWidget />
        </LiveSyncProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  PackageCheck,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { incidentsApi } from '../api/incidentsApi';
import { resourcesApi } from '../api/resourcesApi';
import { sheltersApi } from '../api/sheltersApi';
import { teamsApi } from '../api/teamsApi';
import { unitsApi } from '../api/unitsApi';
import { StatCard } from '../components/common/StatCard';
import { EmergencyStatsCard } from '../components/dashboard/EmergencyStatsCard';
import { MapPreviewCard } from '../components/dashboard/MapPreviewCard';
import { RecentActivityCard } from '../components/dashboard/RecentActivityCard';
import { RecentReportsTable } from '../components/dashboard/RecentReportsTable';
import { useAuth } from '../context/AuthContext';
import { useLiveSync } from '../context/LiveSyncContext';
import { formatRelativeTime } from '../utils/geo';

function mapDashboardIncident(inc) {
  let mappedStatus = 'new';
  if (inc.status === 'resolved') {
    mappedStatus = 'resolved';
  } else if (inc.status === 'dispatched' || inc.status === 'on_scene') {
    mappedStatus = 'dispatched';
  } else if (inc.verification_status === 'Verified') {
    mappedStatus = 'verified';
  }

  return {
    id: inc.id,
    title: inc.title,
    category: (inc.category || 'other').toLowerCase(),
    severity: (inc.severity || inc.priority || 'medium').toLowerCase(),
    status: mappedStatus,
    verification_status: inc.verification_status || 'New',
    location: inc.location || inc.address || 'Pinned Coordinates',
    latitude: inc.latitude,
    longitude: inc.longitude,
    reportedAt: formatRelativeTime(inc.created_at),
    reporter: inc.caller_name || 'Operations Desk',
  };
}

export function DashboardPage({ latestCreatedIncident }) {
  const { user } = useAuth();
  const { subscribe, pushToast } = useLiveSync();
  const [incidents, setIncidents] = useState([]);
  const [teams, setTeams] = useState([]);
  const [units, setUnits] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [resources, setResources] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedIncidentId, setSelectedIncidentId] = useState(null);

  const loadDashboard = useCallback(async () => {
    setApiError('');
    try {
      const [incRes, resRes, teamsRes, unitsRes, sheltersRes, analyticsRes] = await Promise.all([
        incidentsApi.list(),
        resourcesApi.list(),
        teamsApi.list(),
        unitsApi.list(),
        sheltersApi.list(),
        incidentsApi.analytics(),
      ]);

      setIncidents((incRes.incidents || []).map(mapDashboardIncident));
      setResources(
        (resRes.resources || []).map((r) => ({
          id: r.id,
          label: r.name,
          available: r.availability === 'Available' ? Number(r.quantity || 0) : 0,
          total: Number(r.quantity || 0),
        }))
      );
      setTeams(teamsRes.teams || []);
      setUnits(unitsRes.units || []);
      setShelters(sheltersRes.shelters || []);
      setActivities(
        (analyticsRes.recent_logs || []).slice(0, 6).map((log) => ({
          id: `log-${log.id}`,
          time: formatRelativeTime(log.created_at),
          actor: log.actor_name || 'System',
          detail: `${log.incident_title ? `#${log.incident_id} ${log.incident_title}: ` : ''}${log.notes || log.action}`,
          tone:
            log.action === 'unit_dispatched'
              ? '#3b82f6'
              : log.action === 'incident_reported'
                ? '#ef4444'
                : '#22d3ee',
        }))
      );
    } catch (err) {
      setApiError(err.message || 'Unable to load dashboard records from Flask API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, latestCreatedIncident]);

  useEffect(() => subscribe(() => loadDashboard()), [subscribe, loadDashboard]);

  const handleVerifyIncident = async (incidentId) => {
    try {
      await incidentsApi.update(incidentId, { verification_status: 'Verified' });
      pushToast(`Verified incident #${incidentId}`);
      await loadDashboard();
    } catch (err) {
      pushToast(err.message || 'Failed to verify incident');
    }
  };

  const totalIncidents = incidents.length;
  const newIncidents = incidents.filter((i) => i.verification_status === 'New' || i.status === 'new').length;
  const verifiedIncidents = incidents.filter(
    (i) => i.verification_status === 'Verified' || i.status === 'verified'
  ).length;
  const availableResources = resources.reduce((sum, r) => sum + r.available, 0);
  const availableTeams = teams.filter((t) => (t.status || '').toLowerCase() === 'available').length;
  const availableUnits = units.filter((u) => (u.status || '').toLowerCase() === 'available').length;

  return (
    <div className="dashboard-shell">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 21, letterSpacing: '-0.01em' }}>
            RESQSYNC Operations Dashboard
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Real-time overview of simulated emergency reports, resource inventory, and field readiness.
          </p>
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 12px',
            borderRadius: 999,
            background: 'rgba(34, 211, 238, 0.1)',
            border: '1px solid rgba(34, 211, 238, 0.28)',
            fontSize: 12,
            color: '#67e8f9',
          }}
        >
          <ShieldCheck size={14} />
          <span>{user ? `${user.name} • ${user.role}` : 'Sample Operations View'}</span>
        </div>
      </div>

      {/* 5 Core Dashboard KPIs */}
      <div className="dashboard-kpi-grid">
        <StatCard
          label="Total Incidents"
          value={totalIncidents}
          subtitle="Active + resolved log"
          accentColor="#3b82f6"
          icon={AlertTriangle}
        />
        <StatCard
          label="New Incidents"
          value={newIncidents}
          subtitle="Awaiting verification"
          accentColor="#f97316"
          icon={BellRing}
        />
        <StatCard
          label="Verified Incidents"
          value={verifiedIncidents}
          subtitle="Ready for team dispatch"
          accentColor="#22d3ee"
          icon={CheckCircle2}
        />
        <StatCard
          label="Available Resources"
          value={availableResources}
          subtitle="Kits, boats, gensets & cots"
          accentColor="#10b981"
          icon={PackageCheck}
        />
        <StatCard
          label="Response Teams"
          value={`${availableTeams}/${teams.length}`}
          subtitle={`${availableUnits}/${units.length} responder units ready`}
          accentColor="#38bdf8"
          icon={Users}
        />
      </div>

      {/* Primary Row: Recent Incident Reports + Map Preview */}
      {apiError && (
        <div role="alert" className="panel" style={{ padding: 12, color: '#fecaca', borderColor: 'rgba(239, 68, 68, 0.45)', background: 'var(--sev-critical-bg)', fontSize: 13 }}>
          {apiError}
        </div>
      )}
      {loading ? (
        <div className="panel" style={{ padding: 18, color: 'var(--text-secondary)', fontSize: 13 }}>
          Loading live operations telemetry from SQLite...
        </div>
      ) : (
        <div className="dashboard-main-grid">
          <RecentReportsTable
            incidents={incidents}
            statusFilter={statusFilter}
            onFilterChange={setStatusFilter}
            selectedId={selectedIncidentId}
            onSelect={setSelectedIncidentId}
            onVerifyIncident={handleVerifyIncident}
          />

          <MapPreviewCard
            incidents={incidents}
            teams={units}
            selectedIncidentId={selectedIncidentId}
            onSelectIncident={setSelectedIncidentId}
          />
        </div>
      )}

      {/* Secondary Row: Emergency Statistics + Recent Activity */}
      <div className="dashboard-secondary-grid">
        <EmergencyStatsCard incidents={incidents} resources={resources} shelters={shelters} />
        <RecentActivityCard activities={activities} />
      </div>
    </div>
  );
}

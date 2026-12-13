import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { teamsApi } from '../api/teamsApi';
import { Badge } from '../components/common/Badge';
import { StatCard } from '../components/common/StatCard';
import { DeleteTeamModal } from '../components/teams/DeleteTeamModal';
import { TeamFormModal } from '../components/teams/TeamFormModal';
import { useAuth } from '../context/AuthContext';
import { useLiveSync } from '../context/LiveSyncContext';
import { TEAM_CAPABILITIES, TEAM_STATUSES, TEAM_STATUS_STYLES } from '../utils/constants';
import { formatRelativeTime } from '../utils/geo';

export function TeamsPage() {
  const { canOperate } = useAuth();
  const { subscribe, pushToast } = useLiveSync();

  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [filters, setFilters] = useState({
    q: '',
    capability: 'all',
    status: 'all',
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadTeams = useCallback(async () => {
    setApiError('');
    try {
      const res = await teamsApi.list(filters);
      setTeams(res.teams || []);
    } catch (err) {
      setApiError(err.message || 'Unable to connect to Flask API (/api/teams).');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  useEffect(() => subscribe(() => loadTeams()), [subscribe, loadTeams]);

  const handleSaveTeam = async (payload, teamId) => {
    if (teamId) {
      await teamsApi.replace(teamId, payload);
      pushToast(`Rescue team #${teamId} updated`);
    } else {
      await teamsApi.create(payload);
      pushToast(`Created rescue team: ${payload.team_name}`);
    }
    await loadTeams();
  };

  const handleStatusChange = async (teamId, status) => {
    try {
      await teamsApi.update(teamId, { status });
      pushToast(`Team #${teamId} status set to ${status}`);
      await loadTeams();
    } catch (err) {
      setApiError(err.message || 'Failed to update team status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await teamsApi.remove(deleteTarget.id);
      pushToast(`Rescue team #${deleteTarget.id} deleted`);
      setDeleteTarget(null);
      await loadTeams();
    } catch (err) {
      setApiError(err.message || 'Failed to delete rescue team.');
    } finally {
      setDeleting(false);
    }
  };

  const availableCount = teams.filter((t) => t.status === 'Available').length;
  const assignedCount = teams.filter((t) => t.status === 'Assigned').length;
  const unavailableCount = teams.filter((t) => t.status === 'Unavailable').length;

  return (
    <div className="page-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Rescue Team Management</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Track rescue squads, capabilities, partner organizations, current locations, and live readiness.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={loadTeams}>
            <RefreshCw size={14} />
            Refresh
          </button>
          {canOperate && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setEditingTeam(null);
                setFormOpen(true);
              }}
            >
              <Plus size={14} />
              Add Rescue Team
            </button>
          )}
        </div>
      </div>

      {/* Team Summary KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        <StatCard
          label="Total Teams"
          value={teams.length}
          subtitle="Registered squads"
          accentColor="#3b82f6"
          icon={Users}
        />
        <StatCard
          label="Available"
          value={availableCount}
          subtitle="Ready for deployment"
          accentColor="#10b981"
          icon={CheckCircle2}
        />
        <StatCard
          label="Assigned"
          value={assignedCount}
          subtitle="Active field assignment"
          accentColor="#22d3ee"
          icon={UserCheck}
        />
        <StatCard
          label="Unavailable"
          value={unavailableCount}
          subtitle="Off-duty or restocking"
          accentColor="#ef4444"
          icon={UserX}
        />
      </div>

      {/* Search & Filters */}
      <div
        className="panel"
        style={{
          padding: 14,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: 10,
        }}
      >
        <div style={{ position: 'relative' }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            className="input"
            style={{ paddingLeft: 32 }}
            placeholder="Search team name, organization, capability, location..."
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          />
        </div>

        <select
          className="select"
          aria-label="Filter by capability"
          value={filters.capability}
          onChange={(e) => setFilters({ ...filters, capability: e.target.value })}
        >
          <option value="all">All Capabilities</option>
          {TEAM_CAPABILITIES.map((cap) => (
            <option key={cap} value={cap}>
              {cap}
            </option>
          ))}
        </select>

        <select
          className="select"
          aria-label="Filter by team status"
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
        >
          <option value="all">All Statuses</option>
          {TEAM_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {apiError && (
        <div
          role="alert"
          className="panel"
          style={{
            padding: 12,
            borderColor: 'rgba(239, 68, 68, 0.45)',
            background: 'var(--sev-critical-bg)',
            color: '#fecaca',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            fontSize: 13,
          }}
        >
          <span>{apiError}</span>
          <button type="button" className="btn btn-sm" onClick={loadTeams}>
            Retry
          </button>
        </div>
      )}

      {/* Teams Table */}
      <div className="panel" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: 24, color: 'var(--text-secondary)', fontSize: 13 }}>
            Loading rescue teams from Flask API...
          </div>
        ) : teams.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            No rescue teams match your search or status filter.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Team Name</th>
                <th>Organization</th>
                <th>Team Capability</th>
                <th>Current Location</th>
                <th>Team Status</th>
                <th>Last Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((team) => {
                const st = TEAM_STATUS_STYLES[team.status] || TEAM_STATUS_STYLES.Available;
                return (
                  <tr key={team.id}>
                    <td style={{ fontWeight: 600 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)', marginRight: 6 }}>
                        #{team.id}
                      </span>
                      {team.team_name}
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{team.organization}</td>
                    <td>
                      <Badge label={team.capability} />
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{team.current_location}</td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <Badge label={st.label} color={st.color} bg={st.bg} />
                        {canOperate && (
                          <select
                            className="select"
                            aria-label={`Status for ${team.team_name}`}
                            style={{ width: 128, padding: '3px 6px', fontSize: 11.5 }}
                            value={team.status}
                            onChange={(e) => handleStatusChange(team.id, e.target.value)}
                          >
                            {TEAM_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-primary)' }}>
                        {formatRelativeTime(team.updated_at)}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {team.updated_at ? new Date(team.updated_at).toLocaleString() : '—'}
                      </div>
                    </td>
                    <td>
                      {canOperate ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setEditingTeam(team);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil size={13} />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => setDeleteTarget(team)}
                          >
                            <Trash2 size={13} />
                            Delete
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Read-only</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <TeamFormModal
        open={formOpen}
        initialTeam={editingTeam}
        onClose={() => setFormOpen(false)}
        onSave={handleSaveTeam}
      />

      <DeleteTeamModal
        team={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

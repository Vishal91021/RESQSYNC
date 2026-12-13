import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { incidentsApi } from '../api/incidentsApi';
import { Badge } from '../components/common/Badge';
import { DeleteIncidentModal } from '../components/incidents/DeleteIncidentModal';
import { IncidentFormModal } from '../components/incidents/IncidentFormModal';
import { useAuth } from '../context/AuthContext';
import { useLiveSync } from '../context/LiveSyncContext';
import {
  INCIDENT_CATEGORIES,
  INCIDENT_PRIORITIES,
  SEVERITY_STYLES,
  VERIFICATION_STATUSES,
  VERIFICATION_STATUS_STYLES,
} from '../utils/constants';
import { formatRelativeTime } from '../utils/geo';

export function IncidentsPage() {
  const { canOperate } = useAuth();
  const { subscribe, pushToast } = useLiveSync();

  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [filters, setFilters] = useState({
    q: '',
    category: 'all',
    priority: 'all',
    verification_status: 'all',
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingIncident, setEditingIncident] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadIncidents = useCallback(async () => {
    setApiError('');
    try {
      const res = await incidentsApi.list(filters);
      setIncidents(res.incidents || []);
    } catch (err) {
      setApiError(err.message || 'Unable to connect to Flask API (/api/incidents).');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useEffect(() => subscribe(() => loadIncidents()), [subscribe, loadIncidents]);

  const handleSaveIncident = async (payload, incidentId) => {
    if (incidentId) {
      await incidentsApi.replace(incidentId, payload);
      pushToast(`Incident #${incidentId} updated`);
    } else {
      await incidentsApi.create(payload);
      pushToast('New incident report created');
    }
    await loadIncidents();
  };

  const handleVerificationChange = async (incidentId, verification_status) => {
    try {
      await incidentsApi.update(incidentId, { verification_status });
      pushToast(`Incident #${incidentId} marked as ${verification_status}`);
      await loadIncidents();
    } catch (err) {
      setApiError(err.message || 'Failed to update verification status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await incidentsApi.remove(deleteTarget.id);
      pushToast(`Incident #${deleteTarget.id} deleted`);
      setDeleteTarget(null);
      await loadIncidents();
    } catch (err) {
      setApiError(err.message || 'Failed to delete incident.');
    } finally {
      setDeleting(false);
    }
  };

  const openCreateModal = () => {
    setEditingIncident(null);
    setFormOpen(true);
  };

  const openEditModal = (inc) => {
    setEditingIncident(inc);
    setFormOpen(true);
  };

  return (
    <div className="page-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Incident Management</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Create, verify, edit, search, and manage emergency reports synced with the Flask API.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={loadIncidents}>
            <RefreshCw size={14} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
            <Plus size={14} />
            Create Incident Report
          </button>
        </div>
      </div>

      {/* Search & Filters Toolbar */}
      <div
        className="panel"
        style={{
          padding: 14,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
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
            placeholder="Search title, location, description, needs..."
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          />
        </div>

        <select
          className="select"
          aria-label="Filter by category"
          value={filters.category}
          onChange={(e) => setFilters({ ...filters, category: e.target.value })}
        >
          <option value="all">All Categories</option>
          {INCIDENT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          className="select"
          aria-label="Filter by priority"
          value={filters.priority}
          onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
        >
          <option value="all">All Priorities</option>
          {INCIDENT_PRIORITIES.map((prio) => (
            <option key={prio} value={prio}>
              {prio}
            </option>
          ))}
        </select>

        <select
          className="select"
          aria-label="Filter by verification status"
          value={filters.verification_status}
          onChange={(e) => setFilters({ ...filters, verification_status: e.target.value })}
        >
          <option value="all">All Verification</option>
          {VERIFICATION_STATUSES.map((vs) => (
            <option key={vs} value={vs}>
              {vs}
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
          <button type="button" className="btn btn-sm" onClick={loadIncidents}>
            Retry
          </button>
        </div>
      )}

      {/* Incidents Table */}
      <div className="panel" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: 24, color: 'var(--text-secondary)', fontSize: 13 }}>
            Loading incident records from Flask API...
          </div>
        ) : incidents.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            No incidents match the selected search or filter criteria.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Incident & Description</th>
                <th>Category</th>
                <th>Location</th>
                <th>Reported Needs</th>
                <th>Priority</th>
                <th>Verification Status</th>
                <th>Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((inc) => {
                const prioLabel = inc.priority || inc.severity || 'Medium';
                const prioStyle = SEVERITY_STYLES[prioLabel] || SEVERITY_STYLES.Medium;
                const verLabel = inc.verification_status || 'New';
                const verStyle = VERIFICATION_STATUS_STYLES[verLabel] || VERIFICATION_STATUS_STYLES.New;

                return (
                  <tr key={inc.id}>
                    <td style={{ maxWidth: 260 }}>
                      <div style={{ fontWeight: 600 }}>
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)', marginRight: 6 }}>
                          #{inc.id}
                        </span>
                        {inc.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                        {inc.description || '—'}
                      </div>
                    </td>
                    <td>
                      <Badge label={inc.category} />
                    </td>
                    <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {inc.location || inc.address || '—'}
                    </td>
                    <td style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 200 }}>
                      {inc.reported_needs || '—'}
                    </td>
                    <td>
                      <Badge label={prioStyle.label} color={prioStyle.color} bg={prioStyle.bg} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <Badge label={verStyle.label} color={verStyle.color} bg={verStyle.bg} />
                        {canOperate && (
                          <select
                            className="select"
                            aria-label={`Verification status for incident ${inc.id}`}
                            style={{ width: 132, padding: '3px 6px', fontSize: 11.5 }}
                            value={verLabel}
                            onChange={(e) => handleVerificationChange(inc.id, e.target.value)}
                          >
                            {VERIFICATION_STATUSES.map((vs) => (
                              <option key={vs} value={vs}>
                                {vs}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      {formatRelativeTime(inc.updated_at || inc.created_at)}
                    </td>
                    <td>
                      {canOperate ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="Edit incident"
                            onClick={() => openEditModal(inc)}
                          >
                            <Pencil size={13} />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            title="Delete incident"
                            onClick={() => setDeleteTarget(inc)}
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

      <IncidentFormModal
        open={formOpen}
        initialIncident={editingIncident}
        onClose={() => setFormOpen(false)}
        onSave={handleSaveIncident}
      />

      <DeleteIncidentModal
        incident={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

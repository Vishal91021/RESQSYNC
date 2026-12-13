import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Package,
  PackageCheck,
  PackageX,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { resourcesApi } from '../api/resourcesApi';
import { Badge } from '../components/common/Badge';
import { StatCard } from '../components/common/StatCard';
import { DeleteResourceModal } from '../components/resources/DeleteResourceModal';
import { ResourceFormModal } from '../components/resources/ResourceFormModal';
import { useAuth } from '../context/AuthContext';
import { useLiveSync } from '../context/LiveSyncContext';
import {
  RESOURCE_AVAILABILITY,
  RESOURCE_AVAILABILITY_STYLES,
  RESOURCE_TYPES,
} from '../utils/constants';
import { formatRelativeTime } from '../utils/geo';

export function ResourcesPage() {
  const { canOperate } = useAuth();
  const { subscribe, pushToast } = useLiveSync();

  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [filters, setFilters] = useState({
    q: '',
    resource_type: 'all',
    availability: 'all',
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingResource, setEditingResource] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadResources = useCallback(async () => {
    setApiError('');
    try {
      const res = await resourcesApi.list(filters);
      setResources(res.resources || []);
    } catch (err) {
      setApiError(err.message || 'Unable to connect to Flask API (/api/resources).');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  useEffect(() => subscribe(() => loadResources()), [subscribe, loadResources]);

  const handleSaveResource = async (payload, resourceId) => {
    if (resourceId) {
      await resourcesApi.replace(resourceId, payload);
      pushToast(`Resource #${resourceId} updated`);
    } else {
      await resourcesApi.create(payload);
      pushToast(`Added resource: ${payload.name}`);
    }
    await loadResources();
  };

  const handleAvailabilityChange = async (resourceId, availability) => {
    try {
      await resourcesApi.update(resourceId, { availability });
      pushToast(`Resource #${resourceId} marked ${availability}`);
      await loadResources();
    } catch (err) {
      setApiError(err.message || 'Failed to update availability.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await resourcesApi.remove(deleteTarget.id);
      pushToast(`Resource #${deleteTarget.id} deleted`);
      setDeleteTarget(null);
      await loadResources();
    } catch (err) {
      setApiError(err.message || 'Failed to delete resource.');
    } finally {
      setDeleting(false);
    }
  };

  const totalUnits = resources.reduce((sum, r) => sum + Number(r.quantity || 0), 0);
  const availableCount = resources.filter((r) => r.availability === 'Available').length;
  const assignedCount = resources.filter((r) => r.availability === 'Assigned').length;
  const unavailableCount = resources.filter((r) => r.availability === 'Unavailable').length;

  return (
    <div className="page-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Resource Management</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Manage emergency supplies, equipment quantities, staging locations, and organization custody in SQLite.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={loadResources}>
            <RefreshCw size={14} />
            Refresh
          </button>
          {canOperate && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setEditingResource(null);
                setFormOpen(true);
              }}
            >
              <Plus size={14} />
              Add Resource
            </button>
          )}
        </div>
      </div>

      {/* Resource Summary KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        <StatCard
          label="Total Resources"
          value={resources.length}
          subtitle={`${totalUnits} total units`}
          accentColor="#3b82f6"
          icon={Package}
        />
        <StatCard
          label="Available"
          value={availableCount}
          subtitle="Ready for allocation"
          accentColor="#10b981"
          icon={CheckCircle2}
        />
        <StatCard
          label="Assigned"
          value={assignedCount}
          subtitle="Deployed to operations"
          accentColor="#22d3ee"
          icon={PackageCheck}
        />
        <StatCard
          label="Unavailable"
          value={unavailableCount}
          subtitle="Depleted or maintenance"
          accentColor="#ef4444"
          icon={PackageX}
        />
      </div>

      {/* Search & Filter Toolbar */}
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
            placeholder="Search name, type, location, organization..."
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          />
        </div>

        <select
          className="select"
          aria-label="Filter by resource type"
          value={filters.resource_type}
          onChange={(e) => setFilters({ ...filters, resource_type: e.target.value })}
        >
          <option value="all">All Resource Types</option>
          {RESOURCE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          className="select"
          aria-label="Filter by availability"
          value={filters.availability}
          onChange={(e) => setFilters({ ...filters, availability: e.target.value })}
        >
          <option value="all">All Availability</option>
          {RESOURCE_AVAILABILITY.map((a) => (
            <option key={a} value={a}>
              {a}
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
          <button type="button" className="btn btn-sm" onClick={loadResources}>
            Retry
          </button>
        </div>
      )}

      {/* Resources Table */}
      <div className="panel" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: 24, color: 'var(--text-secondary)', fontSize: 13 }}>
            Loading resources from Flask + SQLite...
          </div>
        ) : resources.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            No resources found matching the current filters.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Resource</th>
                <th>Resource Type</th>
                <th>Quantity</th>
                <th>Location</th>
                <th>Organization</th>
                <th>Availability</th>
                <th>Last Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {resources.map((res) => {
                const availStyle =
                  RESOURCE_AVAILABILITY_STYLES[res.availability] ||
                  RESOURCE_AVAILABILITY_STYLES.Available;
                return (
                  <tr key={res.id}>
                    <td style={{ fontWeight: 600 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)', marginRight: 6 }}>
                        #{res.id}
                      </span>
                      {res.name}
                    </td>
                    <td>
                      <Badge label={res.resource_type} />
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 14 }}>
                      {res.quantity}
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{res.location}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{res.organization}</td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <Badge
                          label={availStyle.label}
                          color={availStyle.color}
                          bg={availStyle.bg}
                        />
                        {canOperate && (
                          <select
                            className="select"
                            aria-label={`Availability for ${res.name}`}
                            style={{ width: 128, padding: '3px 6px', fontSize: 11.5 }}
                            value={res.availability}
                            onChange={(e) => handleAvailabilityChange(res.id, e.target.value)}
                          >
                            {RESOURCE_AVAILABILITY.map((a) => (
                              <option key={a} value={a}>
                                {a}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-primary)' }}>
                        {formatRelativeTime(res.updated_at)}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {res.updated_at ? new Date(res.updated_at).toLocaleString() : '—'}
                      </div>
                    </td>
                    <td>
                      {canOperate ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setEditingResource(res);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil size={13} />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => setDeleteTarget(res)}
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

      <ResourceFormModal
        open={formOpen}
        initialResource={editingResource}
        onClose={() => setFormOpen(false)}
        onSave={handleSaveResource}
      />

      <DeleteResourceModal
        resource={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, X } from 'lucide-react';
import { unitsApi } from '../api/unitsApi';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useLiveSync } from '../context/LiveSyncContext';
import { DEFAULT_MAP_CENTER, UNIT_STATUS_STYLES, UNIT_TYPE_LABELS } from '../utils/constants';
import { formatCoords, formatRelativeTime } from '../utils/geo';

export function UnitsPage() {
  const { canDispatch, canOperate } = useAuth();
  const { subscribe, pushToast } = useLiveSync();

  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [form, setForm] = useState({
    callsign: '',
    unit_type: 'ambulance',
    capacity: 4,
    latitude: DEFAULT_MAP_CENTER[0],
    longitude: DEFAULT_MAP_CENTER[1],
  });

  const loadUnits = useCallback(async () => {
    setApiError('');
    try {
      const res = await unitsApi.list({ status: statusFilter });
      setUnits(res.units || []);
    } catch (err) {
      const msg = err.message || 'Failed to load units';
      setApiError(msg);
      pushToast(msg);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, pushToast]);

  useEffect(() => {
    loadUnits();
  }, [loadUnits]);

  useEffect(() => subscribe(() => loadUnits()), [subscribe, loadUnits]);

  const handleStatusChange = async (unitId, newStatus) => {
    setApiError('');
    try {
      await unitsApi.update(unitId, { status: newStatus });
      await loadUnits();
    } catch (err) {
      const msg = err.message || 'Failed to update unit';
      setApiError(msg);
      pushToast(msg);
    }
  };

  const handleCreateUnit = async (e) => {
    e.preventDefault();
    setApiError('');
    const cap = Number(form.capacity);
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (!form.callsign.trim()) {
      setApiError('Callsign is required.');
      return;
    }
    if (!Number.isInteger(cap) || cap < 1) {
      setApiError('Capacity must be a positive integer.');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setApiError('Latitude must be between -90 and 90 and longitude between -180 and 180.');
      return;
    }
    try {
      await unitsApi.create({
        ...form,
        callsign: form.callsign.trim(),
        capacity: cap,
        latitude: lat,
        longitude: lng,
      });
      setShowAdd(false);
      setForm({
        callsign: '',
        unit_type: 'ambulance',
        capacity: 4,
        latitude: DEFAULT_MAP_CENTER[0],
        longitude: DEFAULT_MAP_CENTER[1],
      });
      await loadUnits();
    } catch (err) {
      const msg = err.message || 'Failed to create unit';
      setApiError(msg);
      pushToast(msg);
    }
  };

  const startEditUnit = (unit) => {
    setEditingUnitId(unit.id);
    setEditForm({
      callsign: unit.callsign,
      unit_type: unit.unit_type,
      capacity: unit.capacity,
      latitude: unit.latitude,
      longitude: unit.longitude,
      status: unit.status,
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingUnitId || !editForm) return;
    setApiError('');
    const cap = Number(editForm.capacity);
    const lat = Number(editForm.latitude);
    const lng = Number(editForm.longitude);
    if (!editForm.callsign.trim()) {
      setApiError('Callsign is required.');
      return;
    }
    if (!Number.isInteger(cap) || cap < 1) {
      setApiError('Capacity must be a positive integer.');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setApiError('Coordinates out of range.');
      return;
    }
    try {
      await unitsApi.update(editingUnitId, {
        callsign: editForm.callsign.trim(),
        unit_type: editForm.unit_type,
        capacity: cap,
        latitude: lat,
        longitude: lng,
        status: editForm.status,
      });
      pushToast(`Updated unit ${editForm.callsign.trim().toUpperCase()}`);
      setEditingUnitId(null);
      setEditForm(null);
      await loadUnits();
    } catch (err) {
      const msg = err.message || 'Failed to update unit';
      setApiError(msg);
      pushToast(msg);
    }
  };

  return (
    <div className="page-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Responder Fleet & Units</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Live readiness status, GPS coordinates, and active incident assignments.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select
            className="select"
            style={{ width: 150 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="dispatched">Dispatched</option>
            <option value="on_scene">On Scene</option>
            <option value="offline">Offline</option>
          </select>
          <button type="button" className="btn btn-sm" onClick={loadUnits}>
            <RefreshCw size={14} /> Refresh
          </button>
          {canDispatch && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd((v) => !v)}>
              <Plus size={14} /> Register Unit
            </button>
          )}
        </div>
      </div>

      {showAdd && canDispatch && (
        <form
          onSubmit={handleCreateUnit}
          className="panel"
          style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, alignItems: 'end' }}
        >
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Callsign</label>
            <input
              className="input"
              required
              placeholder="MED-109"
              value={form.callsign}
              onChange={(e) => setForm({ ...form, callsign: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Unit Type</label>
            <select
              className="select"
              value={form.unit_type}
              onChange={(e) => setForm({ ...form, unit_type: e.target.value })}
            >
              {Object.entries(UNIT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Capacity</label>
            <input
              className="input"
              type="number"
              min="1"
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Latitude</label>
            <input
              className="input"
              type="number"
              step="any"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Longitude</label>
            <input
              className="input"
              type="number"
              step="any"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            Add
          </button>
        </form>
      )}

      {apiError && (
        <div
          role="alert"
          className="panel"
          style={{ padding: 12, color: '#fecaca', borderColor: 'rgba(239, 68, 68, 0.45)', background: 'var(--sev-critical-bg)', fontSize: 13 }}
        >
          {apiError}
        </div>
      )}

      {editingUnitId && editForm && canOperate && (
        <form
          onSubmit={handleSaveEdit}
          className="panel"
          aria-label="Edit Responder Unit"
          style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 10, alignItems: 'end', borderColor: 'rgba(34, 211, 238, 0.4)' }}
        >
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Edit Callsign</label>
            <input
              className="input"
              required
              value={editForm.callsign}
              onChange={(e) => setEditForm({ ...editForm, callsign: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Unit Type</label>
            <select
              className="select"
              value={editForm.unit_type}
              onChange={(e) => setEditForm({ ...editForm, unit_type: e.target.value })}
            >
              {Object.entries(UNIT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Capacity</label>
            <input
              className="input"
              type="number"
              min="1"
              value={editForm.capacity}
              onChange={(e) => setEditForm({ ...editForm, capacity: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Latitude</label>
            <input
              className="input"
              type="number"
              step="any"
              value={editForm.latitude}
              onChange={(e) => setEditForm({ ...editForm, latitude: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Longitude</label>
            <input
              className="input"
              type="number"
              step="any"
              value={editForm.longitude}
              onChange={(e) => setEditForm({ ...editForm, longitude: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="submit" className="btn btn-primary btn-sm">
              Save Unit
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setEditingUnitId(null);
                setEditForm(null);
              }}
            >
              <X size={13} />
            </button>
          </div>
        </form>
      )}

      <div className="panel" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: 20, fontSize: 13, color: 'var(--text-secondary)' }}>
            Loading responder units...
          </div>
        ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Callsign</th>
              <th>Type</th>
              <th>Status</th>
              <th>GPS Coordinates</th>
              <th>Crew Cap</th>
              <th>Active Assignment</th>
              <th>Updated</th>
              {canOperate && <th>Quick Status</th>}
            </tr>
          </thead>
          <tbody>
            {units.map((u) => {
              const st = UNIT_STATUS_STYLES[u.status] || UNIT_STATUS_STYLES.available;
              return (
                <tr key={u.id}>
                  <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{u.callsign}</td>
                  <td>{UNIT_TYPE_LABELS[u.unit_type] || u.unit_type}</td>
                  <td>
                    <Badge label={st.label} color={st.color} bg={st.bg} />
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-secondary)' }}>
                    {formatCoords(u.latitude, u.longitude)}
                  </td>
                  <td>{u.capacity}</td>
                  <td style={{ color: 'var(--text-secondary)' }}>
                    {u.active_incident_title ? `#${u.active_incident_id} ${u.active_incident_title}` : '—'}
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                    {formatRelativeTime(u.updated_at)}
                  </td>
                  {canOperate && (
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <select
                          className="select"
                          aria-label={`Status for unit ${u.callsign}`}
                          style={{ width: 125, padding: '4px 8px' }}
                          value={u.status}
                          onChange={(e) => handleStatusChange(u.id, e.target.value)}
                        >
                          <option value="available">Available</option>
                          <option value="dispatched">Dispatched</option>
                          <option value="on_scene">On Scene</option>
                          <option value="offline">Offline</option>
                        </select>
                        <button
                          type="button"
                          className="btn btn-sm"
                          title={`Edit unit ${u.callsign}`}
                          onClick={() => startEditUnit(u)}
                        >
                          <Pencil size={13} />
                          Edit
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        )}
      </div>
    </div>
  );
}

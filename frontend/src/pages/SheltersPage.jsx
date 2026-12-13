import { useCallback, useEffect, useState } from 'react';
import { Minus, Pencil, Phone, Plus, RefreshCw, X } from 'lucide-react';
import { sheltersApi } from '../api/sheltersApi';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useLiveSync } from '../context/LiveSyncContext';
import { DEFAULT_MAP_CENTER, SHELTER_STATUS_STYLES } from '../utils/constants';
import { formatCoords } from '../utils/geo';

const EMPTY_SHELTER = {
  name: '',
  address: '',
  latitude: DEFAULT_MAP_CENTER[0],
  longitude: DEFAULT_MAP_CENTER[1],
  capacity_total: 100,
  capacity_used: 0,
  status: 'open',
  resources_summary: 'Water, Blankets, First Aid',
  contact_phone: '',
};

export function SheltersPage() {
  const { user, canOperate } = useAuth();
  const canCreateShelter =
    user && ['admin', 'dispatcher', 'Coordinator', 'Organization / Resource Manager'].includes(user.role);
  const { subscribe, pushToast } = useLiveSync();
  const [shelters, setShelters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_SHELTER);
  const [editingShelter, setEditingShelter] = useState(null);
  const [editForm, setEditForm] = useState(null);

  const loadShelters = useCallback(async () => {
    setApiError('');
    try {
      const res = await sheltersApi.list();
      setShelters(res.shelters || []);
    } catch (err) {
      const msg = err.message || 'Failed to load shelters';
      setApiError(msg);
      pushToast(msg);
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadShelters();
  }, [loadShelters]);

  useEffect(() => subscribe(() => loadShelters()), [subscribe, loadShelters]);

  const validateShelterPayload = (raw) => {
    const capTotal = Number(raw.capacity_total);
    const capUsed = Number(raw.capacity_used);
    const lat = Number(raw.latitude);
    const lng = Number(raw.longitude);
    if (!raw.name.trim()) return 'Shelter name is required.';
    if (!Number.isInteger(capTotal) || capTotal < 0) return 'Total capacity must be a non-negative integer.';
    if (!Number.isInteger(capUsed) || capUsed < 0) return 'Occupied capacity must be a non-negative integer.';
    if (capUsed > capTotal) return 'Occupied capacity cannot exceed total capacity.';
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return 'Coordinates must have valid latitude (-90..90) and longitude (-180..180).';
    }
    return '';
  };

  const handleCreateShelter = async (e) => {
    e.preventDefault();
    const errMsg = validateShelterPayload(addForm);
    if (errMsg) {
      setApiError(errMsg);
      return;
    }
    setApiError('');
    try {
      await sheltersApi.create({
        ...addForm,
        name: addForm.name.trim(),
        address: addForm.address.trim(),
        resources_summary: addForm.resources_summary.trim(),
        contact_phone: addForm.contact_phone.trim(),
        capacity_total: Number(addForm.capacity_total),
        capacity_used: Number(addForm.capacity_used),
        latitude: Number(addForm.latitude),
        longitude: Number(addForm.longitude),
      });
      pushToast(`Added shelter: ${addForm.name.trim()}`);
      setAddForm(EMPTY_SHELTER);
      setShowAdd(false);
      await loadShelters();
    } catch (err) {
      const msg = err.message || 'Failed to create shelter';
      setApiError(msg);
      pushToast(msg);
    }
  };

  const openEditShelter = (s) => {
    setEditingShelter(s);
    setEditForm({
      name: s.name || '',
      address: s.address || '',
      latitude: s.latitude ?? DEFAULT_MAP_CENTER[0],
      longitude: s.longitude ?? DEFAULT_MAP_CENTER[1],
      capacity_total: s.capacity_total ?? 0,
      capacity_used: s.capacity_used ?? 0,
      status: s.status || 'open',
      resources_summary: s.resources_summary || '',
      contact_phone: s.contact_phone || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingShelter || !editForm) return;
    const errMsg = validateShelterPayload(editForm);
    if (errMsg) {
      setApiError(errMsg);
      return;
    }
    setApiError('');
    try {
      await sheltersApi.update(editingShelter.id, {
        name: editForm.name.trim(),
        address: editForm.address.trim(),
        latitude: Number(editForm.latitude),
        longitude: Number(editForm.longitude),
        capacity_total: Number(editForm.capacity_total),
        capacity_used: Number(editForm.capacity_used),
        status: editForm.status,
        resources_summary: editForm.resources_summary.trim(),
        contact_phone: editForm.contact_phone.trim(),
      });
      pushToast(`Updated shelter: ${editForm.name.trim()}`);
      setEditingShelter(null);
      setEditForm(null);
      await loadShelters();
    } catch (err) {
      const msg = err.message || 'Failed to update shelter';
      setApiError(msg);
      pushToast(msg);
    }
  };

  const adjustOccupancy = async (shelter, delta) => {
    const nextUsed = Math.max(0, Math.min(shelter.capacity_total, shelter.capacity_used + delta));
    setApiError('');
    try {
      await sheltersApi.update(shelter.id, { capacity_used: nextUsed });
      await loadShelters();
    } catch (err) {
      const msg = err.message || 'Failed to update shelter occupancy';
      setApiError(msg);
      pushToast(msg);
    }
  };

  const toggleStatus = async (shelter, status) => {
    setApiError('');
    try {
      await sheltersApi.update(shelter.id, { status });
      await loadShelters();
    } catch (err) {
      const msg = err.message || 'Failed to update shelter status';
      setApiError(msg);
      pushToast(msg);
    }
  };

  return (
    <div className="page-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Safe Zones & Relief Shelters</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Real-time occupancy tracking, medical/relief supplies, and intake readiness.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={loadShelters}>
            <RefreshCw size={14} /> Refresh
          </button>
          {canCreateShelter && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd((v) => !v)}>
              <Plus size={14} /> Add Shelter
            </button>
          )}
        </div>
      </div>

      {apiError && (
        <div
          role="alert"
          className="panel"
          style={{ padding: 12, color: '#fecaca', borderColor: 'rgba(239, 68, 68, 0.45)', background: 'var(--sev-critical-bg)', fontSize: 13 }}
        >
          {apiError}
        </div>
      )}

      {showAdd && canCreateShelter && (
        <form
          onSubmit={handleCreateShelter}
          aria-label="Add Safe Shelter"
          className="panel"
          style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end' }}
        >
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Shelter Name</label>
            <input
              className="input"
              required
              placeholder="Sector 12 Relief Hall"
              value={addForm.name}
              onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Address</label>
            <input
              className="input"
              placeholder="Civic Avenue"
              value={addForm.address}
              onChange={(e) => setAddForm({ ...addForm, address: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Total Capacity</label>
            <input
              className="input"
              type="number"
              min="0"
              value={addForm.capacity_total}
              onChange={(e) => setAddForm({ ...addForm, capacity_total: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Occupied Capacity</label>
            <input
              className="input"
              type="number"
              min="0"
              value={addForm.capacity_used}
              onChange={(e) => setAddForm({ ...addForm, capacity_used: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Latitude</label>
            <input
              className="input"
              type="number"
              step="any"
              value={addForm.latitude}
              onChange={(e) => setAddForm({ ...addForm, latitude: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Longitude</label>
            <input
              className="input"
              type="number"
              step="any"
              value={addForm.longitude}
              onChange={(e) => setAddForm({ ...addForm, longitude: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Supplies</label>
            <input
              className="input"
              value={addForm.resources_summary}
              onChange={(e) => setAddForm({ ...addForm, resources_summary: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Contact Phone</label>
            <input
              className="input"
              value={addForm.contact_phone}
              onChange={(e) => setAddForm({ ...addForm, contact_phone: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            Create Shelter
          </button>
        </form>
      )}

      {editingShelter && editForm && canOperate && (
        <form
          onSubmit={handleSaveEdit}
          aria-label="Edit Safe Shelter"
          className="panel"
          style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end', borderColor: 'rgba(34, 211, 238, 0.4)' }}
        >
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Edit Name</label>
            <input
              className="input"
              required
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Edit Address</label>
            <input
              className="input"
              value={editForm.address}
              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Edit Total Capacity</label>
            <input
              className="input"
              type="number"
              min="0"
              value={editForm.capacity_total}
              onChange={(e) => setEditForm({ ...editForm, capacity_total: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Edit Occupied Capacity</label>
            <input
              className="input"
              type="number"
              min="0"
              value={editForm.capacity_used}
              onChange={(e) => setEditForm({ ...editForm, capacity_used: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Edit Supplies</label>
            <input
              className="input"
              value={editForm.resources_summary}
              onChange={(e) => setEditForm({ ...editForm, resources_summary: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Edit Contact Phone</label>
            <input
              className="input"
              value={editForm.contact_phone}
              onChange={(e) => setEditForm({ ...editForm, contact_phone: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="submit" className="btn btn-primary btn-sm">
              Save Shelter
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setEditingShelter(null);
                setEditForm(null);
              }}
            >
              <X size={13} />
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="panel" style={{ padding: 20, fontSize: 13, color: 'var(--text-secondary)' }}>
          Loading relief shelters...
        </div>
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: 14 }}>
        {shelters.map((s) => {
          const st = SHELTER_STATUS_STYLES[s.status] || SHELTER_STATUS_STYLES.open;
          const pct = s.capacity_total > 0 ? Math.round((s.capacity_used / s.capacity_total) * 100) : 0;
          const availableBeds = Math.max(0, Number(s.capacity_total || 0) - Number(s.capacity_used || 0));
          return (
            <div key={s.id} className="panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15.5 }}>{s.name}</h3>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                    {s.address}
                  </div>
                </div>
                <Badge label={st.label} color={st.color} bg={st.bg} />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Occupancy</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                    {s.capacity_used} / {s.capacity_total} ({pct}%) • {availableBeds} avail
                  </span>
                </div>
                <div style={{ height: 8, background: 'var(--bg-canvas)', borderRadius: 999, overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${pct}%`,
                      background: pct >= 95 ? '#ef4444' : pct >= 75 ? '#f97316' : '#10b981',
                      transition: 'width 0.25s ease',
                    }}
                  />
                </div>
              </div>

              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                <strong style={{ color: 'var(--text-primary)' }}>Supplies:</strong> {s.resources_summary || 'Standard relief kit'}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)' }}>
                <span style={{ fontFamily: 'var(--font-mono)' }}>{formatCoords(s.latitude, s.longitude)}</span>
                {s.contact_phone && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Phone size={12} /> {s.contact_phone}
                  </span>
                )}
              </div>

              {canOperate && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--border-subtle)', gap: 6 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-sm" onClick={() => adjustOccupancy(s, -10)}>
                      <Minus size={12} /> 10
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => adjustOccupancy(s, 10)}>
                      <Plus size={12} /> 10
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => openEditShelter(s)}>
                      <Pencil size={12} /> Edit
                    </button>
                  </div>
                  <select
                    className="select"
                    aria-label={`Status for shelter ${s.name}`}
                    style={{ width: 105, padding: '4px 8px' }}
                    value={s.status}
                    onChange={(e) => toggleStatus(s, e.target.value)}
                  >
                    <option value="open">Open</option>
                    <option value="full">Full</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}

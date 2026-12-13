import { useEffect, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { CATEGORIES, DEFAULT_MAP_CENTER } from '../../utils/constants';

export function ReportIncidentModal({
  open,
  pickedCoords,
  onToggleMapPick,
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Fire',
    severity: 'high',
    reported_needs: '',
    address: '',
    caller_name: '',
    caller_phone: '',
    latitude: DEFAULT_MAP_CENTER[0],
    longitude: DEFAULT_MAP_CENTER[1],
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (pickedCoords) {
      setForm((prev) => ({
        ...prev,
        latitude: pickedCoords.lat,
        longitude: pickedCoords.lng,
      }));
    }
  }, [pickedCoords]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
      });
      setForm({
        title: '',
        description: '',
        category: 'Fire',
        severity: 'high',
        reported_needs: '',
        address: '',
        caller_name: '',
        caller_phone: '',
        latitude: DEFAULT_MAP_CENTER[0],
        longitude: DEFAULT_MAP_CENTER[1],
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to report incident');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Report Emergency Incident">
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Report Emergency Incident</h2>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {error && (
          <div style={{ padding: 10, borderRadius: 6, background: 'var(--sev-critical-bg)', color: '#fca5a5', fontSize: 13, marginBottom: 12 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Incident Title *
            </label>
            <input
              className="input"
              required
              placeholder="e.g. Multi-car collision near MG Road"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Category
              </label>
              <select
                className="select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Severity
              </label>
              <select
                className="select"
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value })}
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Description
            </label>
            <textarea
              className="textarea"
              rows={3}
              placeholder="Casualties, hazards, access obstructions..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Address / Landmark
            </label>
            <input
              className="input"
              placeholder="Street, junction, or building name"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Latitude
              </label>
              <input
                className="input"
                type="number"
                step="any"
                required
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Longitude
              </label>
              <input
                className="input"
                type="number"
                step="any"
                required
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              />
            </div>
            <button type="button" className="btn" onClick={onToggleMapPick}>
              <MapPin size={14} />
              Pick on Map
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Caller Name
              </label>
              <input
                className="input"
                placeholder="Optional"
                value={form.caller_name}
                onChange={(e) => setForm({ ...form, caller_name: e.target.value })}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Caller Phone
              </label>
              <input
                className="input"
                placeholder="+91-..."
                value={form.caller_phone}
                onChange={(e) => setForm({ ...form, caller_phone: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-danger" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Broadcast Incident'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

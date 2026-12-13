import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DEFAULT_MAP_CENTER,
  INCIDENT_CATEGORIES,
  INCIDENT_PRIORITIES,
  VERIFICATION_STATUSES,
} from '../../utils/constants';

const EMPTY_FORM = {
  title: '',
  category: 'Fire',
  priority: 'High',
  verification_status: 'New',
  location: '',
  description: '',
  reported_needs: '',
  latitude: DEFAULT_MAP_CENTER[0],
  longitude: DEFAULT_MAP_CENTER[1],
};

export function IncidentFormModal({ open, initialIncident, onClose, onSave }) {
  const isEditing = Boolean(initialIncident);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialIncident) {
      setForm({
        title: initialIncident.title || '',
        category: INCIDENT_CATEGORIES.includes(initialIncident.category)
          ? initialIncident.category
          : 'Fire',
        priority: initialIncident.priority || 'Medium',
        verification_status: initialIncident.verification_status || 'New',
        location: initialIncident.location || initialIncident.address || '',
        description: initialIncident.description || '',
        reported_needs: initialIncident.reported_needs || '',
        latitude: initialIncident.latitude ?? DEFAULT_MAP_CENTER[0],
        longitude: initialIncident.longitude ?? DEFAULT_MAP_CENTER[1],
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, initialIncident]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.title.trim()) {
      setError('Incident title is required.');
      return;
    }
    if (!form.location.trim()) {
      setError('Location is required.');
      return;
    }
    if (!form.description.trim()) {
      setError('Description is required.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          title: form.title.trim(),
          category: form.category,
          priority: form.priority,
          verification_status: form.verification_status,
          location: form.location.trim(),
          description: form.description.trim(),
          reported_needs: form.reported_needs.trim(),
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
        },
        initialIncident?.id
      );
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save incident.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Incident Report' : 'Create Incident Report'}
    >
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>
            {isEditing ? `Edit Incident #${initialIncident.id}` : 'Create Incident Report'}
          </h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              padding: 10,
              borderRadius: 6,
              background: 'var(--sev-critical-bg)',
              color: '#fca5a5',
              fontSize: 13,
              marginBottom: 12,
            }}
          >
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
              placeholder="e.g. Warehouse Fire at Sector 4"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Category *
              </label>
              <select
                className="select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {INCIDENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Priority *
              </label>
              <select
                className="select"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                {INCIDENT_PRIORITIES.map((prio) => (
                  <option key={prio} value={prio}>
                    {prio}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Verification *
              </label>
              <select
                className="select"
                value={form.verification_status}
                onChange={(e) => setForm({ ...form, verification_status: e.target.value })}
              >
                {VERIFICATION_STATUSES.map((vs) => (
                  <option key={vs} value={vs}>
                    {vs}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Location *
            </label>
            <input
              className="input"
              placeholder="Street, district, or landmark"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Description *
            </label>
            <textarea
              className="textarea"
              rows={3}
              placeholder="Describe structural damage, hazards, or casualties..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Reported Needs
            </label>
            <input
              className="input"
              placeholder="e.g. 2 Fire Engines, Trauma Ambulance, Potable Water"
              value={form.reported_needs}
              onChange={(e) => setForm({ ...form, reported_needs: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Latitude
              </label>
              <input
                className="input"
                type="number"
                step="any"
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
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Incident'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

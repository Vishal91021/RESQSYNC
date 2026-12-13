import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TEAM_CAPABILITIES, TEAM_STATUSES } from '../../utils/constants';

const EMPTY_TEAM = {
  team_name: '',
  organization: '',
  capability: 'Swift-Water Rescue',
  current_location: '',
  status: 'Available',
};

export function TeamFormModal({ open, initialTeam, onClose, onSave }) {
  const isEditing = Boolean(initialTeam);
  const [form, setForm] = useState(EMPTY_TEAM);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialTeam) {
      setForm({
        team_name: initialTeam.team_name || '',
        organization: initialTeam.organization || '',
        capability: initialTeam.capability || 'Swift-Water Rescue',
        current_location: initialTeam.current_location || '',
        status: initialTeam.status || 'Available',
      });
    } else {
      setForm(EMPTY_TEAM);
    }
  }, [open, initialTeam]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.team_name.trim()) {
      setError('Team name is required.');
      return;
    }
    if (!form.organization.trim()) {
      setError('Organization is required.');
      return;
    }
    if (!form.capability.trim()) {
      setError('Team capability is required.');
      return;
    }
    if (!form.current_location.trim()) {
      setError('Current location is required.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          team_name: form.team_name.trim(),
          organization: form.organization.trim(),
          capability: form.capability.trim(),
          current_location: form.current_location.trim(),
          status: form.status,
        },
        initialTeam?.id
      );
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save rescue team.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Rescue Team' : 'Add Rescue Team'}
    >
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>
            {isEditing ? `Edit Rescue Team #${initialTeam.id}` : 'Add Rescue Team'}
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
              Team Name *
            </label>
            <input
              className="input"
              placeholder="e.g. Alpha Swift-Water Squad"
              value={form.team_name}
              onChange={(e) => setForm({ ...form, team_name: e.target.value })}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Organization *
            </label>
            <input
              className="input"
              placeholder="e.g. Harbor Rescue Volunteers"
              value={form.organization}
              onChange={(e) => setForm({ ...form, organization: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Team Capability *
              </label>
              <select
                className="select"
                value={form.capability}
                onChange={(e) => setForm({ ...form, capability: e.target.value })}
              >
                {TEAM_CAPABILITIES.map((cap) => (
                  <option key={cap} value={cap}>
                    {cap}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Team Status *
              </label>
              <select
                className="select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {TEAM_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Current Location *
            </label>
            <input
              className="input"
              placeholder="Sector, staging area, or incident address"
              value={form.current_location}
              onChange={(e) => setForm({ ...form, current_location: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Team'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

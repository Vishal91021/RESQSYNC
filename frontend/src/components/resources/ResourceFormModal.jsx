import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { RESOURCE_AVAILABILITY, RESOURCE_TYPES } from '../../utils/constants';

const EMPTY_RESOURCE = {
  name: '',
  resource_type: 'Medical Supplies',
  quantity: 10,
  location: '',
  organization: '',
  availability: 'Available',
};

export function ResourceFormModal({ open, initialResource, onClose, onSave }) {
  const isEditing = Boolean(initialResource);
  const [form, setForm] = useState(EMPTY_RESOURCE);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialResource) {
      setForm({
        name: initialResource.name || '',
        resource_type: initialResource.resource_type || 'Medical Supplies',
        quantity: initialResource.quantity ?? 0,
        location: initialResource.location || '',
        organization: initialResource.organization || '',
        availability: initialResource.availability || 'Available',
      });
    } else {
      setForm(EMPTY_RESOURCE);
    }
  }, [open, initialResource]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const qty = Number(form.quantity);
    if (!form.name.trim()) {
      setError('Resource name is required.');
      return;
    }
    if (!form.resource_type.trim()) {
      setError('Resource type is required.');
      return;
    }
    if (!Number.isInteger(qty) || qty < 0) {
      setError('Quantity must be a non-negative whole number.');
      return;
    }
    if (!form.location.trim()) {
      setError('Location is required.');
      return;
    }
    if (!form.organization.trim()) {
      setError('Organization is required.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          name: form.name.trim(),
          resource_type: form.resource_type.trim(),
          quantity: qty,
          location: form.location.trim(),
          organization: form.organization.trim(),
          availability: form.availability,
        },
        initialResource?.id
      );
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save resource.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Resource' : 'Add Resource'}
    >
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>
            {isEditing ? `Edit Resource #${initialResource.id}` : 'Add Emergency Resource'}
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
              Resource Name *
            </label>
            <input
              className="input"
              placeholder="e.g. Trauma Medical Kits"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Resource Type *
              </label>
              <select
                className="select"
                value={form.resource_type}
                onChange={(e) => setForm({ ...form, resource_type: e.target.value })}
              >
                {RESOURCE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Quantity *
              </label>
              <input
                className="input"
                type="number"
                min="0"
                step="1"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
            </div>

            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Availability *
              </label>
              <select
                className="select"
                value={form.availability}
                onChange={(e) => setForm({ ...form, availability: e.target.value })}
              >
                {RESOURCE_AVAILABILITY.map((avail) => (
                  <option key={avail} value={avail}>
                    {avail}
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
              placeholder="Staging hub, depot, or sector"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Organization *
            </label>
            <input
              className="input"
              placeholder="e.g. Metro Health Corps"
              value={form.organization}
              onChange={(e) => setForm({ ...form, organization: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Add Resource'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

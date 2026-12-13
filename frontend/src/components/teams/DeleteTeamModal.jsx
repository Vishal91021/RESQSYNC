import { AlertTriangle, X } from 'lucide-react';

export function DeleteTeamModal({ team, deleting, onCancel, onConfirm }) {
  if (!team) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Confirm Delete Rescue Team">
      <div className="modal-card" style={{ maxWidth: 430 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fca5a5' }}>
            <AlertTriangle size={18} />
            <h2 style={{ margin: 0, fontSize: 16 }}>Delete Rescue Team #{team.id}</h2>
          </div>
          <button type="button" className="btn btn-sm" onClick={onCancel} disabled={deleting}>
            <X size={15} />
          </button>
        </div>

        <p style={{ margin: '0 0 18px', fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
          Are you sure you want to remove{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{team.team_name}</strong> ({team.organization})
          from the rescue team roster?
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onCancel} disabled={deleting}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Team'}
          </button>
        </div>
      </div>
    </div>
  );
}

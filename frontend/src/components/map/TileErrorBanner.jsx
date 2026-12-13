import { AlertTriangle, X } from 'lucide-react';

export function TileErrorBanner({ visible, onDismiss }) {
  if (!visible) return null;

  return (
    <div
      role="status"
      style={{
        position: 'absolute',
        bottom: 42,
        left: 12,
        zIndex: 1000,
        background: 'rgba(15, 23, 42, 0.94)',
        border: '1px solid rgba(249, 115, 22, 0.5)',
        borderRadius: 8,
        padding: '6px 10px',
        fontSize: 11.5,
        color: '#fed7aa',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        maxWidth: 360,
        boxShadow: '0 8px 20px rgba(0, 0, 0, 0.45)',
      }}
    >
      <AlertTriangle size={14} color="#f97316" style={{ flexShrink: 0 }} />
      <span>OpenStreetMap tiles unavailable. Check network access; markers remain interactive.</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss tile warning"
          style={{
            background: 'transparent',
            border: 'none',
            color: '#94a3b8',
            cursor: 'pointer',
            padding: 2,
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}

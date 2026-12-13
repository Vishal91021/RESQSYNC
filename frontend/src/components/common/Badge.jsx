export function Badge({ label, color, bg }) {
  return (
    <span
      className="badge"
      style={{
        color: color || '#e2e8f0',
        background: bg || 'rgba(148, 163, 184, 0.16)',
        border: `1px solid ${color ? `${color}44` : 'rgba(148, 163, 184, 0.3)'}`,
      }}
    >
      {label}
    </span>
  );
}

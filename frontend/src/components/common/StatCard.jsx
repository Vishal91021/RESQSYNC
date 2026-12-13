export function StatCard({ label, value, subtitle, accentColor, icon: Icon }) {
  return (
    <div className="stat-card">
      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value" style={accentColor ? { color: accentColor } : undefined}>
          {value}
        </div>
        {subtitle && (
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{subtitle}</div>
        )}
      </div>
      {Icon && (
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            background: accentColor ? `${accentColor}1f` : 'rgba(59,130,246,0.14)',
            color: accentColor || 'var(--accent-primary)',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Icon size={20} />
        </div>
      )}
    </div>
  );
}

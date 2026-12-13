import { Activity } from 'lucide-react';

export function RecentActivityCard({ activities }) {
  return (
    <section className="dashboard-card" aria-label="Recent Activity">
      <div className="dashboard-card-header">
        <h2 className="dashboard-card-title">
          <Activity size={16} color="var(--accent-cyan)" />
          Recent Activity
        </h2>
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
          LATEST {activities.length} EVENTS
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {activities.map((item) => (
          <div
            key={item.id}
            style={{
              display: 'flex',
              gap: 11,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                background: item.tone || 'var(--accent-cyan)',
                marginTop: 5,
                flexShrink: 0,
                boxShadow: `0 0 8px ${item.tone || '#22d3ee'}`,
              }}
            />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--text-primary)' }}>
                {item.detail}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, display: 'flex', justifyContent: 'space-between' }}>
                <span>{item.actor}</span>
                <span style={{ fontFamily: 'var(--font-mono)' }}>{item.time}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

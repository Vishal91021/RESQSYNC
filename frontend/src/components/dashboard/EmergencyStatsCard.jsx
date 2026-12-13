import { BarChart3 } from 'lucide-react';
import { SEVERITY_STYLES } from '../../utils/constants';
import { Badge } from '../common/Badge';

export function EmergencyStatsCard({ incidents, resources, shelters = [] }) {
  const defaultCats = ['fire', 'flood', 'earthquake', 'building collapse', 'accident'];
  const extraCats = Array.from(new Set(incidents.map((i) => (i.category || '').toLowerCase()).filter(Boolean)))
    .filter((c) => !defaultCats.includes(c));
  const categories = [...defaultCats, ...extraCats];
  const categoryCounts = categories.map((cat) => ({
    category: cat,
    count: incidents.filter((i) => (i.category || '').toLowerCase() === cat).length,
  }));
  const maxCount = Math.max(1, ...categoryCounts.map((c) => c.count));

  const verifiedCount = incidents.filter((i) => i.status === 'verified' || i.status === 'dispatched').length;
  const resolvedCount = incidents.filter((i) => i.status === 'resolved').length;
  const verificationPct = incidents.length
    ? Math.round(((verifiedCount + resolvedCount) / incidents.length) * 100)
    : 0;

  return (
    <section className="dashboard-card" aria-label="Emergency Statistics">
      <div className="dashboard-card-header">
        <h2 className="dashboard-card-title">
          <BarChart3 size={16} color="var(--accent-cyan)" />
          Emergency Statistics
        </h2>
        <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
          {verificationPct}% VERIFIED/HANDLED
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {['critical', 'high', 'medium', 'low'].map((sev) => {
          const count = incidents.filter((i) => i.severity === sev && i.status !== 'resolved').length;
          const style = SEVERITY_STYLES[sev];
          return (
            <Badge
              key={sev}
              label={`${style.label}: ${count}`}
              color={style.color}
              bg={style.bg}
            />
          );
        })}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {categoryCounts.map(({ category, count }) => (
          <div key={category} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 96, fontSize: 12.5, textTransform: 'capitalize', color: 'var(--text-secondary)' }}>
              {category}
            </span>
            <div style={{ flex: 1, height: 8, background: 'var(--bg-canvas)', borderRadius: 999, overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.round((count / maxCount) * 100)}%`,
                  background: 'linear-gradient(90deg, #2563eb, #22d3ee)',
                  borderRadius: 999,
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, width: 22, textAlign: 'right' }}>
              {count}
            </span>
          </div>
        ))}
      </div>

      <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.05em', marginBottom: 8 }}>
          AVAILABLE RESOURCE POOL
        </div>
        <div className="resource-chip-grid">
          {resources.map((res) => (
            <div key={res.id} className="resource-chip">
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{res.label}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, fontWeight: 700, color: 'var(--accent-cyan)' }}>
                {res.available}/{res.total}
              </span>
            </div>
          ))}
        </div>

        {shelters.length > 0 && (
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
              SAFE SHELTERS ({shelters.filter((s) => s.status === 'open').length}/{shelters.length} open)
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', color: '#10b981', fontWeight: 700 }}>
              {shelters.reduce((sum, s) => sum + Number(s.capacity_used || 0), 0)}/
              {shelters.reduce((sum, s) => sum + Number(s.capacity_total || 0), 0)} occupied •{' '}
              {shelters.reduce(
                (sum, s) => sum + Math.max(0, Number(s.capacity_total || 0) - Number(s.capacity_used || 0)),
                0
              )}{' '}
              free
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

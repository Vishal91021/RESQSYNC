import { Search } from 'lucide-react';
import { CATEGORIES, INCIDENT_STATUS_STYLES, SEVERITY_STYLES } from '../../utils/constants';
import { formatRelativeTime } from '../../utils/geo';
import { Badge } from '../common/Badge';

export function IncidentQueue({
  incidents,
  selectedId,
  onSelect,
  filters,
  onFilterChange,
}) {
  return (
    <section className="queue-pane" aria-label="Incident Triage Queue">
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, letterSpacing: '0.03em' }}>
            TRIAGE QUEUE ({incidents.length})
          </h2>
        </div>

        <div style={{ position: 'relative', marginBottom: 8 }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="Search title, address..."
            value={filters.q}
            onChange={(e) => onFilterChange({ ...filters, q: e.target.value })}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          <select
            className="select"
            aria-label="Filter by status"
            value={filters.status}
            onChange={(e) => onFilterChange({ ...filters, status: e.target.value })}
          >
            <option value="all">All Status</option>
            <option value="active">Active Only</option>
            <option value="reported">Reported</option>
            <option value="triaged">Triaged</option>
            <option value="dispatched">Dispatched</option>
            <option value="on_scene">On Scene</option>
            <option value="resolved">Resolved</option>
          </select>

          <select
            className="select"
            aria-label="Filter by severity"
            value={filters.severity}
            onChange={(e) => onFilterChange({ ...filters, severity: e.target.value })}
          >
            <option value="all">All Severity</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            className="select"
            aria-label="Filter by category"
            value={filters.category}
            onChange={(e) => onFilterChange({ ...filters, category: e.target.value })}
          >
            <option value="all">All Types</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div style={{ overflowY: 'auto', flex: 1 }}>
        {incidents.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            No incidents match the current filters.
          </div>
        ) : (
          incidents.map((inc) => {
            const sev = SEVERITY_STYLES[inc.severity] || SEVERITY_STYLES.medium;
            const st = INCIDENT_STATUS_STYLES[inc.status] || INCIDENT_STATUS_STYLES.reported;
            const isSelected = selectedId === inc.id;
            return (
              <button
                key={inc.id}
                type="button"
                onClick={() => onSelect(inc.id)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  background: isSelected ? 'var(--bg-elevated)' : 'transparent',
                  border: 'none',
                  borderBottom: '1px solid var(--border-subtle)',
                  borderLeft: `3px solid ${isSelected ? 'var(--accent-primary)' : sev.color}`,
                  padding: '12px 14px',
                  color: 'inherit',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <Badge label={sev.label} color={sev.color} bg={sev.bg} />
                    <Badge label={st.label} color={st.color} bg={st.bg} />
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {formatRelativeTime(inc.created_at)}
                  </span>
                </div>

                <div style={{ fontWeight: 600, fontSize: 13.5, lineHeight: 1.3 }}>
                  #{inc.id} {inc.title}
                </div>

                <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 215 }}>
                    {inc.address || 'Coordinates pinned'}
                  </span>
                  <span style={{ textTransform: 'uppercase', fontSize: 10.5, color: 'var(--text-muted)' }}>
                    {inc.category}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

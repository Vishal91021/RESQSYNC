import { CheckCircle2, ClipboardList } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SEVERITY_STYLES } from '../../utils/constants';
import { Badge } from '../common/Badge';

const REPORT_STATUS_STYLES = {
  new: { label: 'New', color: '#f97316', bg: 'rgba(249, 115, 22, 0.16)' },
  verified: { label: 'Verified', color: '#22d3ee', bg: 'rgba(34, 211, 238, 0.16)' },
  dispatched: { label: 'Dispatched', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.18)' },
  resolved: { label: 'Resolved', color: '#10b981', bg: 'rgba(16, 185, 129, 0.16)' },
};

export function RecentReportsTable({
  incidents,
  statusFilter,
  onFilterChange,
  selectedId,
  onSelect,
  onVerifyIncident,
}) {
  const { canOperate } = useAuth();
  const filtered =
    statusFilter === 'all'
      ? incidents
      : incidents.filter((inc) => inc.status === statusFilter);

  return (
    <section className="dashboard-card" aria-label="Recent Incident Reports">
      <div className="dashboard-card-header">
        <h2 className="dashboard-card-title">
          <ClipboardList size={16} color="var(--accent-cyan)" />
          Recent Incident Reports ({filtered.length})
        </h2>

        <select
          className="select"
          aria-label="Filter recent reports by status"
          style={{ width: 145, padding: '5px 8px', fontSize: 12.5 }}
          value={statusFilter}
          onChange={(e) => onFilterChange(e.target.value)}
        >
          <option value="all">All Reports</option>
          <option value="new">New</option>
          <option value="verified">Verified</option>
          <option value="dispatched">Dispatched</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>ID & Incident</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Reported</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((inc) => {
              const sev = SEVERITY_STYLES[inc.severity] || SEVERITY_STYLES.medium;
              const st = REPORT_STATUS_STYLES[inc.status] || REPORT_STATUS_STYLES.new;
              const isSelected = selectedId === inc.id;
              return (
                <tr
                  key={inc.id}
                  onClick={() => onSelect(inc.id)}
                  style={{
                    cursor: 'pointer',
                    background: isSelected ? 'rgba(34, 211, 238, 0.08)' : undefined,
                  }}
                >
                  <td>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)', marginRight: 6 }}>
                        {inc.id}
                      </span>
                      {inc.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {inc.location} • {inc.category}
                    </div>
                  </td>
                  <td>
                    <Badge label={sev.label} color={sev.color} bg={sev.bg} />
                  </td>
                  <td>
                    <Badge label={st.label} color={st.color} bg={st.bg} />
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-secondary)' }}>
                    {inc.reportedAt}
                  </td>
                  <td>
                    {inc.status === 'new' && canOperate ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ borderColor: 'rgba(34,211,238,0.4)', color: '#67e8f9' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onVerifyIncident(inc.id);
                        }}
                      >
                        <CheckCircle2 size={13} />
                        Verify
                      </button>
                    ) : (
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {inc.status === 'new' ? 'Pending' : 'Logged'}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

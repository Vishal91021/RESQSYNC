import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, Building2, Clock } from 'lucide-react';
import { apiRequest } from '../api/client';
import { incidentsApi } from '../api/incidentsApi';
import { Badge } from '../components/common/Badge';
import { StatCard } from '../components/common/StatCard';
import { useLiveSync } from '../context/LiveSyncContext';
import { SEVERITY_STYLES } from '../utils/constants';
import { formatRelativeTime } from '../utils/geo';

export function AnalyticsPage() {
  const { subscribe, pushToast } = useLiveSync();
  const [data, setData] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);

  const loadAnalytics = useCallback(async () => {
    try {
      const [res, actRes] = await Promise.all([
        incidentsApi.analytics(),
        apiRequest('/activity-logs?limit=15'),
      ]);
      setData(res);
      setActivityLogs(actRes.logs || []);
    } catch (err) {
      pushToast(err.message || 'Failed to load analytics');
    }
  }, [pushToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => subscribe(() => loadAnalytics()), [subscribe, loadAnalytics]);

  const summary = data?.summary;
  const bySeverity = data?.by_severity || [];
  const byCategory = data?.by_category || [];
  const logs = data?.recent_logs || [];
  const maxCat = Math.max(1, ...byCategory.map((c) => c.count));

  return (
    <div className="page-container">
      <div>
        <h1 style={{ margin: 0, fontSize: 20 }}>Operational Analytics & Audit Trail</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
          Incident breakdown, fleet readiness, shelter capacity, and chronological event logs.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        <StatCard
          label="Total Incidents"
          value={summary?.total_incidents ?? '—'}
          subtitle={`${summary?.resolved_incidents ?? 0} resolved`}
          icon={Activity}
        />
        <StatCard
          label="Critical Active"
          value={summary?.critical_active ?? '—'}
          subtitle={`${summary?.active_incidents ?? 0} total active`}
          accentColor="#ef4444"
          icon={AlertTriangle}
        />
        <StatCard
          label="Avg Dispatch Arrival"
          value={summary ? `${summary.avg_response_minutes}m` : '—'}
          subtitle="Measured from dispatch to arrival"
          accentColor="#06b6d4"
          icon={Clock}
        />
        <StatCard
          label="Shelter Beds Used"
          value={summary ? `${summary.used_capacity}/${summary.total_capacity}` : '—'}
          subtitle={`${summary?.open_shelters ?? 0} open shelters`}
          accentColor="#10b981"
          icon={Building2}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        <div className="panel" style={{ padding: 16 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 15 }}>Active Incidents by Severity</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {['critical', 'high', 'medium', 'low'].map((sev) => {
              const row = bySeverity.find((r) => r.severity === sev);
              const count = row ? row.count : 0;
              const style = SEVERITY_STYLES[sev];
              return (
                <div key={sev} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 80 }}>
                    <Badge label={style.label} color={style.color} bg={style.bg} />
                  </div>
                  <div style={{ flex: 1, height: 10, background: 'var(--bg-canvas)', borderRadius: 999, overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.min(100, count * 20)}%`,
                        background: style.color,
                      }}
                    />
                  </div>
                  <span style={{ fontFamily: 'var(--font-mono)', width: 24, textAlign: 'right' }}>{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel" style={{ padding: 16 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 15 }}>Incidents by Category</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {byCategory.map((c) => (
              <div key={c.category} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 110, fontSize: 13, textTransform: 'capitalize', color: 'var(--text-secondary)' }}>
                  {c.category}
                </span>
                <div style={{ flex: 1, height: 10, background: 'var(--bg-canvas)', borderRadius: 999, overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.round((c.count / maxCat) * 100)}%`,
                      background: 'var(--accent-primary)',
                    }}
                  />
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', width: 24, textAlign: 'right' }}>{c.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="panel" style={{ padding: 16 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: 15 }}>Recent Command Activity</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Incident</th>
              <th>Actor</th>
              <th>Event</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
                  {formatRelativeTime(l.created_at)}
                </td>
                <td>#{l.incident_id} {l.incident_title}</td>
                <td>{l.actor_name}</td>
                <td style={{ color: 'var(--text-secondary)' }}>{l.notes || l.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel" style={{ padding: 16 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: 15 }}>System & Audit Activity Logs</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Module</th>
              <th>Action</th>
              <th>Actor</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {activityLogs.map((a) => (
              <tr key={a.id}>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
                  {formatRelativeTime(a.created_at)}
                </td>
                <td>
                  <Badge label={a.entity_type} />
                </td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: '#67e8f9' }}>
                  {a.action}
                </td>
                <td>{a.actor_name}</td>
                <td style={{ color: 'var(--text-secondary)' }}>{a.details || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

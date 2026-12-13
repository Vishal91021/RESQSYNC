import { useState } from 'react';
import { CheckCircle2, Clock, MapPin, Send, Shield, Truck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  INCIDENT_STATUS_STYLES,
  SEVERITY_STYLES,
  UNIT_TYPE_LABELS,
  VERIFICATION_STATUS_STYLES,
} from '../../utils/constants';
import { formatCoords, formatRelativeTime } from '../../utils/geo';
import { Badge } from '../common/Badge';

const STATUS_WORKFLOW = ['reported', 'triaged', 'dispatched', 'on_scene', 'resolved'];

export function IncidentDetailPanel({
  detail,
  loading,
  onClose,
  onUpdateStatus,
  onOpenDispatch,
  onUpdateDispatch,
}) {
  const { canDispatch, canOperate } = useAuth();
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!detail && !loading) return null;

  const incident = detail?.incident;
  const dispatches = detail?.dispatches || [];
  const logs = detail?.logs || [];

  const handleStatusChange = async (newStatus) => {
    if (!incident) return;
    setSubmitting(true);
    try {
      await onUpdateStatus(incident.id, { status: newStatus, note: note.trim() || undefined });
      setNote('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!incident || !note.trim()) return;
    setSubmitting(true);
    try {
      await onUpdateStatus(incident.id, { note: note.trim() });
      setNote('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <aside className="detail-pane" aria-label="Incident Details">
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.06em' }}>
          INCIDENT BRIEFING {incident ? `#${incident.id}` : ''}
        </span>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close panel">
          <X size={14} />
        </button>
      </div>

      {loading || !incident ? (
        <div style={{ padding: 20, color: 'var(--text-secondary)', fontSize: 13 }}>
          Loading incident telemetry...
        </div>
      ) : (
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <Badge
                label={SEVERITY_STYLES[incident.severity]?.label || incident.severity}
                color={SEVERITY_STYLES[incident.severity]?.color}
                bg={SEVERITY_STYLES[incident.severity]?.bg}
              />
              <Badge
                label={INCIDENT_STATUS_STYLES[incident.status]?.label || incident.status}
                color={INCIDENT_STATUS_STYLES[incident.status]?.color}
                bg={INCIDENT_STATUS_STYLES[incident.status]?.bg}
              />
              {incident.verification_status && (
                <Badge
                  label={incident.verification_status}
                  color={VERIFICATION_STATUS_STYLES[incident.verification_status]?.color}
                  bg={VERIFICATION_STATUS_STYLES[incident.verification_status]?.bg}
                />
              )}
              <Badge label={incident.category} />
            </div>

            <h3 style={{ margin: '0 0 6px', fontSize: 16, lineHeight: 1.35 }}>{incident.title}</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {incident.description || 'No additional field description provided.'}
            </p>
            {incident.reported_needs && (
              <div style={{ marginTop: 8, fontSize: 12.5, color: 'var(--accent-cyan)' }}>
                <strong>Reported Needs:</strong> {incident.reported_needs}
              </div>
            )}
          </div>

          <div
            className="panel"
            style={{
              padding: 12,
              background: 'var(--bg-elevated)',
              fontSize: 12.5,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <MapPin size={14} color="var(--accent-cyan)" />
              <span>{incident.address || 'Pinned location'}</span>
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-muted)' }}>
              GPS: {formatCoords(incident.latitude, incident.longitude)}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text-secondary)' }}>
              <Clock size={14} />
              <span>
                Reported {formatRelativeTime(incident.created_at)} by {incident.caller_name || 'Unknown'}
                {incident.caller_phone ? ` (${incident.caller_phone})` : ''}
              </span>
            </div>
          </div>

          {/* Dispatch & Workflow Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>
                COMMAND ACTIONS
              </span>
              {canDispatch && incident.status !== 'resolved' && (
                <button type="button" className="btn btn-primary btn-sm" onClick={onOpenDispatch}>
                  <Truck size={14} />
                  Dispatch Unit
                </button>
              )}
            </div>

            {canOperate ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {STATUS_WORKFLOW.map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={submitting || incident.status === st}
                    onClick={() => handleStatusChange(st)}
                    className={`btn btn-sm ${incident.status === st ? 'btn-primary' : ''}`}
                  >
                    {INCIDENT_STATUS_STYLES[st]?.label || st}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
                <Shield size={13} />
                Sign in as Dispatcher or Responder to update status or dispatch units.
              </div>
            )}
          </div>

          {/* Assigned Units */}
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.05em', marginBottom: 8 }}>
              ASSIGNED UNITS ({dispatches.length})
            </div>
            {dispatches.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No units assigned yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {dispatches.map((d) => (
                  <div
                    key={d.id}
                    className="panel"
                    style={{ padding: 10, background: 'var(--bg-elevated)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                        {d.callsign}{' '}
                        <span style={{ fontWeight: 400, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>
                          ({UNIT_TYPE_LABELS[d.unit_type] || d.unit_type})
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        Status: <strong>{d.status}</strong> • {d.distance_km} km • ETA {d.eta_minutes}m
                      </div>
                    </div>

                    {canOperate && d.status !== 'cleared' && (
                      <div style={{ display: 'flex', gap: 5 }}>
                        {d.status !== 'arrived' && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onUpdateDispatch(d.id, 'arrived')}
                          >
                            Arrived
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onUpdateDispatch(d.id, 'cleared')}
                        >
                          <CheckCircle2 size={13} />
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Log Note Form */}
          {canOperate && (
            <form onSubmit={handleAddNote} style={{ display: 'flex', gap: 6 }}>
              <input
                className="input"
                placeholder="Add tactical log note..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button type="submit" className="btn btn-sm" disabled={submitting || !note.trim()}>
                <Send size={13} />
              </button>
            </form>
          )}

          {/* Operational Timeline */}
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.05em', marginBottom: 8 }}>
              TIMELINE AUDIT LOG
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {logs.map((l) => (
                <div
                  key={l.id}
                  style={{
                    borderLeft: '2px solid var(--border-strong)',
                    paddingLeft: 10,
                    fontSize: 12,
                  }}
                >
                  <div style={{ color: 'var(--text-primary)' }}>{l.notes || l.action}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 2 }}>
                    {l.actor_name} • {formatRelativeTime(l.created_at)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  MapPin,
  PackageX,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { incidentsApi } from '../api/incidentsApi';
import { resourcesApi } from '../api/resourcesApi';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useLiveSync } from '../context/LiveSyncContext';
import { SEVERITY_STYLES, VERIFICATION_STATUS_STYLES } from '../utils/constants';
import { formatRelativeTime } from '../utils/geo';

const DECISION_LABELS = {
  marked_unavailable: { label: 'Marked Unavailable', color: '#f97316', bg: 'rgba(249, 115, 22, 0.16)' },
  selected: { label: 'Advisory Selected', color: '#10b981', bg: 'rgba(16, 185, 129, 0.16)' },
  reallocated: { label: 'Reallocated', color: '#22d3ee', bg: 'rgba(34, 211, 238, 0.16)' },
  no_match_acknowledged: { label: 'No Match Logged', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.16)' },
  deferred: { label: 'Deferred', color: '#94a3b8', bg: 'rgba(100, 116, 139, 0.2)' },
};

export function MatchingPage() {
  const { user, canOperate } = useAuth();
  const { subscribe, pushToast } = useLiveSync();

  const [incidents, setIncidents] = useState([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState('');
  const [requiredQuantity, setRequiredQuantity] = useState(1);
  const [matchResult, setMatchResult] = useState(null);
  const [decisions, setDecisions] = useState([]);
  const [incidentNeeds, setIncidentNeeds] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [decisionNote, setDecisionNote] = useState('');
  const [lastRecalcInfo, setLastRecalcInfo] = useState('');

  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [actingId, setActingId] = useState(null);
  const [error, setError] = useState('');

  const loadIncidents = useCallback(async () => {
    setError('');
    try {
      const res = await incidentsApi.list({ status: 'active' });
      const list = res.incidents || [];
      setIncidents(list);
      if (list.length > 0 && !selectedIncidentId) {
        setSelectedIncidentId(String(list[0].id));
      }
    } catch (err) {
      setError(err.message || 'Unable to load incidents from Flask API.');
    } finally {
      setLoading(false);
    }
  }, [selectedIncidentId]);

  const loadDecisions = useCallback(async (incId) => {
    if (!incId) {
      setDecisions([]);
      setIncidentNeeds([]);
      setAllocations([]);
      return;
    }
    try {
      const [decRes, needsRes, allocRes] = await Promise.all([
        resourcesApi.listDecisions(incId),
        resourcesApi.listIncidentNeeds(incId),
        resourcesApi.listAllocations(incId),
      ]);
      setDecisions(decRes.decisions || []);
      setIncidentNeeds(needsRes.needs || []);
      setAllocations(allocRes.allocations || []);
    } catch {
      // ignore background decision fetch errors if main error is surfaced
    }
  }, []);

  const runMatching = useCallback(
    async (incId, qty, triggerLabel = 'Manual / Initial') => {
      if (!incId) {
        setMatchResult(null);
        return;
      }
      setEvaluating(true);
      setError('');
      try {
        const res = await resourcesApi.match(incId, Math.max(1, Number(qty) || 1));
        setMatchResult(res);
        setLastRecalcInfo(`${new Date().toLocaleTimeString()} (${triggerLabel})`);
      } catch (err) {
        setError(err.message || 'Failed to evaluate resource matches.');
      } finally {
        setEvaluating(false);
      }
    },
    []
  );

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useEffect(() => {
    if (selectedIncidentId) {
      runMatching(selectedIncidentId, requiredQuantity, 'Incident / Qty Selection');
      loadDecisions(selectedIncidentId);
    }
  }, [selectedIncidentId, requiredQuantity, runMatching, loadDecisions]);

  useEffect(() => {
    return subscribe((evtType) => {
      const relevant = [
        'incident.created',
        'incident.updated',
        'incident.deleted',
        'resource.updated',
        'resource.deleted',
        'decision.recorded',
      ];
      if (!relevant.includes(evtType)) return;
      loadIncidents();
      if (selectedIncidentId) {
        runMatching(selectedIncidentId, requiredQuantity, `Auto-Sync: ${evtType}`);
        loadDecisions(selectedIncidentId);
      }
    });
  }, [subscribe, loadIncidents, runMatching, loadDecisions, selectedIncidentId, requiredQuantity]);

  const handleMarkUnavailableAndReallocate = async (resource) => {
    if (!selectedIncidentId) return;
    setActingId(resource.id);
    setError('');
    try {
      const res = await resourcesApi.recordDecision({
        incident_id: Number(selectedIncidentId),
        resource_id: resource.id,
        decision_type: 'marked_unavailable',
        new_availability: 'Unavailable',
        required_quantity: Math.max(1, Number(requiredQuantity) || 1),
        actor_name: user?.name || 'Coordinator',
        notes: decisionNote.trim() || undefined,
      });
      setMatchResult(res.matching);
      setDecisionNote('');
      setLastRecalcInfo(`${new Date().toLocaleTimeString()} (Resource marked Unavailable)`);
      await loadDecisions(selectedIncidentId);
      pushToast(
        `Marked ${resource.name} Unavailable — recalculated: ${res.decision.recalculated_top_resource}`
      );
    } catch (err) {
      setError(err.message || 'Failed to reallocate resource.');
    } finally {
      setActingId(null);
    }
  };

  const handleRecordSelection = async (resource) => {
    if (!selectedIncidentId) return;
    setActingId(resource.id);
    setError('');
    try {
      const res = await resourcesApi.recordDecision({
        incident_id: Number(selectedIncidentId),
        resource_id: resource.id,
        decision_type: 'selected',
        required_quantity: Math.max(1, Number(requiredQuantity) || 1),
        actor_name: user?.name || 'Coordinator',
        notes:
          decisionNote.trim() ||
          `Coordinator approved advisory suggestion: ${resource.name} (${resource.organization}).`,
      });
      setMatchResult(res.matching);
      setDecisionNote('');
      await loadDecisions(selectedIncidentId);
      pushToast(`Recorded coordinator selection: ${resource.name}`);
    } catch (err) {
      setError(err.message || 'Failed to record selection.');
    } finally {
      setActingId(null);
    }
  };

  const handleAllocateStock = async (resource) => {
    if (!selectedIncidentId) return;
    setActingId(resource.id);
    setError('');
    try {
      const qty = Math.max(1, Number(requiredQuantity) || 1);
      await resourcesApi.allocate({
        incident_id: Number(selectedIncidentId),
        resource_id: resource.id,
        quantity_allocated: qty,
        notes: decisionNote.trim() || undefined,
      });
      setDecisionNote('');
      await Promise.all([
        runMatching(selectedIncidentId, qty, 'Stock Allocated'),
        loadDecisions(selectedIncidentId),
      ]);
      pushToast(`Allocated ${qty} units of ${resource.name}`);
    } catch (err) {
      setError(err.message || 'Failed to allocate resource stock.');
    } finally {
      setActingId(null);
    }
  };

  const handleReleaseAllocation = async (alloc) => {
    setActingId(`alloc-${alloc.id}`);
    setError('');
    try {
      await resourcesApi.releaseAllocation(alloc.id, 'Released');
      await Promise.all([
        runMatching(selectedIncidentId, requiredQuantity, 'Allocation Released'),
        loadDecisions(selectedIncidentId),
      ]);
      pushToast(`Released allocation #${alloc.id} (${alloc.resource_name})`);
    } catch (err) {
      setError(err.message || 'Failed to release allocation.');
    } finally {
      setActingId(null);
    }
  };

  const handleReallocateAllocation = async (alloc) => {
    const alternative = recommendations.find((r) => r.resource.id !== alloc.resource_id);
    if (!alternative) {
      setError('No alternative available resource meets the requirement for reallocation.');
      return;
    }
    setActingId(`alloc-${alloc.id}`);
    setError('');
    try {
      const res = await resourcesApi.reallocate(alloc.id, {
        new_resource_id: alternative.resource.id,
        quantity_allocated: alloc.quantity_allocated,
        mark_previous_unavailable: true,
        notes: decisionNote.trim() || undefined,
      });
      setMatchResult(res.matching);
      setDecisionNote('');
      await loadDecisions(selectedIncidentId);
      pushToast(`Reallocated to ${alternative.resource.name}`);
    } catch (err) {
      setError(err.message || 'Failed to reallocate resource.');
    } finally {
      setActingId(null);
    }
  };

  const handleAcknowledgeNoMatch = async () => {
    if (!selectedIncidentId) return;
    setActingId('no-match');
    setError('');
    try {
      await resourcesApi.recordDecision({
        incident_id: Number(selectedIncidentId),
        decision_type: 'no_match_acknowledged',
        required_quantity: Math.max(1, Number(requiredQuantity) || 1),
        actor_name: user?.name || 'Coordinator',
        notes: decisionNote.trim() || 'Coordinator acknowledged No Match Available.',
      });
      setDecisionNote('');
      await loadDecisions(selectedIncidentId);
      pushToast('No Match Available decision logged');
    } catch (err) {
      setError(err.message || 'Failed to record decision.');
    } finally {
      setActingId(null);
    }
  };

  const activeIncident = matchResult?.incident || null;
  const recommendations = matchResult?.recommendations || [];
  const excluded = matchResult?.excluded_summary || {
    unavailable_or_assigned: 0,
    insufficient_quantity: 0,
    capability_mismatch: 0,
  };

  return (
    <div className="page-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
            <SlidersHorizontal size={20} color="var(--accent-cyan)" />
            Dynamic Resource Matching & Reallocation
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Rule-based advisory recommendations that auto-recalculate whenever incident needs or resource availability change.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {lastRecalcInfo && (
            <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
              Recalculated: {lastRecalcInfo}
            </span>
          )}
          <button
            type="button"
            className="btn btn-sm"
            disabled={!selectedIncidentId || evaluating}
            onClick={() => runMatching(selectedIncidentId, requiredQuantity, 'Manual Refresh')}
          >
            <RefreshCw size={14} />
            Recalculate
          </button>
        </div>
      </div>

      {/* Advisory Banner */}
      <div
        className="panel"
        style={{
          padding: '12px 14px',
          borderColor: 'rgba(34, 211, 238, 0.35)',
          background: 'rgba(6, 182, 212, 0.1)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          fontSize: 13,
          color: '#cffafe',
        }}
      >
        <ShieldAlert size={18} color="#22d3ee" style={{ flexShrink: 0 }} />
        <div>
          <strong>Advisory Only:</strong> All matches are transparent guidance for human coordinators.
          RESQSYNC never autonomously dispatches emergency teams.
        </div>
      </div>

      {/* Controls & Optional Coordinator Note */}
      <div
        className="panel"
        style={{
          padding: 14,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <div>
          <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 5 }}>
            Target Active Incident
          </label>
          <select
            className="select"
            aria-label="Select incident for resource matching"
            value={selectedIncidentId}
            onChange={(e) => setSelectedIncidentId(e.target.value)}
            disabled={loading || incidents.length === 0}
          >
            {incidents.length === 0 ? (
              <option value="">No active incidents found</option>
            ) : (
              incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  #{inc.id} — {inc.title} ({inc.category} • {inc.priority || inc.severity})
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 5 }}>
            Minimum Required Quantity
          </label>
          <input
            className="input"
            type="number"
            min="1"
            step="1"
            value={requiredQuantity}
            onChange={(e) => setRequiredQuantity(Math.max(1, Number(e.target.value) || 1))}
          />
        </div>

        <div>
          <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 5 }}>
            Coordinator Decision Note (Optional)
          </label>
          <input
            className="input"
            placeholder="Reason for reallocation or selection..."
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="panel"
          style={{
            padding: 12,
            borderColor: 'rgba(239, 68, 68, 0.45)',
            background: 'var(--sev-critical-bg)',
            color: '#fecaca',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
          }}
        >
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Incident Context & Exclusion Summary */}
      {activeIncident && (
        <div
          className="panel"
          style={{
            padding: 14,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 14.5 }}>
                #{activeIncident.id} {activeIncident.title}
              </strong>
              <Badge label={activeIncident.category} />
              <Badge
                label={activeIncident.priority}
                color={SEVERITY_STYLES[activeIncident.priority]?.color}
                bg={SEVERITY_STYLES[activeIncident.priority]?.bg}
              />
              <Badge
                label={activeIncident.verification_status}
                color={VERIFICATION_STATUS_STYLES[activeIncident.verification_status]?.color}
                bg={VERIFICATION_STATUS_STYLES[activeIncident.verification_status]?.bg}
              />
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <strong>Location:</strong> {activeIncident.location || 'Pinned coordinates'} •{' '}
              <strong>Reported Needs:</strong> {activeIncident.reported_needs || 'None specified'}
            </div>
            {incidentNeeds.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {incidentNeeds.map((need) => (
                  <button
                    key={need.id}
                    type="button"
                    className="btn btn-sm"
                    style={{ fontSize: 11.5 }}
                    onClick={() => setRequiredQuantity(Math.max(1, Number(need.quantity_needed) || 1))}
                  >
                    Need: {need.quantity_needed} {need.unit} {need.item_name} ({need.status})
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12,
              color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            <Info size={14} color="var(--accent-cyan)" />
            <span>
              Excluded: {excluded.unavailable_or_assigned} Unavailable/Assigned •{' '}
              {excluded.insufficient_quantity} Insufficient Qty •{' '}
              {excluded.capability_mismatch} Non-Matching Type
            </span>
          </div>
        </div>
      )}

      {/* Ranked Suggestions or No Match Available */}
      {evaluating ? (
        <div className="panel" style={{ padding: 24, fontSize: 13, color: 'var(--text-secondary)' }}>
          Recalculating rule-based resource matches...
        </div>
      ) : matchResult && (matchResult.status === 'No Match Available' || recommendations.length === 0) ? (
        <div
          className="panel"
          style={{
            padding: 34,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            borderColor: 'rgba(249, 115, 22, 0.35)',
          }}
        >
          <PackageX size={34} color="#f97316" />
          <h2 style={{ margin: 0, fontSize: 18, color: '#fdba74' }}>No Match Available</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 540 }}>
            No currently <strong>Available</strong> resource meets the capability requirement and
            minimum quantity of <strong>{matchResult.required_quantity}</strong>. Mark a resource
            available in Resource Management or record a coordinator acknowledgement below.
          </p>
          {canOperate && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={actingId === 'no-match'}
              onClick={handleAcknowledgeNoMatch}
            >
              <ClipboardCheck size={14} />
              {actingId === 'no-match' ? 'Recording...' : 'Acknowledge No Match & Record Decision'}
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {recommendations.map((rec) => {
            const res = rec.resource;
            const busy = actingId === res.id;
            return (
              <article key={res.id} className="dashboard-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Badge
                        label={`Rank #${rec.rank}`}
                        color="#22d3ee"
                        bg="rgba(34, 211, 238, 0.16)"
                      />
                      <h3 style={{ margin: 0, fontSize: 16 }}>{res.name}</h3>
                      <Badge label={res.resource_type} />
                      <Badge label={res.availability} color="#10b981" bg="rgba(16, 185, 129, 0.16)" />
                    </div>
                    <div style={{ marginTop: 6, fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                      <span>
                        <strong>Org:</strong> {res.organization}
                      </span>
                      <span>
                        <strong>Qty Available:</strong>{' '}
                        <span style={{ fontFamily: 'var(--font-mono)', color: '#67e8f9' }}>{res.quantity}</span>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={13} color="var(--accent-cyan)" />
                        {res.location} ({rec.distance_km} km away)
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={13} />
                        {rec.freshness_label} ({rec.age_minutes}m ago)
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                    {canOperate && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busy}
                          onClick={() => handleAllocateStock(res)}
                        >
                          <CheckCircle2 size={14} />
                          Allocate Stock
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ borderColor: 'rgba(16, 185, 129, 0.4)', color: '#6ee7b7' }}
                          disabled={busy}
                          onClick={() => handleRecordSelection(res)}
                        >
                          <CheckCircle2 size={14} />
                          Record Selection
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() => handleMarkUnavailableAndReallocate(res)}
                        >
                          <Ban size={14} />
                          {busy ? 'Recalculating...' : 'Mark Unavailable & Reallocate'}
                        </button>
                      </div>
                    )}

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        Advisory Score
                      </div>
                      <div style={{ fontSize: 23, fontWeight: 700, fontFamily: 'var(--font-mono)', color: '#22d3ee' }}>
                        {rec.total_score}
                        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>/{rec.max_score}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Transparent 6-Rule Breakdown */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                    gap: 10,
                    paddingTop: 10,
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  {rec.criteria.map((c) => {
                    const pct = Math.round((c.score / c.max_score) * 100);
                    return (
                      <div
                        key={c.key}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 8,
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, marginBottom: 5 }}>
                          <span>{c.label}</span>
                          <span style={{ fontFamily: 'var(--font-mono)', color: '#67e8f9' }}>
                            {c.score}/{c.max_score}
                          </span>
                        </div>
                        <div style={{ height: 5, background: 'var(--bg-canvas)', borderRadius: 999, overflow: 'hidden', marginBottom: 6 }}>
                          <div
                            style={{
                              height: '100%',
                              width: `${pct}%`,
                              background: 'linear-gradient(90deg, #2563eb, #22d3ee)',
                            }}
                          />
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          {c.explanation}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Active Resource Allocations */}
      <section className="dashboard-card" aria-label="Resource Allocations">
        <div className="dashboard-card-header">
          <h2 className="dashboard-card-title">
            <ClipboardCheck size={16} color="var(--accent-cyan)" />
            Resource Allocations ({allocations.length})
          </h2>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            STOCK-TRACKED IN SQLITE
          </span>
        </div>

        {allocations.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            No stock allocations recorded for this incident yet.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Resource</th>
                  <th>Allocated Qty</th>
                  <th>Status</th>
                  <th>Remaining Stock</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {allocations.map((a) => (
                  <tr key={a.id}>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>#{a.id}</td>
                    <td style={{ fontWeight: 600 }}>{a.resource_name || '—'}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{a.quantity_allocated}</td>
                    <td>
                      <Badge label={a.status} />
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', color: '#67e8f9' }}>
                      {a.resource_quantity ?? '—'} ({a.resource_availability || '—'})
                    </td>
                    <td>
                      {a.status === 'Active' && canOperate ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={actingId === `alloc-${a.id}`}
                            onClick={() => handleReallocateAllocation(a)}
                          >
                            Reallocate
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={actingId === `alloc-${a.id}`}
                            onClick={() => handleReleaseAllocation(a)}
                          >
                            Release
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {a.status === 'Active' ? 'Read-only' : 'Closed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recorded Coordinator Decisions Log */}
      <section className="dashboard-card" aria-label="Coordinator Decision Log">
        <div className="dashboard-card-header">
          <h2 className="dashboard-card-title">
            <ClipboardCheck size={16} color="var(--accent-cyan)" />
            Coordinator Decision Log ({decisions.length})
          </h2>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            PERSISTED IN SQLITE
          </span>
        </div>

        {decisions.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            No coordinator decisions recorded for this incident yet.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Decision</th>
                  <th>Resource</th>
                  <th>Next Suggested Match</th>
                  <th>Coordinator</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {decisions.map((d) => {
                  const st = DECISION_LABELS[d.decision_type] || DECISION_LABELS.deferred;
                  return (
                    <tr key={d.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
                        {formatRelativeTime(d.created_at)}
                      </td>
                      <td>
                        <Badge label={st.label} color={st.color} bg={st.bg} />
                      </td>
                      <td style={{ fontWeight: 600 }}>{d.resource_name || '—'}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: '#67e8f9' }}>
                        {d.recalculated_top_resource || '—'}
                      </td>
                      <td>{d.actor_name}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{d.notes}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

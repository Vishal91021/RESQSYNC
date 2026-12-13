import { useEffect, useState } from 'react';
import { Navigation, Truck, X } from 'lucide-react';
import { incidentsApi } from '../../api/incidentsApi';
import { UNIT_TYPE_LABELS } from '../../utils/constants';
import { Badge } from '../common/Badge';

export function DispatchModal({ incident, open, onClose, onAssign }) {
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [assigningId, setAssigningId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !incident) return;
    setLoading(true);
    setError('');
    incidentsApi
      .recommendedUnits(incident.id)
      .then((res) => setUnits(res.units || []))
      .catch((err) => setError(err.message || 'Failed to load available units'))
      .finally(() => setLoading(false));
  }, [open, incident?.id]);

  if (!open || !incident) return null;

  const handleAssign = async (unitId) => {
    setAssigningId(unitId);
    setError('');
    try {
      await onAssign(incident.id, unitId);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to dispatch unit');
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Dispatch Responder Unit">
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 17 }}>Dispatch Unit — #{incident.id}</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              {incident.title}
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {error && (
          <div style={{ padding: 10, borderRadius: 6, background: 'var(--sev-critical-bg)', color: '#fca5a5', fontSize: 13, marginBottom: 12 }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ padding: 20, color: 'var(--text-secondary)', fontSize: 13 }}>
            Computing Haversine proximity & unit affinity...
          </div>
        ) : units.length === 0 ? (
          <div style={{ padding: 20, color: 'var(--text-muted)', fontSize: 13 }}>
            No available responder units in the active pool. Clear an existing dispatch or bring an offline unit online.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {units.map((u) => (
              <div
                key={u.id}
                className="panel"
                style={{
                  padding: 12,
                  background: 'var(--bg-elevated)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', fontSize: 14 }}>
                      {u.callsign}
                    </span>
                    <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {UNIT_TYPE_LABELS[u.unit_type] || u.unit_type}
                    </span>
                    {u.recommended && (
                      <Badge label="Best Match" color="#10b981" bg="rgba(16, 185, 129, 0.16)" />
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, display: 'flex', gap: 12 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Navigation size={12} /> {u.distance_km} km away
                    </span>
                    <span>ETA ~{u.eta_minutes} min</span>
                    <span>Crew cap: {u.capacity}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={assigningId === u.id}
                  onClick={() => handleAssign(u.id)}
                >
                  <Truck size={14} />
                  {assigningId === u.id ? 'Sending...' : 'Dispatch'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

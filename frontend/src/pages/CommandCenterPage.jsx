import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, Clock, Truck } from 'lucide-react';
import { dispatchesApi } from '../api/dispatchesApi';
import { incidentsApi } from '../api/incidentsApi';
import { resourcesApi } from '../api/resourcesApi';
import { sheltersApi } from '../api/sheltersApi';
import { unitsApi } from '../api/unitsApi';
import { StatCard } from '../components/common/StatCard';
import { DispatchModal } from '../components/dispatch/DispatchModal';
import { IncidentDetailPanel } from '../components/incidents/IncidentDetailPanel';
import { IncidentQueue } from '../components/incidents/IncidentQueue';
import { TacticalMap } from '../components/map/TacticalMap';
import { useLiveSync } from '../context/LiveSyncContext';
import {
  FICTIONAL_MAP_INCIDENTS,
  FICTIONAL_MAP_SHELTERS,
  FICTIONAL_MAP_UNITS,
  FICTIONAL_RESOURCE_LOCATIONS,
} from '../data/mockMapData';

export function CommandCenterPage({
  pickingLocation,
  onPickLocation,
  refreshSignal,
}) {
  const { subscribe, pushToast } = useLiveSync();

  const [incidents, setIncidents] = useState([]);
  const [units, setUnits] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [resourceLocations, setResourceLocations] = useState([]);
  const [dispatches, setDispatches] = useState([]);
  const [summary, setSummary] = useState(null);
  const [offlineFallback, setOfflineFallback] = useState(false);

  const [filters, setFilters] = useState({
    status: 'all',
    severity: 'all',
    category: 'all',
    q: '',
  });
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [dispatchOpen, setDispatchOpen] = useState(false);

  const applyLocalFallback = useCallback(() => {
    const filtered = FICTIONAL_MAP_INCIDENTS.filter((inc) => {
      if (filters.status !== 'all') {
        if (filters.status === 'active' && inc.status === 'resolved') return false;
        if (filters.status !== 'active' && inc.status !== filters.status) return false;
      }
      if (filters.severity !== 'all' && inc.severity !== filters.severity) return false;
      if (
        filters.category !== 'all' &&
        inc.category.toLowerCase() !== filters.category.toLowerCase()
      ) {
        return false;
      }
      if (filters.q.trim()) {
        const q = filters.q.trim().toLowerCase();
        const hay = `${inc.title} ${inc.address} ${inc.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    setIncidents(filtered);
    setUnits(FICTIONAL_MAP_UNITS);
    setShelters(FICTIONAL_MAP_SHELTERS);
    setResourceLocations(FICTIONAL_RESOURCE_LOCATIONS);
    setDispatches([]);
    setSummary({
      active_incidents: FICTIONAL_MAP_INCIDENTS.filter((i) => i.status !== 'resolved').length,
      awaiting_triage: FICTIONAL_MAP_INCIDENTS.filter((i) => i.status === 'reported').length,
      critical_active: FICTIONAL_MAP_INCIDENTS.filter(
        (i) => i.status !== 'resolved' && i.severity === 'critical'
      ).length,
      available_units: FICTIONAL_MAP_UNITS.filter((u) => u.status === 'available').length,
      total_units: FICTIONAL_MAP_UNITS.length,
      deployed_units: FICTIONAL_MAP_UNITS.filter((u) => u.status !== 'available').length,
      avg_response_minutes: 4.5,
    });
    setOfflineFallback(true);
  }, [filters]);

  const loadAll = useCallback(async () => {
    try {
      const [incRes, unitRes, shelterRes, resRes, dispRes, analyticsRes] = await Promise.all([
        incidentsApi.list(filters),
        unitsApi.list(),
        sheltersApi.list(),
        resourcesApi.list(),
        dispatchesApi.list(true),
        incidentsApi.analytics(),
      ]);
      setIncidents(incRes.incidents || []);
      setUnits(unitRes.units || []);
      setShelters(shelterRes.shelters || []);
      setResourceLocations(
        (resRes.resources || [])
          .filter((r) => r.latitude != null && r.longitude != null)
          .map((r) => ({
            id: r.id,
            name: r.name,
            resource_type: r.resource_type,
            status: r.availability,
            inventory: `${r.quantity} units (${r.organization})`,
            address: r.location,
            latitude: r.latitude,
            longitude: r.longitude,
          }))
      );
      setDispatches(dispRes.dispatches || []);
      setSummary(analyticsRes.summary || null);
      setOfflineFallback(false);
    } catch {
      applyLocalFallback();
    }
  }, [filters, applyLocalFallback]);

  const loadDetail = useCallback(async (id) => {
    if (!id) {
      setDetail(null);
      return;
    }
    if (offlineFallback) {
      const found = FICTIONAL_MAP_INCIDENTS.find((i) => i.id === id);
      setDetail(found ? { incident: found, dispatches: [], logs: [] } : null);
      return;
    }
    setDetailLoading(true);
    try {
      const res = await incidentsApi.get(id);
      setDetail(res);
    } catch {
      const found = FICTIONAL_MAP_INCIDENTS.find((i) => i.id === id);
      if (found) {
        setDetail({ incident: found, dispatches: [], logs: [] });
      } else {
        pushToast('Failed to load incident details');
      }
    } finally {
      setDetailLoading(false);
    }
  }, [offlineFallback, pushToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshSignal]);

  useEffect(() => {
    loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    return subscribe(() => {
      loadAll();
      if (selectedId) loadDetail(selectedId);
    });
  }, [subscribe, loadAll, loadDetail, selectedId]);

  const selectedIncident = incidents.find((i) => i.id === selectedId) || detail?.incident || null;

  const handleUpdateIncident = async (id, payload) => {
    await incidentsApi.update(id, payload);
    await loadAll();
    await loadDetail(id);
  };

  const handleAssignUnit = async (incidentId, unitId) => {
    await dispatchesApi.create(incidentId, unitId);
    await loadAll();
    await loadDetail(incidentId);
  };

  const handleUpdateDispatch = async (dispatchId, status) => {
    await dispatchesApi.updateStatus(dispatchId, status);
    await loadAll();
    if (selectedId) await loadDetail(selectedId);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="kpi-strip">
        <StatCard
          label="Active Incidents"
          value={summary?.active_incidents ?? '—'}
          subtitle={`${summary?.awaiting_triage ?? 0} awaiting triage`}
          accentColor="#3b82f6"
          icon={Activity}
        />
        <StatCard
          label="Critical Alerts"
          value={summary?.critical_active ?? '—'}
          subtitle="Immediate response priority"
          accentColor="#ef4444"
          icon={AlertTriangle}
        />
        <StatCard
          label="Units Ready"
          value={
            summary
              ? `${summary.available_units}/${summary.total_units}`
              : '—'
          }
          subtitle={`${summary?.deployed_units ?? 0} currently deployed`}
          accentColor="#10b981"
          icon={Truck}
        />
        <StatCard
          label="Avg Response"
          value={summary ? `${summary.avg_response_minutes}m` : '—'}
          subtitle={offlineFallback ? 'Fictional sample mode' : 'Dispatch to arrival'}
          accentColor="#06b6d4"
          icon={Clock}
        />
      </div>

      <div className={`command-grid ${selectedId ? '' : 'no-detail'}`}>
        <IncidentQueue
          incidents={incidents}
          selectedId={selectedId}
          onSelect={setSelectedId}
          filters={filters}
          onFilterChange={setFilters}
        />

        <TacticalMap
          incidents={incidents}
          units={units}
          shelters={shelters}
          resourceLocations={resourceLocations}
          dispatches={dispatches}
          selectedIncident={selectedIncident}
          onSelectIncident={setSelectedId}
          pickingLocation={pickingLocation}
          onPickLocation={onPickLocation}
        />

        {selectedId && (
          <IncidentDetailPanel
            detail={detail}
            loading={detailLoading}
            onClose={() => setSelectedId(null)}
            onUpdateStatus={handleUpdateIncident}
            onOpenDispatch={() => setDispatchOpen(true)}
            onUpdateDispatch={handleUpdateDispatch}
          />
        )}
      </div>

      <DispatchModal
        incident={selectedIncident}
        open={dispatchOpen}
        onClose={() => setDispatchOpen(false)}
        onAssign={handleAssignUnit}
      />
    </div>
  );
}

import { useEffect, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  INCIDENT_CATEGORIES,
  INCIDENT_STATUS_STYLES,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  SEVERITY_STYLES,
  SHELTER_STATUS_STYLES,
  UNIT_STATUS_STYLES,
  UNIT_TYPE_LABELS,
  VERIFICATION_STATUS_STYLES,
} from '../../utils/constants';
import { TileErrorBanner } from './TileErrorBanner';

const CATEGORY_MARKER_CONFIG = {
  Fire: { color: '#f97316', glyph: '🔥', short: 'FIRE' },
  fire: { color: '#f97316', glyph: '🔥', short: 'FIRE' },
  Flood: { color: '#38bdf8', glyph: '💧', short: 'FLOOD' },
  flood: { color: '#38bdf8', glyph: '💧', short: 'FLOOD' },
  Earthquake: { color: '#eab308', glyph: '⚡', short: 'QUAKE' },
  'Building Collapse': { color: '#ef4444', glyph: '🏚', short: 'COLLAPSE' },
  Accident: { color: '#a855f7', glyph: '🚑', short: 'ACCIDENT' },
  medical: { color: '#ef4444', glyph: '✚', short: 'MED' },
  rescue: { color: '#22d3ee', glyph: '🛟', short: 'RESQ' },
  hazmat: { color: '#eab308', glyph: '☣', short: 'HAZ' },
  infrastructure: { color: '#60a5fa', glyph: '⚙', short: 'GRID' },
};

function createIncidentIcon(incident, isSelected) {
  const cfg = CATEGORY_MARKER_CONFIG[incident.category] || {
    color: '#3b82f6',
    glyph: '!',
    short: 'INC',
  };
  const st = INCIDENT_STATUS_STYLES[incident.status] || INCIDENT_STATUS_STYLES.reported;
  const resolved = incident.status === 'resolved';
  const ringColor = resolved ? '#10b981' : st.color;
  const size = isSelected ? 36 : 30;
  const pulseClass =
    (incident.severity === 'critical' || incident.priority === 'Critical') && !resolved
      ? 'marker-pulse-critical'
      : '';
  const selectedGlow = isSelected ? 'box-shadow:0 0 0 4px rgba(34,211,238,0.55);' : 'box-shadow:0 6px 14px rgba(0,0,0,0.5);';

  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="${pulseClass}" style="
      width:${size}px;height:${size}px;border-radius:10px;
      background:#0b1324;border:2.5px solid ${cfg.color};
      display:flex;align-items:center;justify-content:center;
      position:relative;font-size:${isSelected ? 16 : 14}px;${selectedGlow}
    ">
      <span>${cfg.glyph}</span>
      <span style="
        position:absolute;bottom:-4px;right:-4px;width:10px;height:10px;
        border-radius:50%;background:${ringColor};border:2px solid #050a14;
      " title="Status: ${st.label}"></span>
    </div>`,
  });
}

function createResourceIcon(resource) {
  const active = resource.status !== 'Standby';
  const border = active ? '#10b981' : '#38bdf8';
  return L.divIcon({
    className: '',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html: `<div style="
      width:26px;height:26px;border-radius:6px;
      background:#062028;border:2px solid ${border};
      color:${border};display:grid;place-items:center;
      font-family:JetBrains Mono,monospace;font-size:11px;font-weight:800;
      box-shadow:0 4px 10px rgba(0,0,0,0.45);
    ">R</div>`,
  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function createUnitIcon(unit) {
  const st = UNIT_STATUS_STYLES[unit.status] || UNIT_STATUS_STYLES.available;
  return L.divIcon({
    className: '',
    iconSize: [68, 22],
    iconAnchor: [34, 11],
    html: `<div style="
      padding:2px 6px;border-radius:5px;background:#0b1324;
      border:1.5px solid ${st.color};color:${st.color};
      font-family:JetBrains Mono,monospace;font-size:10px;font-weight:700;
      white-space:nowrap;text-align:center;box-shadow:0 4px 10px rgba(0,0,0,0.45);
    ">${escapeHtml(unit.callsign)}</div>`,
  });
}

function createShelterIcon(shelter) {
  const st = SHELTER_STATUS_STYLES[shelter.status] || SHELTER_STATUS_STYLES.open;
  return L.divIcon({
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="
      width:22px;height:22px;border-radius:5px;
      background:#0f172a;border:2px solid ${st.color};
      color:${st.color};display:grid;place-items:center;
      font-size:11px;font-weight:800;box-shadow:0 3px 8px rgba(0,0,0,0.45);
    ">H</div>`,
  });
}

function MapController({ selectedIncident, pickingLocation, onPickLocation }) {
  const map = useMap();

  useEffect(() => {
    if (selectedIncident) {
      map.flyTo([selectedIncident.latitude, selectedIncident.longitude], 14, {
        duration: 0.6,
      });
    }
  }, [selectedIncident?.id, map]);

  useMapEvents({
    click(e) {
      if (pickingLocation && onPickLocation) {
        onPickLocation(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      }
    },
  });

  return null;
}

function MapZoomHud() {
  const map = useMap();
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 42,
        right: 12,
        zIndex: 1000,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <button
        type="button"
        className="btn btn-sm"
        style={{ background: 'rgba(11, 19, 36, 0.92)', padding: '6px 8px' }}
        onClick={() => map.zoomIn()}
        aria-label="Zoom in map"
        title="Zoom in"
      >
        <Plus size={15} />
      </button>
      <button
        type="button"
        className="btn btn-sm"
        style={{ background: 'rgba(11, 19, 36, 0.92)', padding: '6px 8px' }}
        onClick={() => map.zoomOut()}
        aria-label="Zoom out map"
        title="Zoom out"
      >
        <Minus size={15} />
      </button>
      <button
        type="button"
        className="btn btn-sm"
        style={{ background: 'rgba(11, 19, 36, 0.92)', padding: '6px 8px' }}
        onClick={() => map.setView(DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM)}
        aria-label="Reset map zoom and center"
        title="Reset view"
      >
        <LocateFixed size={15} />
      </button>
    </div>
  );
}

export function TacticalMap({
  incidents,
  units,
  shelters,
  resourceLocations = [],
  dispatches,
  selectedIncident,
  onSelectIncident,
  pickingLocation,
  onPickLocation,
}) {
  const [tileError, setTileError] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [layers, setLayers] = useState({
    incidents: true,
    resources: true,
    units: true,
    shelters: true,
    vectors: true,
  });

  const toggleLayer = (key) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const visibleIncidents = incidents.filter((inc) => {
    if (
      categoryFilter !== 'all' &&
      (inc.category || '').toLowerCase() !== categoryFilter.toLowerCase()
    ) {
      return false;
    }
    if (statusFilter !== 'all' && inc.status !== statusFilter) {
      return false;
    }
    return true;
  });

  return (
    <div className="map-pane">
      {pickingLocation && (
        <div className="map-pick-banner">
          Click anywhere on the map to set incident coordinates
        </div>
      )}

      {/* Top-Left Map Quick Filters */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 54,
          zIndex: 1000,
          background: 'rgba(11, 19, 36, 0.92)',
          backdropFilter: 'blur(8px)',
          border: '1px solid var(--border-strong)',
          borderRadius: 10,
          padding: '8px 10px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          alignItems: 'center',
        }}
      >
        <select
          className="select"
          aria-label="Map category filter"
          style={{ width: 145, padding: '4px 8px', fontSize: 12 }}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">All Categories</option>
          {INCIDENT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          className="select"
          aria-label="Map status filter"
          style={{ width: 125, padding: '4px 8px', fontSize: 12 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="reported">Reported</option>
          <option value="triaged">Triaged</option>
          <option value="dispatched">Dispatched</option>
          <option value="on_scene">On Scene</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {/* Top-Right Layers & Category Legend */}
      <div className="map-overlay-controls">
        <div
          style={{
            fontWeight: 700,
            fontSize: 11,
            color: 'var(--accent-cyan)',
            letterSpacing: '0.06em',
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Layers size={13} />
          MAP LAYERS
        </div>
        {[
          ['incidents', `Incidents (${visibleIncidents.length})`],
          ['resources', `Resources (${resourceLocations.length})`],
          ['units', `Units (${units.length})`],
          ['shelters', `Shelters (${shelters.length})`],
          ['vectors', `Ref Vectors (${dispatches.length})`],
        ].map(([key, label]) => (
          <label
            key={key}
            style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={layers[key]}
              onChange={() => toggleLayer(key)}
            />
            <span>{label}</span>
          </label>
        ))}

        <div
          style={{
            marginTop: 4,
            paddingTop: 6,
            borderTop: '1px solid var(--border-subtle)',
            fontSize: 10.5,
            color: 'var(--text-secondary)',
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
          }}
        >
          <div>🔥 Fire • 💧 Flood • ⚡ Quake</div>
          <div>🏚 Collapse • 🚑 Accident</div>
          <div style={{ color: '#10b981' }}>[R] Resource Depot • [H] Shelter</div>
        </div>
      </div>

      {/* Situational Reference Notice */}
      <div
        style={{
          position: 'absolute',
          bottom: 10,
          left: 12,
          zIndex: 1000,
          background: 'rgba(11, 19, 36, 0.9)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 6,
          padding: '4px 9px',
          fontSize: 11,
          color: 'var(--text-secondary)',
          maxWidth: 420,
        }}
      >
        Situational reference only — map paths are not field-verified for safety.
      </div>

      <TileErrorBanner visible={tileError} onDismiss={() => setTileError(false)} />

      <MapContainer
        center={DEFAULT_MAP_CENTER}
        zoom={DEFAULT_MAP_ZOOM}
        style={{ width: '100%', height: '100%', cursor: pickingLocation ? 'crosshair' : 'grab' }}
      >
        <TileLayer
          attribution={OSM_ATTRIBUTION}
          url={OSM_TILE_URL}
          eventHandlers={{
            tileerror: () => setTileError(true),
            tileload: () => setTileError(false),
          }}
        />

        <MapController
          selectedIncident={selectedIncident}
          pickingLocation={pickingLocation}
          onPickLocation={onPickLocation}
        />
        <MapZoomHud />

        {layers.vectors &&
          dispatches.map((d) => (
            <Polyline
              key={`vec-${d.id}`}
              positions={[
                [d.unit_latitude, d.unit_longitude],
                [d.incident_latitude, d.incident_longitude],
              ]}
              pathOptions={{
                color: d.status === 'arrived' ? '#06b6d4' : '#6366f1',
                weight: 2.5,
                dashArray: d.status === 'arrived' ? undefined : '7 6',
                opacity: 0.85,
              }}
            >
              <Popup>
                <strong>{d.callsign}</strong> → {d.incident_title}
                <br />
                Status: {d.status} • {d.distance_km} km straight-line reference
              </Popup>
            </Polyline>
          ))}

        {layers.resources &&
          resourceLocations.map((res) => (
            <Marker
              key={`res-${res.id}`}
              position={[res.latitude, res.longitude]}
              icon={createResourceIcon(res)}
            >
              <Popup>
                <strong>{res.name}</strong>
                <br />
                Type: {res.resource_type} • Status: {res.status}
                <br />
                <span>{res.inventory}</span>
                {res.address && (
                  <>
                    <br />
                    <span style={{ fontSize: 11.5, color: '#94a3b8' }}>{res.address}</span>
                  </>
                )}
              </Popup>
            </Marker>
          ))}

        {layers.shelters &&
          shelters.map((s) => (
            <Marker
              key={`shelter-${s.id}`}
              position={[s.latitude, s.longitude]}
              icon={createShelterIcon(s)}
            >
              <Popup>
                <strong>{s.name}</strong>
                <br />
                Status: {s.status.toUpperCase()} • {s.capacity_used}/{s.capacity_total} occupied
                <br />
                <span style={{ fontSize: 12, color: '#94a3b8' }}>{s.resources_summary}</span>
              </Popup>
            </Marker>
          ))}

        {layers.units &&
          units.map((u) => (
            <Marker
              key={`unit-${u.id}`}
              position={[u.latitude, u.longitude]}
              icon={createUnitIcon(u)}
            >
              <Popup>
                <strong>{u.callsign}</strong> ({UNIT_TYPE_LABELS[u.unit_type] || u.unit_type})
                <br />
                Status: {u.status} • Capacity: {u.capacity}
                {u.active_incident_title && (
                  <>
                    <br />
                    Assigned: {u.active_incident_title}
                  </>
                )}
              </Popup>
            </Marker>
          ))}

        {layers.incidents &&
          visibleIncidents.map((inc) => {
            const sev = SEVERITY_STYLES[inc.priority || inc.severity] || SEVERITY_STYLES.medium;
            const st = INCIDENT_STATUS_STYLES[inc.status] || INCIDENT_STATUS_STYLES.reported;
            const ver =
              VERIFICATION_STATUS_STYLES[inc.verification_status] ||
              VERIFICATION_STATUS_STYLES.New;
            return (
              <Marker
                key={`inc-${inc.id}`}
                position={[inc.latitude, inc.longitude]}
                icon={createIncidentIcon(inc, selectedIncident?.id === inc.id)}
                eventHandlers={{
                  click: () => onSelectIncident(inc.id),
                }}
              >
                <Popup>
                  <div style={{ minWidth: 210 }}>
                    <strong>#{inc.id} {inc.title}</strong>
                    <div style={{ marginTop: 4, fontSize: 12 }}>
                      Category: <strong>{inc.category}</strong>
                      <br />
                      Status: <strong>{st.label}</strong> • Verification: <strong>{ver.label}</strong>
                      <br />
                      Priority: <span style={{ color: sev.color, fontWeight: 700 }}>{sev.label}</span>
                    </div>
                    {inc.description && (
                      <div style={{ marginTop: 6, fontSize: 12, color: '#cbd5e1' }}>
                        {inc.description}
                      </div>
                    )}
                    {inc.reported_needs && (
                      <div style={{ marginTop: 4, fontSize: 11.5, color: '#38bdf8' }}>
                        Needs: {inc.reported_needs}
                      </div>
                    )}
                    <div style={{ marginTop: 4, fontSize: 11.5, color: '#94a3b8' }}>
                      {inc.location || inc.address || `${inc.latitude}, ${inc.longitude}`}
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
      </MapContainer>
    </div>
  );
}

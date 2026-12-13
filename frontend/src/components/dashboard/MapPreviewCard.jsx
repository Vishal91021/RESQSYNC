import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { Maximize2, MapPin } from 'lucide-react';
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  SEVERITY_STYLES,
} from '../../utils/constants';
import { TileErrorBanner } from '../map/TileErrorBanner';

function createIncidentPin(incident, selected) {
  const sev = SEVERITY_STYLES[incident.severity] || SEVERITY_STYLES.medium;
  const color = incident.status === 'resolved' ? '#10b981' : sev.color;
  const size = selected ? 20 : 14;
  const ring = selected ? 'box-shadow:0 0 0 4px rgba(34,211,238,0.45);' : '';
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2px solid #050a14;${ring}"></div>`,
  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function createTeamPin(team) {
  const color = team.status === 'available' ? '#22d3ee' : '#6366f1';
  return L.divIcon({
    className: '',
    iconSize: [68, 20],
    iconAnchor: [34, 10],
    html: `<div style="padding:1px 6px;border-radius:4px;background:#0b1324;border:1px solid ${color};color:${color};font-family:JetBrains Mono,monospace;font-size:9.5px;font-weight:700;text-align:center;white-space:nowrap;">${escapeHtml(team.callsign)}</div>`,
  });
}

function FocusController({ focusedIncident }) {
  const map = useMap();
  useEffect(() => {
    if (focusedIncident) {
      map.flyTo([focusedIncident.latitude, focusedIncident.longitude], 13, { duration: 0.55 });
    }
  }, [focusedIncident?.id, map]);
  return null;
}

export function MapPreviewCard({ incidents, teams, selectedIncidentId, onSelectIncident }) {
  const [tileError, setTileError] = useState(false);
  const focusedIncident = incidents.find((i) => i.id === selectedIncidentId) || null;

  return (
    <section className="dashboard-card" aria-label="Map Preview">
      <div className="dashboard-card-header">
        <h2 className="dashboard-card-title">
          <MapPin size={16} color="var(--accent-cyan)" />
          Map Preview
        </h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
            {incidents.length} PINS • {teams.filter((t) => t.status === 'available').length} READY
          </span>
          <Link to="/map" className="btn btn-sm" style={{ borderColor: 'rgba(34,211,238,0.35)', color: '#67e8f9' }}>
            <Maximize2 size={13} />
            Full Map
          </Link>
        </div>
      </div>

      <div className="map-preview-frame">
        <TileErrorBanner visible={tileError} onDismiss={() => setTileError(false)} />

        <MapContainer
          center={DEFAULT_MAP_CENTER}
          zoom={DEFAULT_MAP_ZOOM}
          style={{ width: '100%', height: '100%' }}
          scrollWheelZoom={false}
        >
          <TileLayer
            attribution={OSM_ATTRIBUTION}
            url={OSM_TILE_URL}
            eventHandlers={{
              tileerror: () => setTileError(true),
              tileload: () => setTileError(false),
            }}
          />
          <FocusController focusedIncident={focusedIncident} />

          {teams.map((team) => (
            <Marker
              key={team.id}
              position={[team.latitude, team.longitude]}
              icon={createTeamPin(team)}
            >
              <Popup>
                <strong>{team.callsign}</strong> ({team.specialty})
                <br />
                Status: {team.status}
              </Popup>
            </Marker>
          ))}

          {incidents.map((inc) => (
            <Marker
              key={inc.id}
              position={[inc.latitude, inc.longitude]}
              icon={createIncidentPin(inc, inc.id === selectedIncidentId)}
              eventHandlers={{
                click: () => onSelectIncident(inc.id),
              }}
            >
              <Popup>
                <strong>{inc.id}</strong> — {inc.title}
                <br />
                {inc.location}
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
        <span>Click any report row or pin to focus sector coordinates.</span>
        <span style={{ color: 'var(--accent-cyan)' }}>Cyan tags = Available Teams</span>
      </div>
    </section>
  );
}

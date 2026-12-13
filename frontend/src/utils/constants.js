export const DEFAULT_MAP_CENTER = [22.9734, 78.6569];
export const DEFAULT_MAP_ZOOM = 5;

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const INCIDENT_CATEGORIES = [
  'Fire',
  'Flood',
  'Earthquake',
  'Building Collapse',
  'Accident',
];

export const INCIDENT_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];

export const VERIFICATION_STATUSES = [
  'New',
  'Under Review',
  'Verified',
  'Duplicate',
];

export const SEVERITY_STYLES = {
  critical: { label: 'Critical', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.16)' },
  Critical: { label: 'Critical', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.16)' },
  high: { label: 'High', color: '#f97316', bg: 'rgba(249, 115, 22, 0.16)' },
  High: { label: 'High', color: '#f97316', bg: 'rgba(249, 115, 22, 0.16)' },
  medium: { label: 'Medium', color: '#eab308', bg: 'rgba(234, 179, 8, 0.16)' },
  Medium: { label: 'Medium', color: '#eab308', bg: 'rgba(234, 179, 8, 0.16)' },
  low: { label: 'Low', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' },
  Low: { label: 'Low', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' },
};

export const VERIFICATION_STATUS_STYLES = {
  New: { label: 'New', color: '#f97316', bg: 'rgba(249, 115, 22, 0.16)' },
  'Under Review': { label: 'Under Review', color: '#eab308', bg: 'rgba(234, 179, 8, 0.16)' },
  Verified: { label: 'Verified', color: '#22d3ee', bg: 'rgba(34, 211, 238, 0.16)' },
  Duplicate: { label: 'Duplicate', color: '#94a3b8', bg: 'rgba(100, 116, 139, 0.2)' },
};

export const INCIDENT_STATUS_STYLES = {
  reported: { label: 'Reported', color: '#f97316', bg: 'rgba(249, 115, 22, 0.16)' },
  triaged: { label: 'Triaged', color: '#eab308', bg: 'rgba(234, 179, 8, 0.16)' },
  dispatched: { label: 'Dispatched', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.18)' },
  on_scene: { label: 'On Scene', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.18)' },
  resolved: { label: 'Resolved', color: '#10b981', bg: 'rgba(16, 185, 129, 0.16)' },
};

export const UNIT_STATUS_STYLES = {
  available: { label: 'Available', color: '#10b981', bg: 'rgba(16, 185, 129, 0.16)' },
  dispatched: { label: 'Dispatched', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.18)' },
  on_scene: { label: 'On Scene', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.18)' },
  offline: { label: 'Offline', color: '#94a3b8', bg: 'rgba(100, 116, 139, 0.2)' },
};

export const SHELTER_STATUS_STYLES = {
  open: { label: 'Open', color: '#10b981', bg: 'rgba(16, 185, 129, 0.16)' },
  full: { label: 'Full', color: '#f97316', bg: 'rgba(249, 115, 22, 0.16)' },
  closed: { label: 'Closed', color: '#94a3b8', bg: 'rgba(100, 116, 139, 0.2)' },
};

export const RESOURCE_TYPES = [
  'Medical Supplies',
  'Food & Water',
  'Rescue Equipment',
  'Power & Generators',
  'Shelter Kits',
  'Transport Vehicles',
  'Communications',
];

export const RESOURCE_AVAILABILITY = ['Available', 'Assigned', 'Unavailable'];

export const RESOURCE_AVAILABILITY_STYLES = {
  Available: { label: 'Available', color: '#10b981', bg: 'rgba(16, 185, 129, 0.16)' },
  Assigned: { label: 'Assigned', color: '#22d3ee', bg: 'rgba(34, 211, 238, 0.16)' },
  Unavailable: { label: 'Unavailable', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.16)' },
};

export const TEAM_CAPABILITIES = [
  'Swift-Water Rescue',
  'Fire Suppression',
  'Urban Search & Rescue',
  'Trauma & Medical',
  'Hazmat Containment',
  'Structural Shoring',
  'Aerial Recon & Comms',
];

export const TEAM_STATUSES = ['Available', 'Assigned', 'Unavailable'];

export const TEAM_STATUS_STYLES = {
  Available: { label: 'Available', color: '#10b981', bg: 'rgba(16, 185, 129, 0.16)' },
  Assigned: { label: 'Assigned', color: '#22d3ee', bg: 'rgba(34, 211, 238, 0.16)' },
  Unavailable: { label: 'Unavailable', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.16)' },
};

export const CATEGORIES = INCIDENT_CATEGORIES.map((c) => ({ value: c, label: c }));

export const UNIT_TYPE_LABELS = {
  ambulance: 'Ambulance',
  fire_engine: 'Fire Engine',
  rescue_squad: 'Rescue Squad',
  police: 'Police',
  drone: 'Recon Drone',
};

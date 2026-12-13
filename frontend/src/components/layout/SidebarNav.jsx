import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  FileWarning,
  Home,
  LayoutDashboard,
  Map,
  Package,
  SlidersHorizontal,
  Truck,
  Users,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/incidents', label: 'Incidents', icon: FileWarning },
  { to: '/map', label: 'Command Map', icon: Map },
  { to: '/resources', label: 'Resources', icon: Package },
  { to: '/matching', label: 'Resource Match', icon: SlidersHorizontal },
  { to: '/teams', label: 'Rescue Teams', icon: Users },
  { to: '/units', label: 'Responder Units', icon: Truck },
  { to: '/shelters', label: 'Safe Shelters', icon: Building2 },
  { to: '/analytics', label: 'Analytics & Logs', icon: BarChart3 },
  { to: '/', label: 'Landing Page', icon: Home },
];

export function SidebarNav() {
  return (
    <aside className="sidebar" aria-label="Primary Navigation">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
        >
          <Icon size={17} />
          <span className="nav-label">{label}</span>
        </NavLink>
      ))}
    </aside>
  );
}

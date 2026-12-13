import { Link } from 'react-router-dom';
import { LogIn, LogOut, PlusCircle, Radio, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLiveSync } from '../../context/LiveSyncContext';

export function TopBar({ onOpenReport }) {
  const { user, logout } = useAuth();
  const { connected } = useLiveSync();

  return (
    <header className="topbar">
      <Link to="/" className="topbar-brand">
        <div className="brand-mark">
          <ShieldAlert size={18} />
        </div>
        <div>
          <span>RESQSYNC</span>
          <span
            className="topbar-subtitle"
            style={{
              marginLeft: 8,
              fontSize: 11,
              fontWeight: 500,
              color: 'var(--text-secondary)',
              letterSpacing: '0.06em',
            }}
          >
            EMERGENCY COORDINATION
          </span>
        </div>
      </Link>

      <div className="topbar-actions">
        <div className="live-pill" title="Server-Sent Events real-time feed">
          <span className={`live-dot ${connected ? '' : 'disconnected'}`} />
          <Radio size={13} />
          <span>{connected ? 'LIVE SYNC' : 'RECONNECTING'}</span>
        </div>

        <button type="button" className="btn btn-danger btn-sm" onClick={onOpenReport}>
          <PlusCircle size={15} />
          Report Incident
        </button>

        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ textAlign: 'right', lineHeight: 1.2 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{user.name}</div>
              <div
                style={{
                  fontSize: 10.5,
                  color: 'var(--accent-cyan)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                {user.role}
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={logout} title="Sign out">
              <LogOut size={14} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Link to="/login" className="btn btn-sm">
              <LogIn size={14} />
              Login
            </Link>
            <Link to="/register" className="btn btn-primary btn-sm">
              Register
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}

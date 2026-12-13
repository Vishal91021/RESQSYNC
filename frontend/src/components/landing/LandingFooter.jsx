import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';

export function LandingFooter() {
  return (
    <footer className="landing-footer">
      <div className="landing-container">
        <div className="footer-grid">
          <div>
            <Link to="/" className="landing-logo" style={{ marginBottom: 12 }}>
              <span className="landing-logo-badge">
                <ShieldAlert size={18} />
              </span>
              <span>RESQSYNC</span>
            </Link>
            <p style={{ margin: '10px 0 0', fontSize: 13.5, lineHeight: 1.6, color: '#94a3b8', maxWidth: 320 }}>
              Unified emergency coordination platform built for rapid incident intake,
              geospatial unit dispatch, and safe shelter orchestration.
            </p>
          </div>

          <div>
            <h3 className="footer-heading">Platform</h3>
            <ul className="footer-list">
              <li><a href="#overview">Project Introduction</a></li>
              <li><a href="#features">Key Features</a></li>
              <li><a href="#how-it-works">How It Works</a></li>
              <li><a href="#categories">Emergency Categories</a></li>
            </ul>
          </div>

          <div>
            <h3 className="footer-heading">Operations</h3>
            <ul className="footer-list">
              <li><Link to="/dashboard">Command Map</Link></li>
              <li><Link to="/units">Responder Units</Link></li>
              <li><Link to="/shelters">Safe Shelters</Link></li>
              <li><Link to="/analytics">Analytics & Logs</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="footer-heading">Simulated Ops Desk</h3>
            <ul className="footer-list">
              <li>Sector-7 Metro Training Grid</li>
              <li>ops-sim@resqsync.example</li>
              <li>Radio Channel: TX-409 (Fictional)</li>
              <li><Link to="/login">Operator Sign In</Link></li>
            </ul>
          </div>
        </div>

        <div
          style={{
            borderTop: '1px solid rgba(148, 163, 184, 0.12)',
            paddingTop: 18,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 10,
            fontSize: 12.5,
            color: '#64748b',
          }}
        >
          <span>© 2026 RESQSYNC. Fictional demonstration environment for emergency coordination workflows.</span>
          <span style={{ fontFamily: 'var(--font-mono)', color: '#38bdf8' }}>
            BUILD v1.0 • TACTICAL UI
          </span>
        </div>
      </div>
    </footer>
  );
}

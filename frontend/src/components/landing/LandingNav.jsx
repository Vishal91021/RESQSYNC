import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, LogIn, Menu, ShieldAlert, X } from 'lucide-react';

const SECTION_LINKS = [
  { href: '#overview', label: 'Overview' },
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#categories', label: 'Categories' },
];

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="landing-nav">
      <div className="landing-container landing-nav-inner">
        <Link to="/" className="landing-logo">
          <span className="landing-logo-badge">
            <ShieldAlert size={19} />
          </span>
          <span>
            RESQSYNC
            <span style={{ display: 'block', fontSize: 10, fontWeight: 500, color: '#22d3ee', letterSpacing: '0.12em' }}>
              RESPONSE NETWORK
            </span>
          </span>
        </Link>

        <nav className="landing-links" aria-label="Landing Navigation">
          {SECTION_LINKS.map((item) => (
            <a key={item.href} href={item.href} className="landing-link">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="landing-nav-actions">
          <Link to="/login" className="btn-glass">
            <LogIn size={15} />
            Login
          </Link>
          <Link to="/dashboard" className="btn-electric">
            Get Started
            <ArrowRight size={15} />
          </Link>
        </div>

        <button
          type="button"
          className="landing-menu-toggle"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      <div className={`landing-mobile-drawer ${menuOpen ? 'open' : ''}`}>
        {SECTION_LINKS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="landing-link"
            onClick={() => setMenuOpen(false)}
          >
            {item.label}
          </a>
        ))}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 6 }}>
          <Link to="/login" className="btn-glass" onClick={() => setMenuOpen(false)}>
            <LogIn size={15} />
            Login
          </Link>
          <Link to="/dashboard" className="btn-electric" onClick={() => setMenuOpen(false)}>
            Get Started
          </Link>
        </div>
      </div>
    </header>
  );
}

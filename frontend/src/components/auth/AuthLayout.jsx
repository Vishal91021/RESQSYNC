import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AUTH_ROLES } from '../../utils/authValidation';

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="landing-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <header className="landing-nav">
        <div className="landing-container landing-nav-inner" style={{ height: 64 }}>
          <Link to="/" className="landing-logo">
            <span className="landing-logo-badge">
              <ShieldAlert size={18} />
            </span>
            <span>RESQSYNC</span>
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link to="/" className="btn-glass" style={{ padding: '7px 13px', fontSize: 13 }}>
              <ArrowLeft size={14} />
              Back to Home
            </Link>
            <Link to="/dashboard" className="btn-electric" style={{ padding: '7px 14px', fontSize: 13 }}>
              Command Map
            </Link>
          </div>
        </div>
      </header>

      <main
        className="landing-container"
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
          gap: 32,
          alignItems: 'center',
          paddingTop: 36,
          paddingBottom: 48,
        }}
      >
        <section>
          <div className="hero-eyebrow" style={{ marginBottom: 14 }}>
            <ShieldCheck size={14} />
            ROLE-BASED ACCESS PORTAL
          </div>
          <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(1.75rem, 3vw, 2.35rem)', lineHeight: 1.15 }}>
            {title}
          </h1>
          <p style={{ margin: '0 0 24px', fontSize: 15, lineHeight: 1.65, color: '#94a3b8', maxWidth: 460 }}>
            {subtitle}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 460 }}>
            {AUTH_ROLES.map((role) => (
              <div
                key={role.value}
                className="glass-card"
                style={{ padding: '12px 15px', borderRadius: 12 }}
              >
                <div style={{ fontSize: 13.5, fontWeight: 600, color: '#38bdf8' }}>
                  {role.label}
                </div>
                <div style={{ fontSize: 12.5, color: '#94a3b8', marginTop: 3 }}>
                  {role.description}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="glass-card" style={{ padding: 26, maxWidth: 470, margin: '0 auto' }}>
            {children}
          </div>
        </section>
      </main>
    </div>
  );
}

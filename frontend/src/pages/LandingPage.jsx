import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  Droplets,
  Flame,
  HeartPulse,
  Layers,
  Lock,
  LogIn,
  MapPin,
  Radio,
  Shield,
  Truck,
  Wrench,
} from 'lucide-react';
import { LandingFooter } from '../components/landing/LandingFooter';
import { LandingNav } from '../components/landing/LandingNav';

const KEY_FEATURES = [
  {
    icon: MapPin,
    title: 'Live Tactical Mapping',
    description:
      'Interactive Leaflet map with pulsing severity beacons, unit callsigns, safe shelters, and live dispatch vector lines.',
  },
  {
    icon: Compass,
    title: 'Proximity Dispatch Engine',
    description:
      'Ranks available field units by Haversine distance and emergency type affinity so dispatchers assign the fastest crew.',
  },
  {
    icon: Radio,
    title: 'Real-Time Event Stream',
    description:
      'Server-Sent Events (SSE) push new incidents, unit arrivals, and shelter updates across every operator console.',
  },
  {
    icon: Building2,
    title: 'Shelter Capacity Tracking',
    description:
      'Monitor bed occupancy, medical supplies, and open/full/closed status across regional safe zones in real time.',
  },
  {
    icon: Lock,
    title: 'Role-Based Access Control',
    description:
      'Dedicated permissions for Administrators, Dispatchers, Field Responders, and Citizen Reporters.',
  },
  {
    icon: Layers,
    title: 'Immutable Audit Timeline',
    description:
      'Every triage note, unit assignment, arrival timestamp, and incident resolution is logged chronologically.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Incident Intake',
    description:
      'Citizens or automated sensors submit emergencies with pinned map coordinates, severity, and category.',
  },
  {
    step: '02',
    title: 'Instant Triage',
    description:
      'Incoming reports appear in the prioritized triage queue sorted by criticality and elapsed response time.',
  },
  {
    step: '03',
    title: 'Smart Dispatch',
    description:
      'Dispatchers review ranked nearest units with ETA estimates and lock in assignments atomically.',
  },
  {
    step: '04',
    title: 'Resolution & Relief',
    description:
      'Units mark arrival, coordinate shelter intake, and clear back to the active pool once contained.',
  },
];

const EMERGENCY_CATEGORIES = [
  {
    id: 'medical',
    label: 'Medical Trauma',
    icon: HeartPulse,
    accent: '#ef4444',
    priority: 'Priority 1',
    primaryUnit: 'Ambulance & Paramedic Crew',
    sampleScenario: 'Simulated multi-vehicle collision requiring rapid trauma stabilization and hospital routing.',
  },
  {
    id: 'fire',
    label: 'Fire & Thermal',
    icon: Flame,
    accent: '#f97316',
    priority: 'Priority 1',
    primaryUnit: 'Fire Engine & Recon Drone',
    sampleScenario: 'Fictional industrial warehouse ignition requiring cooling perimeters and smoke containment.',
  },
  {
    id: 'flood',
    label: 'Flood & Swift-Water',
    icon: Droplets,
    accent: '#38bdf8',
    priority: 'Priority 2',
    primaryUnit: 'Rescue Squad & Boat Team',
    sampleScenario: 'Simulated underpass stormwater surge with stranded commuters routed to nearby relief shelters.',
  },
  {
    id: 'rescue',
    label: 'Urban Search & Rescue',
    icon: Shield,
    accent: '#22d3ee',
    priority: 'Priority 2',
    primaryUnit: 'Rescue Squad & Fire Support',
    sampleScenario: 'Fictional structural entrapment drill requiring heavy extraction tools and medical standby.',
  },
  {
    id: 'hazmat',
    label: 'Hazmat Containment',
    icon: AlertTriangle,
    accent: '#eab308',
    priority: 'Priority 1',
    primaryUnit: 'Hazmat Fire Engine & Drone',
    sampleScenario: 'Simulated chemical storage sensor alert triggering upwind evacuation and shelter activation.',
  },
  {
    id: 'infrastructure',
    label: 'Infrastructure & Grid',
    icon: Wrench,
    accent: '#60a5fa',
    priority: 'Priority 3',
    primaryUnit: 'Utility Crew & Traffic Police',
    sampleScenario: 'Fictional downed power feeder or blocked arterial corridor requiring perimeter isolation.',
  },
];

const FICTIONAL_TELEMETRY = [
  { id: 'SIM-402', title: 'Harbor Tunnel Water Surge', unit: 'RESQ-302', eta: '3 min', sev: 'HIGH', color: '#f97316' },
  { id: 'SIM-405', title: 'North Yard Transformer Arc', unit: 'FIRE-201', eta: '5 min', sev: 'CRITICAL', color: '#ef4444' },
  { id: 'SIM-408', title: 'Metro Plaza Medical Assist', unit: 'MED-101', eta: 'On Scene', sev: 'MEDIUM', color: '#22d3ee' },
];

export function LandingPage() {
  const [activeCategory, setActiveCategory] = useState(EMERGENCY_CATEGORIES[0]);

  return (
    <div className="landing-page">
      <LandingNav />

      <main>
        {/* Hero Section */}
        <section className="landing-hero">
          <div className="landing-container hero-grid">
            <div className="animate-fade-up">
              <div className="hero-eyebrow">
                <span className="radar-ping" />
                UNIFIED EMERGENCY COORDINATION PLATFORM
              </div>

              <h1 className="hero-title">
                Coordinate Every Second When{' '}
                <span className="hero-gradient-text">Emergencies Strike</span>
              </h1>

              <p className="hero-subtitle">
                RESQSYNC connects incident reporting, automated severity triage, proximity-based
                unit dispatch, and safe shelter tracking inside a single real-time tactical
                command center.
              </p>

              <div className="hero-cta-row">
                <Link to="/dashboard" className="btn-electric">
                  Get Started
                  <ArrowRight size={16} />
                </Link>
                <Link to="/login" className="btn-glass">
                  <LogIn size={16} />
                  Operator Login
                </Link>
              </div>

              <div className="hero-metrics-inline">
                <div>
                  <div style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)', color: '#22d3ee' }}>
                    3.8m
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>Simulated avg dispatch</div>
                </div>
                <div>
                  <div style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)', color: '#60a5fa' }}>
                    6 Sectors
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>Hazard response protocols</div>
                </div>
                <div>
                  <div style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)', color: '#10b981' }}>
                    Live SSE
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>Zero-refresh sync feed</div>
                </div>
              </div>
            </div>

            {/* Glassmorphism Simulated Command Preview */}
            <div className="glass-card hero-preview-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="radar-ping" />
                  <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', color: '#22d3ee' }}>
                    SAMPLE COMMAND FEED
                  </span>
                </div>
                <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: '#94a3b8' }}>
                  GRID-SIM-01
                </span>
              </div>

              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'rgba(6, 12, 24, 0.72)',
                  border: '1px solid rgba(56, 189, 248, 0.16)',
                  marginBottom: 14,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                  <span style={{ fontSize: 12, color: '#94a3b8' }}>Simulated Active Dispatches</span>
                  <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: '#10b981' }}>
                    8 UNITS TRACKED
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {FICTIONAL_TELEMETRY.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: 'rgba(15, 23, 42, 0.85)',
                        borderLeft: `3px solid ${item.color}`,
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>{item.title}</div>
                        <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                          Unit <span style={{ fontFamily: 'var(--font-mono)', color: '#38bdf8' }}>{item.unit}</span> • {item.id}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: item.color }}>{item.sev}</div>
                        <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: '#cbd5e1' }}>
                          {item.eta}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: 'rgba(15, 23, 42, 0.68)',
                    border: '1px solid rgba(56, 189, 248, 0.14)',
                  }}
                >
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>SHELTER CAPACITY</div>
                  <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-mono)', marginTop: 4, color: '#22d3ee' }}>
                    889 Open Beds
                  </div>
                </div>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: 'rgba(15, 23, 42, 0.68)',
                    border: '1px solid rgba(56, 189, 248, 0.14)',
                  }}
                >
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>AUDIT INTEGRITY</div>
                  <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-mono)', marginTop: 4, color: '#10b981' }}>
                    100% Logged
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Project Introduction */}
        <section id="overview" className="landing-section">
          <div className="landing-container">
            <div className="section-kicker">Project Introduction</div>
            <h2 className="section-title">Built for Clarity Under Operational Pressure</h2>
            <p className="section-lead">
              Fragmented spreadsheets and delayed radio handoffs cost critical minutes during
              large-scale incidents. RESQSYNC brings dispatchers, field units, and shelter teams
              onto one synchronized geospatial workspace.
            </p>

            <div className="intro-grid">
              <div className="glass-card" style={{ padding: 26 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 18, color: '#f8fafc' }}>
                  End-to-End Situational Awareness
                </h3>
                <p style={{ margin: '0 0 18px', fontSize: 14.5, lineHeight: 1.7, color: '#94a3b8' }}>
                  From the moment an emergency is pinned on the map to the instant the last unit
                  clears the scene, RESQSYNC maintains a single source of truth. Dispatchers can
                  filter active alerts by severity, compute nearest suitable responders via
                  Haversine distance, and monitor shelter intake capacity without switching tools.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[
                    'Atomic dispatch locking prevents double-assigning active units',
                    'Automatic unit release back to pool when incidents are resolved',
                    'Full-stack React + Vite, Flask, SQLite (WAL), and Leaflet architecture',
                  ].map((point) => (
                    <div key={point} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, color: '#cbd5e1' }}>
                      <CheckCircle2 size={16} color="#22d3ee" style={{ flexShrink: 0 }} />
                      <span>{point}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-card" style={{ padding: 26, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#38bdf8', fontSize: 12, fontWeight: 700, letterSpacing: '0.08em' }}>
                    <Activity size={15} />
                    FICTIONAL READINESS SNAPSHOT
                  </div>
                  <h3 style={{ margin: '10px 0 8px', fontSize: 18 }}>Multi-Role Command Architecture</h3>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#94a3b8' }}>
                    Explore the simulated training environment using built-in demo personas for
                    Commanders, Dispatchers, Field Responders, and Citizens.
                  </p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div style={{ padding: 14, borderRadius: 12, background: 'rgba(6, 12, 24, 0.65)', border: '1px solid rgba(56, 189, 248, 0.14)' }}>
                    <Truck size={18} color="#60a5fa" />
                    <div style={{ fontWeight: 700, fontSize: 14, marginTop: 8 }}>Fleet Telemetry</div>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>Ambulance, Fire, Rescue, Drone</div>
                  </div>
                  <div style={{ padding: 14, borderRadius: 12, background: 'rgba(6, 12, 24, 0.65)', border: '1px solid rgba(56, 189, 248, 0.14)' }}>
                    <Building2 size={18} color="#22d3ee" />
                    <div style={{ fontWeight: 700, fontSize: 14, marginTop: 8 }}>Relief Hubs</div>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>Live bed & supply tracking</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Key Features */}
        <section id="features" className="landing-section">
          <div className="landing-container">
            <div className="section-kicker">Key Capabilities</div>
            <h2 className="section-title">Engineered for High-Stakes Coordination</h2>
            <p className="section-lead">
              Every module is purpose-built to minimize dispatcher friction and maximize field visibility.
            </p>

            <div className="features-grid">
              {KEY_FEATURES.map(({ icon: Icon, title, description }) => (
                <article key={title} className="glass-card" style={{ padding: 22 }}>
                  <div className="icon-orb">
                    <Icon size={20} />
                  </div>
                  <h3 style={{ margin: '0 0 8px', fontSize: 16.5, color: '#f8fafc' }}>{title}</h3>
                  <p style={{ margin: 0, fontSize: 13.8, lineHeight: 1.6, color: '#94a3b8' }}>
                    {description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="landing-section">
          <div className="landing-container">
            <div className="section-kicker">Operational Workflow</div>
            <h2 className="section-title">How RESQSYNC Coordinates a Response</h2>
            <p className="section-lead">
              A structured four-stage lifecycle keeps incident queues clean and units accounted for.
            </p>

            <div className="workflow-grid">
              {WORKFLOW_STEPS.map((item) => (
                <div key={item.step} className="glass-card" style={{ padding: 22, position: 'relative' }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 28,
                      fontWeight: 700,
                      color: 'rgba(34, 211, 238, 0.35)',
                      marginBottom: 10,
                    }}
                  >
                    {item.step}
                  </div>
                  <h3 style={{ margin: '0 0 8px', fontSize: 16, color: '#f8fafc' }}>{item.title}</h3>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: '#94a3b8' }}>
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Emergency Categories */}
        <section id="categories" className="landing-section">
          <div className="landing-container">
            <div className="section-kicker">Emergency Categories</div>
            <h2 className="section-title">Six Specialized Response Protocols</h2>
            <p className="section-lead">
              Select a category below to inspect its simulated dispatch affinity and unit pairing.
            </p>

            <div className="categories-grid">
              {EMERGENCY_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isSelected = activeCategory.id === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`glass-card category-card ${isSelected ? 'selected' : ''}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 10,
                          display: 'grid',
                          placeItems: 'center',
                          background: `${cat.accent}22`,
                          border: `1px solid ${cat.accent}55`,
                          color: cat.accent,
                        }}
                      >
                        <Icon size={20} />
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 600,
                          color: cat.accent,
                          padding: '3px 9px',
                          borderRadius: 999,
                          background: `${cat.accent}18`,
                        }}
                      >
                        {cat.priority}
                      </span>
                    </div>

                    <h3 style={{ margin: '0 0 6px', fontSize: 16, color: '#f8fafc' }}>{cat.label}</h3>
                    <div style={{ fontSize: 12.5, color: '#38bdf8', fontWeight: 500, marginBottom: 8 }}>
                      {cat.primaryUnit}
                    </div>
                    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: '#94a3b8' }}>
                      {cat.sampleScenario}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Bottom Call-to-Action Banner */}
            <div
              className="glass-card"
              style={{
                marginTop: 42,
                padding: '32px 28px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 20,
                background:
                  'linear-gradient(135deg, rgba(15, 29, 58, 0.88), rgba(8, 34, 54, 0.85))',
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#22d3ee', letterSpacing: '0.08em', marginBottom: 6 }}>
                  READY TO LAUNCH COMMAND OPERATIONS
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: 22, color: '#f8fafc' }}>
                  Open the Live RESQSYNC Tactical Console
                </h3>
                <p style={{ margin: 0, fontSize: 14, color: '#94a3b8' }}>
                  Active Protocol Focus: <strong style={{ color: '#e2e8f0' }}>{activeCategory.label}</strong> ({activeCategory.primaryUnit})
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                <Link to="/login" className="btn-glass">
                  <LogIn size={16} />
                  Login
                </Link>
                <Link to="/dashboard" className="btn-electric">
                  Get Started
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}

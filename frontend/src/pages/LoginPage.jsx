import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, LogIn } from 'lucide-react';
import { AuthLayout } from '../components/auth/AuthLayout';
import { PasswordInput } from '../components/auth/PasswordInput';
import { useAuth } from '../context/AuthContext';
import { validateLoginForm } from '../utils/authValidation';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from?.pathname || '/dashboard';

  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
    if (formError) setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMessage('');

    const { valid, errors } = validateLoginForm(form);
    if (!valid) {
      setFieldErrors(errors);
      setFormError('Please correct the highlighted fields before signing in.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login(form);
      setSuccessMessage(
        `Welcome back, ${signedInUser.name} (${signedInUser.role}). Redirecting to Command Center...`
      );
      setTimeout(() => {
        navigate(redirectTarget, { replace: true });
      }, 900);
    } catch (err) {
      if (err?.status === 429) {
        setFormError('Too many failed login attempts. Please try again after 15 minutes.');
      } else {
        setFormError(err.message || 'Unable to sign in with those credentials.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Sign In to RESQSYNC"
      subtitle="Access live incident coordination, resource fleets, and shelter telemetry using your registered role."
    >
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 21, color: '#f8fafc' }}>Operator Login</h2>
        <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
          Enter your registered email and password to continue.
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            padding: '10px 12px',
            borderRadius: 8,
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            color: '#fecaca',
            fontSize: 13,
            marginBottom: 14,
          }}
        >
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{formError}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            padding: '10px 12px',
            borderRadius: 8,
            background: 'rgba(16, 185, 129, 0.14)',
            border: '1px solid rgba(16, 185, 129, 0.4)',
            color: '#a7f3d0',
            fontSize: 13,
            marginBottom: 14,
          }}
        >
          <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label
            htmlFor="login-email"
            style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: '#cbd5e1', marginBottom: 6 }}
          >
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            className="input"
            placeholder="operator@organization.example"
            autoComplete="email"
            value={form.email}
            onChange={(e) => handleFieldChange('email', e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            style={fieldErrors.email ? { borderColor: '#ef4444' } : undefined}
          />
          {fieldErrors.email && (
            <div style={{ marginTop: 5, fontSize: 12, color: '#fca5a5' }}>{fieldErrors.email}</div>
          )}
        </div>

        <PasswordInput
          id="login-password"
          label="Password"
          value={form.password}
          onChange={(e) => handleFieldChange('password', e.target.value)}
          placeholder="Minimum 8 characters"
          autoComplete="current-password"
          error={fieldErrors.password}
        />

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -4 }}>
          <Link to="/forgot-password" style={{ fontSize: 12.5, color: '#22d3ee', fontWeight: 500 }}>
            Forgot Password?
          </Link>
        </div>

        <button
          type="submit"
          className="btn-electric"
          style={{ width: '100%', marginTop: 4 }}
          disabled={submitting}
        >
          <LogIn size={16} />
          {submitting ? 'Signing In...' : 'Login'}
        </button>
      </form>

      <div
        style={{
          marginTop: 18,
          paddingTop: 14,
          borderTop: '1px solid rgba(148, 163, 184, 0.16)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: 13,
          color: '#94a3b8',
        }}
      >
        <span>Need an account?</span>
        <Link to="/register" style={{ color: '#22d3ee', fontWeight: 600 }}>
          Create Account (Register)
        </Link>
      </div>
    </AuthLayout>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, UserPlus } from 'lucide-react';
import { AuthLayout } from '../components/auth/AuthLayout';
import { PasswordInput } from '../components/auth/PasswordInput';
import { useAuth } from '../context/AuthContext';
import { AUTH_ROLES, validateRegisterForm } from '../utils/authValidation';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    role: 'Coordinator',
    password: '',
    confirmPassword: '',
  });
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

    const { valid, errors } = validateRegisterForm(form);
    if (!valid) {
      setFieldErrors(errors);
      setFormError('Please fix the validation errors below to complete registration.');
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await register({
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
      });
      setSuccessMessage(
        `Registration successful! Signed in as ${createdUser.name} (${createdUser.role}). Redirecting...`
      );
      setTimeout(() => {
        navigate('/dashboard');
      }, 950);
    } catch (err) {
      setFormError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create Your RESQSYNC Account"
      subtitle="Register with your operational role to coordinate incidents, manage resources, or monitor live emergency feeds."
    >
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 21, color: '#f8fafc' }}>Register Operator</h2>
        <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
          Select your role and create secure credentials.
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

      <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div>
          <label
            htmlFor="reg-name"
            style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: '#cbd5e1', marginBottom: 6 }}
          >
            Full Name
          </label>
          <input
            id="reg-name"
            type="text"
            className="input"
            placeholder="Alex Morgan"
            autoComplete="name"
            value={form.name}
            onChange={(e) => handleFieldChange('name', e.target.value)}
            aria-invalid={Boolean(fieldErrors.name)}
            style={fieldErrors.name ? { borderColor: '#ef4444' } : undefined}
          />
          {fieldErrors.name && (
            <div style={{ marginTop: 5, fontSize: 12, color: '#fca5a5' }}>{fieldErrors.name}</div>
          )}
        </div>

        <div>
          <label
            htmlFor="reg-email"
            style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: '#cbd5e1', marginBottom: 6 }}
          >
            Email Address
          </label>
          <input
            id="reg-email"
            type="email"
            className="input"
            placeholder="alex.morgan@agency.example"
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

        <div>
          <label
            htmlFor="reg-role"
            style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: '#cbd5e1', marginBottom: 6 }}
          >
            Access Role
          </label>
          <select
            id="reg-role"
            className="select"
            value={form.role}
            onChange={(e) => handleFieldChange('role', e.target.value)}
            aria-invalid={Boolean(fieldErrors.role)}
            style={fieldErrors.role ? { borderColor: '#ef4444' } : undefined}
          >
            {AUTH_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          {fieldErrors.role && (
            <div style={{ marginTop: 5, fontSize: 12, color: '#fca5a5' }}>{fieldErrors.role}</div>
          )}
        </div>

        <PasswordInput
          id="reg-password"
          label="Password"
          value={form.password}
          onChange={(e) => handleFieldChange('password', e.target.value)}
          placeholder="Min 8 chars, include letters & numbers"
          autoComplete="new-password"
          error={fieldErrors.password}
        />

        <PasswordInput
          id="reg-confirm-password"
          label="Confirm Password"
          value={form.confirmPassword}
          onChange={(e) => handleFieldChange('confirmPassword', e.target.value)}
          placeholder="Re-enter password"
          autoComplete="new-password"
          error={fieldErrors.confirmPassword}
        />

        <button
          type="submit"
          className="btn-electric"
          style={{ width: '100%', marginTop: 4 }}
          disabled={submitting}
        >
          <UserPlus size={16} />
          {submitting ? 'Creating Account...' : 'Register'}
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
        <span>Already registered?</span>
        <Link to="/login" style={{ color: '#22d3ee', fontWeight: 600 }}>
          Sign In (Login)
        </Link>
      </div>
    </AuthLayout>
  );
}

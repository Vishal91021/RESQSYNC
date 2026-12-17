import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Mail } from 'lucide-react';
import { authApi } from '../api/authApi';
import { AuthLayout } from '../components/auth/AuthLayout';
import { validateForgotPasswordForm } from '../utils/authValidation';

export function ForgotPasswordPage() {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMessage('');

    const { valid, errors } = validateForgotPasswordForm({ email });
    if (!valid) {
      setFieldErrors(errors);
      setFormError('Please enter a valid registered email address.');
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword({ email: normalizedEmail });
      setSuccessMessage(
        res?.message ||
          'If an account is registered with that email address, a 6-digit verification code has been sent.'
      );
      setTimeout(() => {
        navigate('/verify-reset-otp', { state: { email: normalizedEmail } });
      }, 850);
    } catch (err) {
      setFormError(err.message || 'Unable to process password reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Recover Account Access"
      subtitle="Request a single-use 6-digit OTP to verify your identity and securely reset your RESQSYNC credentials."
    >
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 21, color: '#f8fafc' }}>Forgot Password</h2>
        <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
          Enter your registered email address to receive a 6-digit verification OTP (valid for 5 minutes).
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
            htmlFor="forgot-email"
            style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: '#cbd5e1', marginBottom: 6 }}
          >
            Registered Email Address
          </label>
          <input
            id="forgot-email"
            type="email"
            className="input"
            placeholder="operator@organization.example"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors({});
              if (formError) setFormError('');
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            style={fieldErrors.email ? { borderColor: '#ef4444' } : undefined}
          />
          {fieldErrors.email && (
            <div style={{ marginTop: 5, fontSize: 12, color: '#fca5a5' }}>{fieldErrors.email}</div>
          )}
        </div>

        <button
          type="submit"
          className="btn-electric"
          style={{ width: '100%', marginTop: 4 }}
          disabled={submitting}
        >
          <Mail size={16} />
          {submitting ? 'Sending OTP...' : 'Send OTP'}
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
        <span>Remembered your password?</span>
        <Link to="/login" style={{ color: '#22d3ee', fontWeight: 600 }}>
          Back to Login
        </Link>
      </div>
    </AuthLayout>
  );
}

import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, RefreshCw } from 'lucide-react';
import { authApi } from '../api/authApi';
import { AuthLayout } from '../components/auth/AuthLayout';
import { validateOtpForm } from '../utils/authValidation';

export function VerifyResetOtpPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const initialEmail = location.state?.email || '';

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMessage('');

    const { valid, errors } = validateOtpForm({ email, otp });
    if (!valid) {
      setFieldErrors(errors);
      setFormError('Please provide your registered email and the 6-digit OTP.');
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    setVerifying(true);
    try {
      const res = await authApi.verifyResetOtp({
        email: normalizedEmail,
        otp: otp.trim(),
      });
      setSuccessMessage('OTP verified. Opening password reset form...');
      setTimeout(() => {
        navigate('/reset-password', {
          replace: true,
          state: { email: normalizedEmail, resetToken: res.reset_token },
        });
      }, 650);
    } catch (err) {
      setFormError(err.message || 'Invalid or expired OTP.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    setFormError('');
    setSuccessMessage('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setFieldErrors((prev) => ({ ...prev, email: 'Registered email address is required to resend OTP.' }));
      return;
    }

    setResending(true);
    try {
      const res = await authApi.resendResetOtp({ email: normalizedEmail });
      setSuccessMessage(
        res?.message || 'If an account matches that email, a fresh 6-digit verification code has been sent.'
      );
      setOtp('');
      setCooldown(30);
    } catch (err) {
      setFormError(err.message || 'Unable to resend OTP right now.');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      title="Verify Verification Code"
      subtitle="Enter the 6-digit OTP sent to your email. Codes expire in 5 minutes and are valid for one use."
    >
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 21, color: '#f8fafc' }}>OTP Verification</h2>
        <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
          Enter the 6-digit verification code below to proceed to password reset.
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

      <form onSubmit={handleVerify} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label
            htmlFor="verify-email"
            style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: '#cbd5e1', marginBottom: 6 }}
          >
            Email Address
          </label>
          <input
            id="verify-email"
            type="email"
            className="input"
            placeholder="operator@organization.example"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
              if (formError) setFormError('');
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            style={fieldErrors.email ? { borderColor: '#ef4444' } : undefined}
          />
          {fieldErrors.email && (
            <div style={{ marginTop: 5, fontSize: 12, color: '#fca5a5' }}>{fieldErrors.email}</div>
          )}
        </div>

        <div>
          <label
            htmlFor="verify-otp"
            style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: '#cbd5e1', marginBottom: 6 }}
          >
            6-Digit OTP
          </label>
          <input
            id="verify-otp"
            type="text"
            inputMode="numeric"
            maxLength={6}
            className="input"
            placeholder="Enter 6-digit code"
            autoComplete="one-time-code"
            value={otp}
            onChange={(e) => {
              const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
              setOtp(digitsOnly);
              if (fieldErrors.otp) setFieldErrors((p) => ({ ...p, otp: '' }));
              if (formError) setFormError('');
            }}
            aria-invalid={Boolean(fieldErrors.otp)}
            style={{
              letterSpacing: '0.28em',
              fontFamily: 'var(--font-mono)',
              fontSize: 16,
              borderColor: fieldErrors.otp ? '#ef4444' : undefined,
            }}
          />
          {fieldErrors.otp && (
            <div style={{ marginTop: 5, fontSize: 12, color: '#fca5a5' }}>{fieldErrors.otp}</div>
          )}
        </div>

        <button
          type="submit"
          className="btn-electric"
          style={{ width: '100%', marginTop: 2 }}
          disabled={verifying || resending}
        >
          <KeyRound size={16} />
          {verifying ? 'Verifying OTP...' : 'Verify OTP'}
        </button>

        <button
          type="button"
          className="btn-glass"
          style={{ width: '100%' }}
          onClick={handleResend}
          disabled={resending || verifying || cooldown > 0}
        >
          <RefreshCw size={15} />
          {resending
            ? 'Resending OTP...'
            : cooldown > 0
              ? `Resend OTP (${cooldown}s)`
              : 'Resend OTP'}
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
        <Link to="/forgot-password" style={{ color: '#22d3ee', fontWeight: 500 }}>
          Use Different Email
        </Link>
        <Link to="/login" style={{ color: '#22d3ee', fontWeight: 600 }}>
          Back to Login
        </Link>
      </div>
    </AuthLayout>
  );
}

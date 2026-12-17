import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, LockKeyhole } from 'lucide-react';
import { authApi } from '../api/authApi';
import { setStoredToken } from '../api/client';
import { AuthLayout } from '../components/auth/AuthLayout';
import { PasswordInput } from '../components/auth/PasswordInput';
import { validateResetPasswordForm } from '../utils/authValidation';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const email = location.state?.email || '';
  const resetToken = location.state?.resetToken || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const missingSession = !email || !resetToken;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMessage('');

    if (missingSession) {
      setFormError('Your OTP verification session is missing or expired. Please request a new OTP.');
      return;
    }

    const { valid, errors } = validateResetPasswordForm({ password, confirmPassword });
    if (!valid) {
      setFieldErrors(errors);
      setFormError('Please correct the highlighted password requirements.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword({
        email,
        reset_token: resetToken,
        new_password: password,
        confirm_password: confirmPassword,
      });
      setStoredToken(null);
      localStorage.removeItem('resqsync_active_session');
      setSuccessMessage('Password Reset Successful. Redirecting to login...');
      setTimeout(() => {
        navigate('/login', { replace: true });
      }, 1100);
    } catch (err) {
      setFormError(err.message || 'Unable to reset password. Please verify a fresh OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create New Password"
      subtitle="Set a strong replacement password for your RESQSYNC account. Active sessions will be invalidated upon update."
    >
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 21, color: '#f8fafc' }}>Reset Password</h2>
        <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
          {email ? `Resetting credentials for ${email}` : 'Verify your OTP first to reset your password.'}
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

      {missingSession ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
            No verified OTP session was found. Request and verify a 6-digit OTP to create a new password.
          </div>
          <Link to="/forgot-password" className="btn-electric" style={{ width: '100%' }}>
            Request Verification OTP
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <PasswordInput
            id="reset-new-password"
            label="New Password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
              if (formError) setFormError('');
            }}
            placeholder="Min 8 chars, include letter & number"
            autoComplete="new-password"
            error={fieldErrors.password}
          />

          <PasswordInput
            id="reset-confirm-password"
            label="Confirm New Password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: '' }));
              if (formError) setFormError('');
            }}
            placeholder="Re-enter new password"
            autoComplete="new-password"
            error={fieldErrors.confirmPassword}
          />

          <button
            type="submit"
            className="btn-electric"
            style={{ width: '100%', marginTop: 4 }}
            disabled={submitting || Boolean(successMessage)}
          >
            <LockKeyhole size={16} />
            {submitting ? 'Updating Password...' : 'Reset Password'}
          </button>
        </form>
      )}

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
        <span>Return to operator sign-in</span>
        <Link to="/login" style={{ color: '#22d3ee', fontWeight: 600 }}>
          Back to Login
        </Link>
      </div>
    </AuthLayout>
  );
}

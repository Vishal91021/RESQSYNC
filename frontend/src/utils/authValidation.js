export const AUTH_ROLES = [
  {
    value: 'Coordinator',
    label: 'Coordinator',
    description: 'Full incident triage, unit dispatch, and active emergency command.',
  },
  {
    value: 'Organization / Resource Manager',
    label: 'Organization / Resource Manager',
    description: 'Manage responder fleets, shelter capacities, and supply allocation.',
  },
  {
    value: 'Viewer',
    label: 'Viewer',
    description: 'Read-only access to live tactical maps, alerts, and analytics.',
  },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginForm({ email, password }) {
  const errors = {};
  const trimmedEmail = (email || '').trim();

  if (!trimmedEmail) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateRegisterForm({ name, email, password, confirmPassword, role }) {
  const errors = {};
  const trimmedName = (name || '').trim();
  const trimmedEmail = (email || '').trim();

  if (!trimmedName) {
    errors.name = 'Full name is required.';
  } else if (trimmedName.length < 2) {
    errors.name = 'Name must be at least 2 characters.';
  }

  if (!trimmedEmail) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.password = 'Include at least one letter and one number.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  const validRoles = AUTH_ROLES.map((r) => r.value);
  if (!role || !validRoles.includes(role)) {
    errors.role = 'Please select an access role.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateForgotPasswordForm({ email }) {
  const errors = {};
  const trimmedEmail = (email || '').trim();

  if (!trimmedEmail) {
    errors.email = 'Registered email address is required.';
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateOtpForm({ email, otp }) {
  const errors = {};
  const trimmedEmail = (email || '').trim();
  const trimmedOtp = (otp || '').trim();

  if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Please enter a valid registered email address.';
  }

  if (!trimmedOtp) {
    errors.otp = '6-digit OTP is required.';
  } else if (!/^\d{6}$/.test(trimmedOtp)) {
    errors.otp = 'Enter the exact 6-digit numeric OTP.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateResetPasswordForm({ password, confirmPassword }) {
  const errors = {};

  if (!password) {
    errors.password = 'New password is required.';
  } else if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.password = 'Include at least one letter and one number.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your new password.';
  } else if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

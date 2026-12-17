import { apiRequest } from './client';

export const authApi = {
  login: (credentials) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),
  register: (data) =>
    apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  logout: () =>
    apiRequest('/auth/logout', {
      method: 'POST',
    }),
  me: () => apiRequest('/auth/me'),
  forgotPassword: (data) =>
    apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  resendResetOtp: (data) =>
    apiRequest('/auth/resend-reset-otp', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  verifyResetOtp: (data) =>
    apiRequest('/auth/verify-reset-otp', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  resetPassword: (data) =>
    apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

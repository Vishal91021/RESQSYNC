import { apiRequest } from './client';

export const incidentsApi = {
  list: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, val]) => {
      if (val && val !== 'all' && val !== 'All') params.set(key, val);
    });
    const qs = params.toString();
    return apiRequest(`/incidents${qs ? `?${qs}` : ''}`);
  },
  get: (id) => apiRequest(`/incidents/${id}`),
  create: (data) =>
    apiRequest('/incidents', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id, data) =>
    apiRequest(`/incidents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  replace: (id, data) =>
    apiRequest(`/incidents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  remove: (id) =>
    apiRequest(`/incidents/${id}`, {
      method: 'DELETE',
    }),
  recommendedUnits: (id) => apiRequest(`/incidents/${id}/recommended-units`),
  analytics: () => apiRequest('/analytics/summary'),
};

import { apiRequest } from './client';

export const teamsApi = {
  list: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v && v !== 'all') params.set(k, v);
    });
    const qs = params.toString();
    return apiRequest(`/teams${qs ? `?${qs}` : ''}`);
  },
  create: (data) =>
    apiRequest('/teams', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id, data) =>
    apiRequest(`/teams/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  replace: (id, data) =>
    apiRequest(`/teams/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  remove: (id) =>
    apiRequest(`/teams/${id}`, {
      method: 'DELETE',
    }),
};

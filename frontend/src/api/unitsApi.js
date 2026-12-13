import { apiRequest } from './client';

export const unitsApi = {
  list: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v && v !== 'all') params.set(k, v);
    });
    const qs = params.toString();
    return apiRequest(`/units${qs ? `?${qs}` : ''}`);
  },
  create: (data) =>
    apiRequest('/units', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id, data) =>
    apiRequest(`/units/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
};

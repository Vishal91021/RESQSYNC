import { apiRequest } from './client';

export const sheltersApi = {
  list: () => apiRequest('/shelters'),
  create: (data) =>
    apiRequest('/shelters', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id, data) =>
    apiRequest(`/shelters/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
};

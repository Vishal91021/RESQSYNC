import { apiRequest } from './client';

export const dispatchesApi = {
  list: (activeOnly = true) => apiRequest(`/dispatches?active=${activeOnly}`),
  create: (incidentId, unitId) =>
    apiRequest('/dispatches', {
      method: 'POST',
      body: JSON.stringify({ incident_id: incidentId, unit_id: unitId }),
    }),
  updateStatus: (dispatchId, status) =>
    apiRequest(`/dispatches/${dispatchId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

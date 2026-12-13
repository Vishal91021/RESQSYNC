import { apiRequest } from './client';

export const resourcesApi = {
  list: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v && v !== 'all') params.set(k, v);
    });
    const qs = params.toString();
    return apiRequest(`/resources${qs ? `?${qs}` : ''}`);
  },
  create: (data) =>
    apiRequest('/resources', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id, data) =>
    apiRequest(`/resources/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  replace: (id, data) =>
    apiRequest(`/resources/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  remove: (id) =>
    apiRequest(`/resources/${id}`, {
      method: 'DELETE',
    }),
  match: (incidentId, requiredQuantity = 1) =>
    apiRequest(
      `/resources/match?incident_id=${encodeURIComponent(incidentId)}&required_quantity=${encodeURIComponent(requiredQuantity)}`
    ),
  listDecisions: (incidentId) =>
    apiRequest(
      `/resources/decisions${incidentId ? `?incident_id=${encodeURIComponent(incidentId)}` : ''}`
    ),
  recordDecision: (data) =>
    apiRequest('/resources/decisions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  listIncidentNeeds: (incidentId) =>
    apiRequest(`/incidents/${encodeURIComponent(incidentId)}/needs`),
  listAllocations: (incidentId) =>
    apiRequest(
      `/allocations${incidentId ? `?incident_id=${encodeURIComponent(incidentId)}` : ''}`
    ),
  allocate: (data) =>
    apiRequest('/allocations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  releaseAllocation: (allocationId, status = 'Released') =>
    apiRequest(`/allocations/${allocationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  reallocate: (allocationId, data) =>
    apiRequest(`/allocations/${allocationId}/reallocate`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

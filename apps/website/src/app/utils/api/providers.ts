import { projectId, publicAnonKey } from '../supabase/info';

const PROVIDERS_BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801`;

// For local development: function is 'server' but routes have /make-server-0d065801/ prefix
const API_BASE = import.meta.env.DEV 
  ? 'http://localhost:54321/functions/v1/server/make-server-0d065801'
  : PROVIDERS_BASE_URL;

async function providersFetch(endpoint: string, options: RequestInit = {}) {
  const token = localStorage.getItem('access_token');
  
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token || publicAnonKey}`,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

// Search Providers
export const searchProviders = (params: {
  latitude: number;
  longitude: number;
  type?: string;
  radius?: number;
  limit?: number;
}) => {
  const query = new URLSearchParams({
    lat: params.latitude.toString(),
    lon: params.longitude.toString(),
    ...(params.type && { type: params.type }),
    ...(params.radius && { radius: params.radius.toString() }),
    ...(params.limit && { limit: params.limit.toString() }),
  });
  
  return providersFetch(`/providers/search?${query}`);
};

// Autocomplete Location
export const autocompleteLocation = (query: string) => {
  const params = new URLSearchParams({ q: query });
  return providersFetch(`/providers/autocomplete/location?${params}`);
};

// Autocomplete Provider
export const autocompleteProvider = (params: {
  query: string;
  latitude?: number;
  longitude?: number;
  type?: string;
}) => {
  const searchParams = new URLSearchParams({
    q: params.query,
    ...(params.latitude && { lat: params.latitude.toString() }),
    ...(params.longitude && { lon: params.longitude.toString() }),
    ...(params.type && { type: params.type }),
  });
  
  return providersFetch(`/providers/autocomplete/provider?${searchParams}`);
};

// Get Provider Details
export const getProviderDetails = (id: string) => providersFetch(`/providers/${id}`);

// Cache Management (admin only)
export const getCacheStatus = () => providersFetch('/providers/cache/status');
export const clearCache = () => providersFetch('/providers/cache/clear', {
  method: 'POST',
});
export const refreshCache = (params: {
  latitude: number;
  longitude: number;
  radius?: number;
}) => {
  const query = new URLSearchParams({
    lat: params.latitude.toString(),
    lon: params.longitude.toString(),
    ...(params.radius && { radius: params.radius.toString() }),
  });
  
  return providersFetch(`/providers/cache/refresh?${query}`, {
    method: 'POST',
  });
};
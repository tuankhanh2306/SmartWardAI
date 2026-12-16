import { apiClient } from './client';

export interface WardContactEntry {
  category: string;
  contact: { unit: string; phone: string; address: string; source: string; sourceUrl: string };
  updatedBy: string;
  updatedAt: string;
}

export async function loadWardContacts(ward: string, signal: AbortSignal): Promise<WardContactEntry[]> {
  const response = await apiClient.get(`/wards/${encodeURIComponent(ward)}/contacts`, { signal });
  return response.data.data.entries;
}

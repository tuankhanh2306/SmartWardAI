import { api } from './http';

export type ContactCategory = 'MEDICAL' | 'POLICE' | 'RESCUE';
export interface WardContact {
  unit: string;
  phone: string;
  address: string;
  source: string;
  sourceUrl: string;
  verifiedOn: string;
}
export interface WardContactEntry {
  category: ContactCategory;
  contact: WardContact;
  updatedBy: string;
  updatedAt: string;
}
export interface WardContactDraft {
  category: ContactCategory;
  contact: WardContact;
  revision: number;
  published: boolean;
}
export const loadWardContacts = async (ward: string, signal: AbortSignal): Promise<WardContactEntry[]> =>
  (await api.get(`/wards/${encodeURIComponent(ward)}/contacts`, { signal })).data.data.entries;

export const loadWardContactDrafts = async (signal: AbortSignal): Promise<WardContactDraft[]> =>
  (await api.get('/issues/officer/ward-contacts', { signal })).data.data;

export const saveWardContact = async (category: ContactCategory, contact: WardContact, revision: number): Promise<WardContactDraft[]> =>
  (await api.put(`/issues/officer/ward-contacts/${category}`, { contact, revision })).data.data;

export const setWardContactPublication = async (category: ContactCategory, revision: number, visible: boolean): Promise<WardContactDraft[]> =>
  (await api.put(`/issues/officer/ward-contacts/${category}/publication`, { revision, visible })).data.data;

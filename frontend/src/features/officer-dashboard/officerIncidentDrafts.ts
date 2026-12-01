/**
 * SmartWard AI Web — Per-Incident Draft Store (Keyed by incident id / clusterCode)
 * Synchronized 1:1 with Mobile `mobile/src/core/officerIncidentDrafts.ts`:
 * 1. Typing half a phone number / note / assignment in Case A and opening Case B shows CLEAN inputs for Case B.
 * 2. Returning to Case A restores Case A's exact unsaved draft.
 * 3. External call outcome defaults to '' (unselected) so officers must explicitly pick
 *    NO_ANSWER / SPOKE / CONFIRMED_RECEIVED.
 * 4. On 409 CONFLICT or network failure, unsaved inputs remain intact for inspection & retry.
 */

export type ExternalCallOutcomeDraft = '' | 'NO_ANSWER' | 'SPOKE' | 'CONFIRMED_RECEIVED';

export interface OfficerIncidentDraft {
  assignedUnit: string;
  assignedOfficer: string;
  assignmentTask: string;
  extAgency: string;
  extPhone: string;
  extPerson: string;
  extOutcome: ExternalCallOutcomeDraft;
  extNote: string;
  internalNote: string;
  citizenFeedback: string;
  reopenReason: string;
}

export type IncidentDraftMap = Record<string, OfficerIncidentDraft>;

export interface IncidentDraftSeed {
  id: string;
  assignedUnit?: string;
  assignedToOfficer?: string;
  assignmentTask?: string;
  externalContactAgency?: string;
  resolutionNote?: string;
}

export function createDefaultIncidentDraft(
  incident: IncidentDraftSeed,
  wardName = ''
): OfficerIncidentDraft {
  return {
    assignedUnit:
      incident.assignedUnit || (wardName ? `Tổ Duy tu Hạ tầng – Đô thị ${wardName}` : ''),
    assignedOfficer: incident.assignedToOfficer || '',
    assignmentTask: incident.assignmentTask || '',
    extAgency: incident.externalContactAgency || '',
    extPhone: '',
    extPerson: '',
    extOutcome: '',
    extNote: '',
    internalNote: '',
    citizenFeedback: incident.resolutionNote || '',
    reopenReason: '',
  };
}

export function getIncidentDraft(
  draftMap: IncidentDraftMap,
  incident: IncidentDraftSeed,
  wardName = ''
): OfficerIncidentDraft {
  const existing = draftMap[incident.id];
  if (existing) {
    return existing;
  }
  return createDefaultIncidentDraft(incident, wardName);
}

export function patchIncidentDraft(
  draftMap: IncidentDraftMap,
  incident: IncidentDraftSeed,
  wardName: string,
  patch: Partial<OfficerIncidentDraft>
): IncidentDraftMap {
  const base = getIncidentDraft(draftMap, incident, wardName);
  return {
    ...draftMap,
    [incident.id]: {
      ...base,
      ...patch,
    },
  };
}

/**
 * SmartWard AI Mobile — Per-Incident Draft Store (Keyed by clusterCode)
 * Guarantees:
 * 1. Typing half a phone number/note in Case A and opening Case B shows CLEAN inputs for Case B.
 * 2. Returning to Case A restores Case A's exact unsaved draft.
 * 3. External call outcome defaults to '' (unselected) so officers must explicitly pick NO_ANSWER / SPOKE / CONFIRMED_RECEIVED.
 */

import type { IssueClusterDto } from '../types/api.types';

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

export function createDefaultIncidentDraft(
  cluster: IssueClusterDto,
  wardName = ''
): OfficerIncidentDraft {
  return {
    assignedUnit:
      cluster.assignedUnit || (wardName ? `Tổ Duy tu Hạ tầng – Đô thị ${wardName}` : ''),
    assignedOfficer: cluster.assignedToOfficer || '',
    assignmentTask: cluster.assignmentTask || '',
    extAgency: cluster.externalContactAgency || (wardName ? `Công an ${wardName}` : ''),
    extPhone: '',
    extPerson: '',
    extOutcome: '',
    extNote: '',
    internalNote: '',
    citizenFeedback: cluster.resolutionNote || '',
    reopenReason: '',
  };
}

export function getIncidentDraft(
  draftMap: IncidentDraftMap,
  cluster: IssueClusterDto,
  wardName = ''
): OfficerIncidentDraft {
  const existing = draftMap[cluster.clusterCode];
  if (existing) {
    return existing;
  }
  return createDefaultIncidentDraft(cluster, wardName);
}

export function patchIncidentDraft(
  draftMap: IncidentDraftMap,
  cluster: IssueClusterDto,
  wardName: string,
  patch: Partial<OfficerIncidentDraft>
): IncidentDraftMap {
  const base = getIncidentDraft(draftMap, cluster, wardName);
  return {
    ...draftMap,
    [cluster.clusterCode]: {
      ...base,
      ...patch,
    },
  };
}

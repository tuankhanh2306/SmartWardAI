import type { OfficerDeskScope } from '../context/RoleContext';

export function getOfficerDeskAccess(scope?: OfficerDeskScope | null) {
  return {
    canUseDossierDesk: scope === 'TTPVHCC_DOSSIER' || scope === 'ALL_DESKS',
    canUseIncidentDesk: scope === 'UBND_INCIDENT' || scope === 'ALL_DESKS',
  };
}

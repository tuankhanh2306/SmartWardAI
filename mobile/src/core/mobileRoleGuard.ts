/**
 * SmartWard AI Mobile — Role Gateway & Strict Officer Isolation Guard
 * - Forces a role selection / login screen BEFORE entering Citizen or Officer interfaces.
 * - While an Officer session is active (authenticated or biometric-locked), Citizen screens
 *   (including Field Incident Reporting) MUST NEVER be reachable — officer must log out first.
 */

export type MobileAppRole = 'CITIZEN' | 'OFFICER' | null;

export type MobileEntryView =
  | 'RESTORING'
  | 'ROLE_GATEWAY'
  | 'CITIZEN_ONBOARDING'
  | 'CITIZEN_TABS'
  | 'OFFICER_LOGIN'
  | 'OFFICER_WORKSPACE';

export interface MobileEntryState {
  isRestoringOfficerAuth: boolean;
  isOfficerAuthenticated: boolean;
  isBiometricLocked: boolean;
  selectedRole: MobileAppRole;
  hasCompletedOnboarding: boolean;
}

export function canSwitchToCitizenMode(
  isOfficerAuthenticated: boolean,
  isBiometricLocked: boolean
): boolean {
  return !isOfficerAuthenticated && !isBiometricLocked;
}

export function resolveMobileEntryView(state: MobileEntryState): MobileEntryView {
  if (state.isRestoringOfficerAuth) {
    return 'RESTORING';
  }
  // Strict isolation: active officer session ALWAYS locks user into Officer Workspace.
  // Officer cannot enter Citizen Incident Reporting without logging out first.
  if (state.isOfficerAuthenticated || state.isBiometricLocked) {
    return 'OFFICER_WORKSPACE';
  }
  if (state.selectedRole === 'OFFICER') {
    return 'OFFICER_LOGIN';
  }
  if (state.selectedRole === 'CITIZEN') {
    return state.hasCompletedOnboarding ? 'CITIZEN_TABS' : 'CITIZEN_ONBOARDING';
  }
  return 'ROLE_GATEWAY';
}

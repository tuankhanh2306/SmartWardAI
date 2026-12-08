/**
 * SmartWard AI Mobile — Citizen-Only Entry Guard
 * Architectural decision:
 * - Mobile serves Citizens ONLY (no Officer/Admin login or Officer desk on mobile).
 * - Officers work exclusively on Web with (badgeId, IP) lockout + deskScope + wardCode isolation.
 */

export type MobileAppRole = 'CITIZEN';

export type MobileEntryView = 'CITIZEN_ONBOARDING' | 'CITIZEN_TABS';

export interface MobileEntryState {
  hasCompletedOnboarding: boolean;
}

export function isOfficerLoginSupportedOnMobile(): boolean {
  return false;
}

export function resolveMobileEntryView(state: MobileEntryState): MobileEntryView {
  return state.hasCompletedOnboarding ? 'CITIZEN_TABS' : 'CITIZEN_ONBOARDING';
}

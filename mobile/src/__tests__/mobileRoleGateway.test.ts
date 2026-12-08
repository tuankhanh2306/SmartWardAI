import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isOfficerLoginSupportedOnMobile,
  resolveMobileEntryView,
} from '../core/mobileRoleGuard';

describe('Mobile Citizen-Only Entry Guard (No Officer Login on Mobile)', () => {
  it('luôn trả về luồng Công dân (chọn xã lần đầu hoặc vào thẳng 5 tab) và không hỗ trợ đăng nhập cán bộ trên Mobile', () => {
    expect(isOfficerLoginSupportedOnMobile()).toBe(false);
    expect(resolveMobileEntryView({ hasCompletedOnboarding: false })).toBe('CITIZEN_ONBOARDING');
    expect(resolveMobileEntryView({ hasCompletedOnboarding: true })).toBe('CITIZEN_TABS');
  });

  it('App.tsx và PersistentCivicHeader.tsx không chứa cổng chọn vai trò hay nút đăng nhập Cán bộ', () => {
    const appSrc = readFileSync(resolve(__dirname, '../../App.tsx'), 'utf8');
    const headerSrc = readFileSync(
      resolve(__dirname, '../components/PersistentCivicHeader.tsx'),
      'utf8'
    );

    expect(appSrc).not.toContain('OfficerMobileAuditScreen');
    expect(appSrc).not.toContain('MobileRoleGatewayScreen');
    expect(appSrc).not.toContain('OfficerAuthProvider');
    expect(headerSrc).not.toContain('onOpenOfficerDesk');
    expect(headerSrc).not.toContain('Mở Bàn Cán Bộ');
  });
});

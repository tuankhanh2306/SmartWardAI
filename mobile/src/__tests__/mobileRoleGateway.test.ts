import { describe, expect, it } from 'vitest';
import {
  canSwitchToCitizenMode,
  resolveMobileEntryView,
} from '../core/mobileRoleGuard';

describe('Mobile Role Gateway & Strict Officer Isolation Guard', () => {
  it('hiển thị màn hình chọn vai trò (Người dân / Cán bộ) trước khi vào ứng dụng khi chưa đăng nhập', () => {
    expect(
      resolveMobileEntryView({
        isRestoringOfficerAuth: false,
        isOfficerAuthenticated: false,
        isBiometricLocked: false,
        selectedRole: null,
        hasCompletedOnboarding: true,
      })
    ).toBe('ROLE_GATEWAY');
  });

  it('khóa chặt Cán bộ trong Bàn Cán Bộ khi đang đăng nhập — không cho vào giao diện Người dân / Báo cáo sự cố', () => {
    expect(canSwitchToCitizenMode(true, false)).toBe(false);
    expect(canSwitchToCitizenMode(false, true)).toBe(false);

    // Dù selectedRole từng là CITIZEN hay null, phiên Cán bộ đang hoạt động luôn khóa trong OFFICER_WORKSPACE
    expect(
      resolveMobileEntryView({
        isRestoringOfficerAuth: false,
        isOfficerAuthenticated: true,
        isBiometricLocked: false,
        selectedRole: 'CITIZEN',
        hasCompletedOnboarding: true,
      })
    ).toBe('OFFICER_WORKSPACE');

    expect(
      resolveMobileEntryView({
        isRestoringOfficerAuth: false,
        isOfficerAuthenticated: false,
        isBiometricLocked: true,
        selectedRole: 'CITIZEN',
        hasCompletedOnboarding: true,
      })
    ).toBe('OFFICER_WORKSPACE');
  });

  it('chỉ sau khi Cán bộ đăng xuất mới quay lại màn hình chọn vai trò và được chọn Người dân', () => {
    expect(canSwitchToCitizenMode(false, false)).toBe(true);

    expect(
      resolveMobileEntryView({
        isRestoringOfficerAuth: false,
        isOfficerAuthenticated: false,
        isBiometricLocked: false,
        selectedRole: null,
        hasCompletedOnboarding: true,
      })
    ).toBe('ROLE_GATEWAY');

    expect(
      resolveMobileEntryView({
        isRestoringOfficerAuth: false,
        isOfficerAuthenticated: false,
        isBiometricLocked: false,
        selectedRole: 'CITIZEN',
        hasCompletedOnboarding: true,
      })
    ).toBe('CITIZEN_TABS');

    expect(
      resolveMobileEntryView({
        isRestoringOfficerAuth: false,
        isOfficerAuthenticated: false,
        isBiometricLocked: false,
        selectedRole: 'CITIZEN',
        hasCompletedOnboarding: false,
      })
    ).toBe('CITIZEN_ONBOARDING');

    expect(
      resolveMobileEntryView({
        isRestoringOfficerAuth: false,
        isOfficerAuthenticated: false,
        isBiometricLocked: false,
        selectedRole: 'OFFICER',
        hasCompletedOnboarding: true,
      })
    ).toBe('OFFICER_LOGIN');
  });
});

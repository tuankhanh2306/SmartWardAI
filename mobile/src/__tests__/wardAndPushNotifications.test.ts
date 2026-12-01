import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockPost, mockGet, mockStorage, mockGetExpoPushTokenAsync } = vi.hoisted(() => ({
  mockPost: vi.fn(),
  mockGet: vi.fn(),
  mockStorage: new Map<string, string>(),
  mockGetExpoPushTokenAsync: vi.fn(async () => ({
    data: 'ExponentPushToken[mobileUnitTest01]',
  })),
}));

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (k: string) => mockStorage.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => {
      mockStorage.set(k, v);
    }),
    removeItem: vi.fn(async (k: string) => {
      mockStorage.delete(k);
    }),
  },
}));

vi.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4, MAX: 5 },
  setNotificationHandler: vi.fn(),
  setNotificationChannelAsync: vi.fn(async () => undefined),
  getPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
  getExpoPushTokenAsync: mockGetExpoPushTokenAsync,
}));

vi.mock('../api/client', () => ({
  apiClient: { post: mockPost, get: mockGet },
  registerPushDevice: vi.fn(async (req: unknown) => {
    mockPost('/notifications/register-device', req);
    return {
      registered: true,
      deviceId: 99,
      platform: 'android',
      updatedAt: new Date().toISOString(),
    };
  }),
  unregisterPushDevice: vi.fn(async (token: string) => {
    mockPost('/notifications/unregister-device', { expoPushToken: token });
    return { unregistered: true };
  }),
  registerOfficerPushToken: vi.fn(async (req: unknown) => {
    mockPost('/issues/officer/push-token', req);
    return {
      registered: true,
      deviceId: 100,
      platform: 'android',
      updatedAt: new Date().toISOString(),
    };
  }),
  unregisterOfficerPushToken: vi.fn(async (token: string) => {
    mockPost('/issues/officer/push-token/unregister', { expoPushToken: token });
    return { unregistered: true };
  }),
}));

import {
  disablePushNotifications,
  isPushNotificationsEnabled,
  registerDossierPushSubscription,
  registerOfficerIncidentPushSubscription,
  resolveExpoEasProjectId,
} from '../services/pushNotifications';

describe('TASK-023 Mobile Push Notifications', () => {
  beforeEach(() => {
    mockPost.mockReset();
    mockGet.mockReset();
    mockStorage.clear();
  });

  it('registers Expo Push Token with Backend and normalizes dossier code', async () => {
    const res = await registerDossierPushSubscription({
      dossierCode: 'hs-2026-1001',
      wardCode: 'AG_P_LONGXUYEN',
      deviceLabel: 'Test Android',
    });

    expect(res.ok).toBe(true);
    expect(res.permissionStatus).toBe('granted');
    expect(res.token).toBe('ExponentPushToken[mobileUnitTest01]');
    expect(mockPost).toHaveBeenCalledWith(
      '/notifications/register-device',
      expect.objectContaining({
        expoPushToken: 'ExponentPushToken[mobileUnitTest01]',
        platform: 'android',
        wardCode: 'AG_P_LONGXUYEN',
        dossierCode: 'HS-2026-1001',
      })
    );
    expect(await isPushNotificationsEnabled()).toBe(true);
  });

  it('unregisters push device cleanly when user opts out', async () => {
    await registerDossierPushSubscription({ dossierCode: 'HS-2026-2002' });
    await disablePushNotifications();

    expect(mockPost).toHaveBeenCalledWith('/notifications/unregister-device', {
      expoPushToken: 'ExponentPushToken[mobileUnitTest01]',
    });
    expect(await isPushNotificationsEnabled()).toBe(false);
  });

  it('TASK-080: passes explicit EAS projectId when configured and surfaces MISSING_PROJECT_ID when unlinked', async () => {
    mockGetExpoPushTokenAsync.mockClear();

    expect(resolveExpoEasProjectId('11111111-2222-3333-4444-555555555555', null)).toBe(
      '11111111-2222-3333-4444-555555555555'
    );

    const linkedRes = await registerOfficerIncidentPushSubscription({
      deviceLabel: 'iPhone Khai',
      onDuty: true,
      projectIdOverride: '11111111-2222-3333-4444-555555555555',
    });
    expect(linkedRes.ok).toBe(true);
    expect(mockGetExpoPushTokenAsync).toHaveBeenCalledWith({
      projectId: '11111111-2222-3333-4444-555555555555',
    });
    expect(mockPost).toHaveBeenCalledWith(
      '/issues/officer/push-token',
      expect.objectContaining({
        expoPushToken: 'ExponentPushToken[mobileUnitTest01]',
        onDuty: true,
      })
    );

    mockGetExpoPushTokenAsync.mockRejectedValueOnce(new Error('No "projectId" found'));
    const missingProjectRes = await registerOfficerIncidentPushSubscription({
      deviceLabel: 'iPhone Chưa Link',
      onDuty: true,
      projectIdOverride: null,
    });
    expect(missingProjectRes.ok).toBe(false);
    expect(missingProjectRes.errorCode).toBe('MISSING_PROJECT_ID');
    expect(missingProjectRes.message).toContain('eas init');
  });
});

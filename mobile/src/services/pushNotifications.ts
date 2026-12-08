/**
 * SmartWard AI Mobile — Push Notification Service (TASK-023)
 * Uses expo-notifications to obtain an Expo Push Token and register it
 * against POST /api/v1/notifications/register-device for dossier updates.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import appConfig from '../../app.json';
import {
  registerPushDevice,
  unregisterPushDevice,
} from '../api/client';

const STORAGE_PUSH_TOKEN_KEY = 'smartward_expo_push_token_v1';
const STORAGE_PUSH_ENABLED_KEY = 'smartward_push_notifications_enabled_v1';

export type PushErrorCode = 'DENIED' | 'MISSING_PROJECT_ID' | 'UNSUPPORTED' | 'TOKEN_ERROR';

export interface PushRegistrationOutcome {
  ok: boolean;
  token?: string;
  permissionStatus: 'granted' | 'denied' | 'unsupported';
  errorCode?: PushErrorCode;
  message: string;
}

export function resolveExpoEasProjectId(
  overrideEnvProjectId?: string | null,
  overrideAppJsonProjectId?: string | null
): string | null {
  const fromOverride = overrideEnvProjectId?.trim();
  if (fromOverride) return fromOverride;

  const fromEnv =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() : '';
  if (fromEnv) return fromEnv;

  const fromOverrideApp = overrideAppJsonProjectId?.trim();
  if (fromOverrideApp) return fromOverrideApp;

  const extra = (
    appConfig as { expo?: { extra?: { eas?: { projectId?: string } } } } | undefined
  )?.expo?.extra;
  const fromConfig = extra?.eas?.projectId?.trim();
  return fromConfig || null;
}

type ExpoNotificationsModule = typeof import('expo-notifications');

async function loadExpoNotificationsModule(): Promise<ExpoNotificationsModule | null> {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    const mod = await import('expo-notifications');
    return mod ?? null;
  } catch {
    return null;
  }
}

export async function configureForegroundNotificationHandler(): Promise<void> {
  const Notifications = await loadExpoNotificationsModule();
  if (!Notifications || typeof Notifications.setNotificationHandler !== 'function') return;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestExpoPushToken(options?: {
  projectIdOverride?: string | null;
}): Promise<{
  token: string | null;
  permissionStatus: 'granted' | 'denied' | 'unsupported';
  errorCode?: PushErrorCode;
  errorMessage?: string;
}> {
  if (Platform.OS === 'web') {
    return {
      token: null,
      permissionStatus: 'unsupported',
      errorCode: 'UNSUPPORTED',
      errorMessage: 'Trình duyệt Web Preview không hỗ trợ Expo Push Token iOS/Android.',
    };
  }

  const Notifications = await loadExpoNotificationsModule();
  if (!Notifications) {
    return {
      token: null,
      permissionStatus: 'unsupported',
      errorCode: 'UNSUPPORTED',
      errorMessage: 'Không tải được module expo-notifications trên thiết bị hiện tại.',
    };
  }

  const projectId =
    options?.projectIdOverride !== undefined
      ? options.projectIdOverride?.trim() || null
      : resolveExpoEasProjectId();

  try {
    if (Platform.OS === 'android' && typeof Notifications.setNotificationChannelAsync === 'function') {
      await Notifications.setNotificationChannelAsync('dossier-updates', {
        name: 'Cập nhật hồ sơ hành chính',
        importance: Notifications.AndroidImportance?.HIGH ?? 4,
      });
      await Notifications.setNotificationChannelAsync('urgent-incidents', {
        name: 'Cảnh báo sự cố khẩn cấp UBND',
        importance: Notifications.AndroidImportance?.MAX ?? 5,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return {
        token: null,
        permissionStatus: 'denied',
        errorCode: 'DENIED',
        errorMessage: 'Ứng dụng chưa được cấp quyền Thông báo (vào Cài đặt iPhone để bật).',
      };
    }

    const tokenResp = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();
    const token = tokenResp?.data?.trim() || null;
    if (!token) {
      return {
        token: null,
        permissionStatus: 'granted',
        errorCode: projectId ? 'TOKEN_ERROR' : 'MISSING_PROJECT_ID',
        errorMessage: projectId
          ? 'Không lấy được Expo Push Token từ thiết bị.'
          : 'Thiếu extra.eas.projectId trong app.json (cần chạy eas init trước khi build iOS/Android).',
      };
    }
    await AsyncStorage.setItem(STORAGE_PUSH_TOKEN_KEY, token);
    await AsyncStorage.setItem(STORAGE_PUSH_ENABLED_KEY, 'true');
    return { token, permissionStatus: 'granted' };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    const missingProjectId =
      !projectId || rawMsg.toLowerCase().includes('projectid');
    return {
      token: null,
      permissionStatus: 'unsupported',
      errorCode: missingProjectId ? 'MISSING_PROJECT_ID' : 'TOKEN_ERROR',
      errorMessage: missingProjectId
        ? 'Chưa có extra.eas.projectId trong app.json (chạy npx eas init và build lại qua EAS).'
        : rawMsg || 'Không lấy được Expo Push Token (kiểm tra thiết bị thật / bản build TestFlight).',
    };
  }
}

export async function registerDossierPushSubscription(params: {
  dossierCode?: string;
  wardCode?: string;
  deviceLabel?: string;
}): Promise<PushRegistrationOutcome> {
  const { token, permissionStatus, errorCode, errorMessage } = await requestExpoPushToken();
  if (!token) {
    if (permissionStatus === 'denied') {
      return {
        ok: false,
        permissionStatus: 'denied',
        errorCode: errorCode || 'DENIED',
        message: 'Bạn chưa cấp quyền thông báo cho ứng dụng. Vui lòng bật trong Cài đặt điện thoại.',
      };
    }
    return {
      ok: false,
      permissionStatus: 'unsupported',
      errorCode: errorCode || 'UNSUPPORTED',
      message:
        errorMessage ||
        'Thiết bị hiện tại (trình duyệt/giả lập) chưa hỗ trợ Expo Push Token thật.',
    };
  }

  const platform: 'ios' | 'android' | 'web' =
    Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';

  await registerPushDevice({
    expoPushToken: token,
    platform,
    wardCode: params.wardCode,
    dossierCode: params.dossierCode?.trim().toUpperCase(),
    deviceLabel: params.deviceLabel,
  });

  return {
    ok: true,
    token,
    permissionStatus: 'granted',
    message: params.dossierCode
      ? `Đã bật thông báo đẩy cho hồ sơ ${params.dossierCode.trim().toUpperCase()}.`
      : 'Đã bật thông báo đẩy kết quả hồ sơ trên thiết bị này.',
  };
}

export async function disablePushNotifications(): Promise<void> {
  const saved = await AsyncStorage.getItem(STORAGE_PUSH_TOKEN_KEY);
  if (saved) {
    try {
      await unregisterPushDevice(saved);
    } catch {
      // Ignore network errors when opting out locally
    }
  }
  await AsyncStorage.setItem(STORAGE_PUSH_ENABLED_KEY, 'false');
}

export async function isPushNotificationsEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(STORAGE_PUSH_ENABLED_KEY)) === 'true';
  } catch {
    return false;
  }
}

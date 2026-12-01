/**
 * SmartWard AI Mobile — Root Application Entrypoint
 * Expo SDK 58 + TypeScript + Multi-Phone Responsive Preview Bar (Web) + Native SafeArea
 */

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, NativeModules, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, LogOut } from 'lucide-react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { configureRuntimeApiBaseUrl } from './src/api/client';
import { PersistentCivicHeader } from './src/components/PersistentCivicHeader';
import { WardSelectorModal } from './src/components/WardSelectorModal';
import { AccessibilityProvider } from './src/context/AccessibilityContext';
import { OfficerAuthProvider, useOfficerAuth } from './src/context/OfficerAuthContext';
import { useWard, WardProvider } from './src/context/WardContext';
import { resolveMobileEntryView, type MobileAppRole } from './src/core/mobileRoleGuard';
import { BottomTabNavigator } from './src/navigation/BottomTabNavigator';
import { MobileRoleGatewayScreen } from './src/screens/MobileRoleGatewayScreen';
import { OfficerMobileAuditScreen } from './src/screens/OfficerMobileAuditScreen';
import { OnboardingWardScreen } from './src/screens/OnboardingWardScreen';
import {
  configureForegroundNotificationHandler,
  subscribeUrgentIncidentNotificationTap,
  unregisterOfficerIncidentPushSubscription,
} from './src/services/pushNotifications';
import { initLocalDatabase } from './src/storage/sqliteDb';
import { COLORS, RADIUS, SPACING } from './src/theme/tokens';

configureRuntimeApiBaseUrl({
  platformOs: Platform.OS,
  scriptUrl: (NativeModules as { SourceCode?: { scriptURL?: string } })?.SourceCode?.scriptURL,
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60_000,
    },
  },
});

type WebPhonePresetKey = 'se' | 'android' | 'iphone' | 'promax' | 'full';

const WEB_PHONE_PRESETS: Array<{
  key: WebPhonePresetKey;
  label: string;
  width?: number;
  height?: number;
}> = [
  { key: 'se', label: 'SE 320px', width: 320, height: 667 },
  { key: 'android', label: 'Android 360px', width: 360, height: 800 },
  { key: 'iphone', label: 'iPhone 390px', width: 390, height: 844 },
  { key: 'promax', label: 'Pro Max 430px', width: 430, height: 932 },
  { key: 'full', label: 'Toàn màn hình' },
];

const AppShell: React.FC = () => {
  const { hasCompletedOnboarding } = useWard();
  const {
    isAuthenticated: isOfficerAuthenticated,
    isBiometricLocked,
    isRestoring: isRestoringOfficerAuth,
    logout: logoutOfficer,
  } = useOfficerAuth();
  const [selectedRole, setSelectedRole] = useState<MobileAppRole>(null);
  const [wardModalVisible, setWardModalVisible] = useState(false);
  const [pendingAlertClusterCode, setPendingAlertClusterCode] = useState<string | null>(null);

  useEffect(() => {
    void initLocalDatabase();
    void configureForegroundNotificationHandler();
  }, []);

  useEffect(() => {
    return subscribeUrgentIncidentNotificationTap((clusterCode) => {
      setPendingAlertClusterCode(clusterCode);
      setSelectedRole('OFFICER');
    });
  }, []);

  const entryView = resolveMobileEntryView({
    isRestoringOfficerAuth,
    isOfficerAuthenticated,
    isBiometricLocked,
    selectedRole,
    hasCompletedOnboarding,
  });

  if (entryView === 'RESTORING') {
    return (
      <SafeAreaView style={styles.restoringRoot} edges={['top', 'bottom', 'left', 'right']}>
        <ActivityIndicator size="large" color={COLORS.citizenCrimson} />
        <Text style={styles.restoringText}>Đang kiểm tra phiên đăng nhập...</Text>
      </SafeAreaView>
    );
  }

  if (entryView === 'ROLE_GATEWAY') {
    return (
      <MobileRoleGatewayScreen
        onSelectCitizen={() => setSelectedRole('CITIZEN')}
        onSelectOfficer={() => setSelectedRole('OFFICER')}
      />
    );
  }

  if (entryView === 'OFFICER_LOGIN' || entryView === 'OFFICER_WORKSPACE') {
    const isLockedToOfficer = entryView === 'OFFICER_WORKSPACE';
    return (
      <SafeAreaView style={styles.officerModalRoot} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.officerModalHeader}>
          {isLockedToOfficer ? (
            <View style={styles.officerHeaderTitleWrap}>
              <Text style={styles.officerModalTitle} numberOfLines={1}>
                Bàn Cán Bộ • Chế độ công vụ
              </Text>
              <Text style={styles.officerHeaderSub} numberOfLines={1}>
                Đăng xuất nếu muốn chuyển sang Người dân
              </Text>
            </View>
          ) : (
            <View style={styles.officerHeaderLeft}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Quay lại màn hình chọn vai trò"
                onPress={() => setSelectedRole(null)}
                style={styles.officerBackBtn}
              >
                <ArrowLeft size={16} color={COLORS.onPrimary} />
                <Text style={styles.officerBackBtnText}>Đổi vai trò</Text>
              </Pressable>
              <Text style={styles.officerModalTitle} numberOfLines={1}>
                Đăng nhập Cán bộ
              </Text>
            </View>
          )}
          {isLockedToOfficer ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đăng xuất phiên Cán bộ"
              onPress={() => {
                setPendingAlertClusterCode(null);
                void unregisterOfficerIncidentPushSubscription().finally(() => {
                  void logoutOfficer().finally(() => setSelectedRole(null));
                });
              }}
              style={styles.officerLogoutTopBtn}
            >
              <LogOut size={15} color={COLORS.onPrimary} />
              <Text style={styles.officerLogoutTopText}>Đăng xuất</Text>
            </Pressable>
          ) : null}
        </View>
        <OfficerMobileAuditScreen
          onLoggedOut={() => {
            setPendingAlertClusterCode(null);
            setSelectedRole(null);
          }}
          pendingAlertClusterCode={pendingAlertClusterCode}
          onPendingAlertHandled={() => setPendingAlertClusterCode(null)}
        />
      </SafeAreaView>
    );
  }

  if (entryView === 'CITIZEN_ONBOARDING') {
    return <OnboardingWardScreen onBackToRoleGateway={() => setSelectedRole(null)} />;
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <PersistentCivicHeader
        onOpenWardSelector={() => setWardModalVisible(true)}
        onOpenOfficerDesk={() => setSelectedRole(null)}
      />
      <View style={styles.navigatorWrap}>
        <NavigationContainer>
          <BottomTabNavigator />
        </NavigationContainer>
      </View>
      <WardSelectorModal
        visible={wardModalVisible}
        onClose={() => setWardModalVisible(false)}
      />
    </SafeAreaView>
  );
};

export default function App() {
  const [webPreset, setWebPreset] = useState<WebPhonePresetKey>('iphone');

  const appTree = (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AccessibilityProvider>
          <WardProvider>
            <OfficerAuthProvider>
              <StatusBar style="light" />
              <AppShell />
            </OfficerAuthProvider>
          </WardProvider>
        </AccessibilityProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );

  if (Platform.OS === 'web') {
    const activePreset =
      WEB_PHONE_PRESETS.find((p) => p.key === webPreset) || WEB_PHONE_PRESETS[2];
    const isFull = activePreset.key === 'full';

    return (
      <View style={styles.webViewport}>
        <View style={styles.webToolbar}>
          {WEB_PHONE_PRESETS.map((preset) => {
            const active = preset.key === webPreset;
            return (
              <Pressable
                key={preset.key}
                onPress={() => setWebPreset(preset.key)}
                style={[styles.presetBtn, active && styles.presetBtnActive]}
              >
                <Text
                  style={[styles.presetBtnText, active && styles.presetBtnTextActive]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View
          style={[
            styles.webPhoneFrame,
            isFull
              ? styles.webPhoneFrameFull
              : {
                  maxWidth: activePreset.width,
                  maxHeight: activePreset.height,
                },
          ]}
        >
          {appTree}
        </View>
      </View>
    );
  }

  return appTree;
}

const styles = StyleSheet.create({
  webViewport: {
    flex: 1,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: SPACING.sm,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  webToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  presetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  presetBtnActive: {
    backgroundColor: COLORS.citizenCrimson,
    borderColor: COLORS.citizenGoldBorder,
  },
  presetBtnText: {
    color: '#CBD5E1',
    fontSize: 11.5,
    fontWeight: '700',
  },
  presetBtnTextActive: {
    color: '#FFFFFF',
  },
  webPhoneFrame: {
    flex: 1,
    width: '100%',
    backgroundColor: COLORS.citizenSurface,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#334155',
  },
  webPhoneFrameFull: {
    maxWidth: '100%',
    maxHeight: '100%',
    borderRadius: 0,
    borderWidth: 0,
  },
  root: {
    flex: 1,
    backgroundColor: COLORS.citizenCrimson,
  },
  navigatorWrap: {
    flex: 1,
    backgroundColor: COLORS.citizenSurface,
  },
  officerModalRoot: {
    flex: 1,
    backgroundColor: '#8F0A1B',
  },
  restoringRoot: {
    flex: 1,
    backgroundColor: COLORS.citizenSurface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  restoringText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  officerModalHeader: {
    minHeight: 54,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    backgroundColor: '#8F0A1B',
    borderBottomWidth: 2,
    borderBottomColor: '#D4A017',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  officerHeaderTitleWrap: {
    flex: 1,
  },
  officerHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  officerHeaderSub: {
    color: '#FDE68A',
    fontSize: 11,
    fontWeight: '600',
  },
  officerModalTitle: {
    color: COLORS.onPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  officerBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  officerBackBtnText: {
    color: COLORS.onPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  officerLogoutTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(0,0,0,0.26)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  officerLogoutTopText: {
    color: COLORS.onPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
});

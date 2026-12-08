/**
 * SmartWard AI Mobile — Thanh Điều hướng 3 Chức Năng Chính (BottomTabNavigator)
 * 1. 40 TTHC           (LegalRagChatScreen)
 * 2. Báo cáo sự cố     (FieldIncidentReportScreen)
 * 3. Kiểm tra tờ khai  (SmartFormPrecheckScreen)
 * Tối ưu rộng thoáng cho mọi kích cỡ điện thoại (320px -> 430px+) & SafeArea.
 */

import React from 'react';
import { Platform } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  BookOpen,
  FileCheck2,
  FolderCheck,
  MapPin,
  PhoneCall,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAccessibility } from '../context/AccessibilityContext';
import { DossierAndQrPassScreen } from '../screens/DossierAndQrPassScreen';
import { EmergencyHelpScreen } from '../screens/EmergencyHelpScreen';
import { FieldIncidentReportScreen } from '../screens/FieldIncidentReportScreen';
import { LegalRagChatScreen } from '../screens/LegalRagChatScreen';
import { SmartFormPrecheckScreen } from '../screens/SmartFormPrecheckScreen';
import { useResponsivePhone } from '../theme/responsive';
import { COLORS, TOUCH_TARGETS } from '../theme/tokens';
import type { CoreFormType, IncidentCategory } from '../types/api.types';

export interface InitialFormDraft {
  fullName?: string;
  citizenCccd?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  phoneNumber?: string;
}

export type RootTabParamList = {
  LegalRagTab: undefined;
  IncidentTab:
    | {
        initialCategory?: IncidentCategory;
        fromEmergency?: boolean;
        initialLat?: number;
        initialLon?: number;
      }
    | undefined;
  SmartFormTab: { initialFormType?: CoreFormType; initialDraft?: InitialFormDraft } | undefined;
  MyDossiersTab:
    | {
        prefillDossierCode?: string;
        prefillLast4Cccd?: string;
        autoTrack?: boolean;
      }
    | undefined;
  EmergencyTab:
    | {
        initialLat?: number;
        initialLon?: number;
        fromTrafficReport?: boolean;
      }
    | undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

export const BottomTabNavigator: React.FC = () => {
  const { stopSpeaking, fontScaleMode } = useAccessibility();
  const responsive = useResponsivePhone(fontScaleMode);
  const insets = useSafeAreaInsets();

  const bottomInset = Math.max(insets.bottom, 6);

  return (
    <Tab.Navigator
      initialRouteName="LegalRagTab"
      screenListeners={{
        tabPress: () => {
          stopSpeaking();
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: Platform.OS === 'android',
        tabBarActiveTintColor: COLORS.citizenCrimson,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarAllowFontScaling: false,
        tabBarStyle: {
          height: TOUCH_TARGETS.bottomTabBarHeight + Math.max(0, insets.bottom - 4),
          backgroundColor: COLORS.card,
          borderTopWidth: 1,
          borderTopColor: COLORS.borderSubtle,
          paddingBottom: bottomInset,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: responsive.isTinyPhone ? 9.5 : 10.5,
          fontWeight: '700',
        },
      }}
    >
      <Tab.Screen
        name="LegalRagTab"
        component={LegalRagChatScreen}
        options={{
          title: 'Làm giấy tờ',
          tabBarIcon: ({ color }) => <BookOpen size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="SmartFormTab"
        component={SmartFormPrecheckScreen}
        options={{
          title: 'Tờ khai',
          tabBarIcon: ({ color }) => <FileCheck2 size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="MyDossiersTab"
        component={DossierAndQrPassScreen}
        options={{
          title: 'Hồ sơ của tôi',
          tabBarIcon: ({ color }) => <FolderCheck size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="IncidentTab"
        component={FieldIncidentReportScreen}
        options={{
          title: 'Phản ánh',
          tabBarIcon: ({ color }) => <MapPin size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="EmergencyTab"
        component={EmergencyHelpScreen}
        options={{
          title: 'Khẩn cấp',
          tabBarActiveTintColor: '#DC2626',
          tabBarIcon: ({ color }) => <PhoneCall size={20} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
};

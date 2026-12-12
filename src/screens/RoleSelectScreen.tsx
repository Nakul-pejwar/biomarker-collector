import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSession } from '../context/SessionContext';
import { clearOperatorSession } from '../services/authService';
import { saveDeviceRole } from '../services/deviceRoleService';
import { SHAPLY_COLORS } from '../theme/shaplyTheme';
import { DeviceRole, RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'RoleSelect'>;

export const RoleSelectScreen: React.FC<Props> = ({ navigation }) => {
  const { collectorId, logout } = useSession();

  const selectRole = async (role: DeviceRole) => {
    await saveDeviceRole(role);
    if (role === 'operator') {
      navigation.replace('OperatorDashboard');
    } else {
      navigation.replace('KioskQueue');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>HELLO {String(collectorId ?? 'OPERATOR').toUpperCase()}</Text>
      <Text style={styles.title}>Choose Device Mode</Text>
      <Text style={styles.subtitle}>
        Select how this phone will operate in your two-device collection station.
      </Text>

      <TouchableOpacity
        style={[styles.card, styles.operatorCard]}
        activeOpacity={0.85}
        onPress={() => void selectRole('operator')}
      >
        <View style={styles.cardTopRow}>
          <Text style={styles.cardTagViolet}>PHONE 1 • HANDHELD</Text>
          <View style={styles.pillBadge}>
            <Text style={styles.pillBadgeText}>Control</Text>
          </View>
        </View>
        <Text style={styles.cardTitle}>Operator Console</Text>
        <Text style={styles.cardDesc}>
          Register clients, trigger captures remotely, and monitor live step-by-step
          progress.
        </Text>
        <View style={styles.cardCta}>
          <Text style={styles.cardCtaText}>Launch Operator Console</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.card, styles.kioskCard]}
        activeOpacity={0.85}
        onPress={() => void selectRole('kiosk')}
      >
        <View style={styles.cardTopRow}>
          <Text style={styles.cardTagOrange}>PHONE 2 • MOUNTED STAND</Text>
          <View style={styles.onlinePill}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineText}>hands-free</Text>
          </View>
        </View>
        <Text style={styles.cardTitle}>Capture Kiosk Stand</Text>
        <Text style={styles.cardDesc}>
          Displays the waiting queue and automatically captures 8 fingers, 2 thumbs,
          tongue, and voice.
        </Text>
        <View style={styles.cardCtaOutline}>
          <Text style={styles.cardCtaOutlineText}>Launch Kiosk Stand</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.legacyBtn}
        onPress={() => {
          void clearOperatorSession().then(() => {
            logout();
            navigation.replace('Auth');
          });
        }}
      >
        <Text style={styles.legacyText}>Sign Out</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.legacyBtn}
        onPress={() => navigation.replace('HomeDashboard')}
      >
        <Text style={styles.legacyText}>Switch to Single-Device Mode</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SHAPLY_COLORS.bg,
    padding: 20,
    justifyContent: 'center',
  },
  eyebrow: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  title: {
    color: SHAPLY_COLORS.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 6,
  },
  subtitle: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 14,
    marginBottom: 22,
    lineHeight: 20,
  },
  card: {
    backgroundColor: SHAPLY_COLORS.surface,
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1.5,
  },
  operatorCard: {
    borderColor: SHAPLY_COLORS.coralBorder,
  },
  kioskCard: {
    borderColor: SHAPLY_COLORS.border,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTagViolet: {
    color: SHAPLY_COLORS.violet,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  cardTagOrange: {
    color: SHAPLY_COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  pillBadge: {
    backgroundColor: SHAPLY_COLORS.violetBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pillBadgeText: {
    color: SHAPLY_COLORS.violet,
    fontSize: 11,
    fontWeight: '700',
  },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SHAPLY_COLORS.greenBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 5,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: SHAPLY_COLORS.green,
  },
  onlineText: {
    color: SHAPLY_COLORS.green,
    fontSize: 11,
    fontWeight: '700',
  },
  cardTitle: {
    color: SHAPLY_COLORS.textPrimary,
    fontSize: 21,
    fontWeight: '800',
    marginBottom: 6,
  },
  cardDesc: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  cardCta: {
    backgroundColor: SHAPLY_COLORS.primary,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  cardCtaText: {
    color: SHAPLY_COLORS.primaryText,
    fontSize: 15,
    fontWeight: '800',
  },
  cardCtaOutline: {
    backgroundColor: SHAPLY_COLORS.surfaceElevated,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
  },
  cardCtaOutlineText: {
    color: SHAPLY_COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  legacyBtn: {
    marginTop: 6,
    alignItems: 'center',
    paddingVertical: 10,
  },
  legacyText: {
    color: SHAPLY_COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});

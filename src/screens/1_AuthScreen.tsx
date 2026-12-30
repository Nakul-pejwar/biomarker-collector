import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSession } from '../context/SessionContext';
import {
  getSavedOperatorSession,
  saveOperatorSession,
  verifyOperatorCredentials,
} from '../services/authService';
import { getSavedDeviceRole } from '../services/deviceRoleService';
import { SHAPLY_COLORS } from '../theme/shaplyTheme';
import { RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;

export const AuthScreen: React.FC<Props> = ({ navigation }) => {
  const { login } = useSession();
  const [operatorId, setOperatorId] = useState('');
  const [pin, setPin] = useState('');
  const [acceptedProtocol, setAcceptedProtocol] = useState(true);
  const [checkingSession, setCheckingSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const routeAfterLogin = async () => {
    const savedRole = await getSavedDeviceRole();
    if (savedRole === 'operator') {
      navigation.replace('OperatorDashboard');
    } else if (savedRole === 'kiosk') {
      navigation.replace('KioskQueue');
    } else {
      navigation.replace('RoleSelect');
    }
  };

  useEffect(() => {
    void (async () => {
      try {
        const savedOp = await getSavedOperatorSession();
        if (savedOp) {
          login(savedOp);
          await routeAfterLogin();
          return;
        }
      } finally {
        setCheckingSession(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canSignIn =
    operatorId.trim().length >= 3 &&
    /^\d{6}$/.test(pin.trim()) &&
    acceptedProtocol &&
    !submitting;

  const handleSignIn = async () => {
    if (!canSignIn) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const result = await verifyOperatorCredentials(operatorId, pin);
      if (!result.ok || !result.operator) {
        setErrorMsg(result.error ?? 'Invalid Operator ID or Access PIN.');
        return;
      }

      await saveOperatorSession(result.operator.operator_id);
      login(result.operator.operator_id);
      await routeAfterLogin();
    } finally {
      setSubmitting(false);
    }
  };

  if (checkingSession) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={SHAPLY_COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Image source={require('../../assets/icon.png')} style={styles.logo} />
      <Text style={styles.badge}>COLLECTO</Text>
      <Text style={styles.title}>Operator Sign In</Text>
      <Text style={styles.subtitle}>
        Authorized operators only. Enter your assigned Operator ID and 6-digit Access PIN.
      </Text>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      <Text style={styles.label}>Operator ID *</Text>
      <TextInput
        style={styles.input}
        value={operatorId}
        onChangeText={(text) => {
          setOperatorId(text);
          setErrorMsg(null);
        }}
        placeholder="e.g. operator_01"
        placeholderTextColor={SHAPLY_COLORS.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
      />

      <Text style={styles.label}>6-Digit Access PIN *</Text>
      <TextInput
        style={styles.input}
        value={pin}
        onChangeText={(text) => {
          setPin(text.replace(/[^0-9]/g, '').slice(0, 6));
          setErrorMsg(null);
        }}
        placeholder="••••••"
        placeholderTextColor={SHAPLY_COLORS.textMuted}
        secureTextEntry
        keyboardType="number-pad"
        maxLength={6}
      />

      <View style={styles.switchRow}>
        <Switch
          value={acceptedProtocol}
          onValueChange={setAcceptedProtocol}
          trackColor={{ false: SHAPLY_COLORS.border, true: SHAPLY_COLORS.green }}
        />
        <Text style={styles.switchText}>
          I confirm standardized capture protocol &amp; participant consent rules.
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.primaryBtn, !canSignIn && styles.disabledBtn]}
        disabled={!canSignIn}
        onPress={() => void handleSignIn()}
      >
        <Text style={styles.btnText}>
          {submitting ? 'Verifying...' : 'Sign In'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    backgroundColor: SHAPLY_COLORS.bg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: SHAPLY_COLORS.bg,
    padding: 24,
    justifyContent: 'center',
  },
  logo: {
    width: 78,
    height: 78,
    borderRadius: 20,
    marginBottom: 14,
  },
  badge: {
    color: SHAPLY_COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 8,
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
  errorBox: {
    backgroundColor: SHAPLY_COLORS.dangerBg,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.danger,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    color: '#FECACA',
    fontSize: 13,
    fontWeight: '700',
  },
  label: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: SHAPLY_COLORS.surface,
    color: SHAPLY_COLORS.textPrimary,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 18,
    marginBottom: 24,
  },
  switchText: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
  primaryBtn: {
    backgroundColor: SHAPLY_COLORS.primary,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  disabledBtn: {
    opacity: 0.45,
  },
  btnText: {
    color: SHAPLY_COLORS.primaryText,
    fontWeight: '800',
    fontSize: 16,
  },
});

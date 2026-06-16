import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const STORAGE_KEY = '@TapeCalc:history';

type TapeEntry = {
  id: string;
  expression: string;
  result: string;
};

const lightColors = {
  bg: '#F5F0EB',
  displayBg: '#FFFFFF',
  displayText: '#1A1A1A',
  displaySub: '#8A8A8A',
  tapeBg: 'rgba(255,255,255,0.6)',
  tapeText: '#6B6B6B',
  tapeSeparator: 'rgba(0,0,0,0.06)',
  numBtn: '#FFFFFF',
  numBtnText: '#1A1A1A',
  opBtn: '#E8E2DA',
  opBtnText: '#8B4513',
  eqBtn: '#8B4513',
  eqBtnText: '#FFFFFF',
  fnBtn: '#D4CEC6',
  fnBtnText: '#6B6B6B',
  accent: '#8B4513',
  accentGlow: 'rgba(139,69,19,0.1)',
  shadow: '#8B4513',
} as const;

const darkColors = {
  bg: '#1A1A1A',
  displayBg: '#222222',
  displayText: '#F0F0F0',
  displaySub: '#8A8A8A',
  tapeBg: 'rgba(255,255,255,0.04)',
  tapeText: '#8A8A8A',
  tapeSeparator: 'rgba(255,255,255,0.06)',
  numBtn: '#2A2A2A',
  numBtnText: '#F0F0F0',
  opBtn: '#3A352E',
  opBtnText: '#D4A373',
  eqBtn: '#D4A373',
  eqBtnText: '#1A1A1A',
  fnBtn: '#2A2A2A',
  fnBtnText: '#8A8A8A',
  accent: '#D4A373',
  accentGlow: 'rgba(212,163,115,0.15)',
  shadow: '#000000',
} as const;

function formatNumber(n: number): string {
  if (Number.isInteger(n)) return n.toString();
  const s = n.toFixed(10).replace(/\.?0+$/, '');
  if (s.length > 14) return n.toExponential(4);
  return s;
}

function CalcButton({
  label,
  onPress,
  color,
  bgColor,
  span,
  haptic,
  size,
}: {
  label: string | React.ReactNode;
  onPress: () => void;
  color: string;
  bgColor: string;
  span?: number;
  haptic?: boolean;
  size?: 'small' | 'normal';
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[animatedStyle, { flex: span || 1 }]}>
      <Pressable
        onPress={() => {
          if (haptic !== false) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPress();
        }}
        onPressIn={() => { scale.value = withSpring(0.93, { damping: 14, stiffness: 250 }); }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 14, stiffness: 250 }); }}
        style={{
          backgroundColor: bgColor,
          borderRadius: 16,
          paddingVertical: size === 'small' ? 14 : 20,
          marginHorizontal: 4,
          marginVertical: 4,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 4,
        }}
      >
        {typeof label === 'string' ? (
          <Text
            style={{
              color,
              fontSize: size === 'small' ? 16 : 24,
              fontWeight: '700',
              fontVariant: ['tabular-nums'] as any,
            }}
          >
            {label}
          </Text>
        ) : (
          label
        )}
      </Pressable>
    </Animated.View>
  );
}

export default function HomeScreen() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const colors = useMemo(() => (isDark ? darkColors : lightColors), [isDark]);

  const [display, setDisplay] = useState('0');
  const [subDisplay, setSubDisplay] = useState('');
  const [prevValue, setPrevValue] = useState<number | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  const [newNumber, setNewNumber] = useState(true);
  const [tape, setTape] = useState<TapeEntry[]>([]);
  const tapeRef = useRef<FlatList>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored) setTape(JSON.parse(stored));
    });
  }, []);

  const persistTape = useCallback(async (updated: TapeEntry[]) => {
    setTape(updated);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }, []);

  const addTapeEntry = useCallback(
    (expr: string, result: string) => {
      const entry: TapeEntry = { id: Date.now().toString(), expression: expr, result };
      persistTape([entry, ...tape]);
      setTimeout(() => tapeRef.current?.scrollToOffset({ offset: 0, animated: true }), 100);
    },
    [tape, persistTape]
  );

  const clearAll = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDisplay('0');
    setSubDisplay('');
    setPrevValue(null);
    setOperation(null);
    setNewNumber(true);
  };

  const clearEntry = () => {
    setDisplay('0');
    setNewNumber(true);
  };

  const inputDigit = (digit: string) => {
    if (newNumber) {
      setDisplay(digit);
      setNewNumber(false);
    } else {
      const current = display.replace(/,/g, '');
      if (current.length >= 14) return;
      const next = current === '0' ? digit : current + digit;
      setDisplay(next);
    }
  };

  const inputDecimal = () => {
    if (newNumber) {
      setDisplay('0.');
      setNewNumber(false);
      return;
    }
    if (!display.includes('.')) {
      setDisplay(display + '.');
    }
  };

  const backspace = () => {
    if (newNumber) return;
    if (display.length <= 1 || (display.length === 2 && display.startsWith('-'))) {
      setDisplay('0');
      setNewNumber(true);
      return;
    }
    setDisplay(display.slice(0, -1));
  };

  const evaluate = (a: number, op: string, b: number): number => {
    switch (op) {
      case '+': return a + b;
      case '-': return a - b;
      case '×': return a * b;
      case '÷': return b !== 0 ? a / b : NaN;
      default: return b;
    }
  };

  const handleOperator = (op: string) => {
    const current = parseFloat(display);
    if (operation && !newNumber) {
      const result = evaluate(prevValue!, operation, current);
      if (!isFinite(result) || isNaN(result)) {
        setDisplay('Error');
        setNewNumber(true);
        setOperation(null);
        setPrevValue(null);
        setSubDisplay('');
        return;
      }
      const formatted = formatNumber(result);
      addTapeEntry(
        `${formatNumber(prevValue!)} ${operation} ${formatNumber(current)}`,
        `= ${formatted}`
      );
      setDisplay(formatted);
      setPrevValue(result);
    } else {
      setPrevValue(current);
    }
    setSubDisplay(`${formatNumber(prevValue ?? current)} ${op}`);
    setOperation(op);
    setNewNumber(true);
  };

  const handleEquals = () => {
    if (!operation) return;
    const current = parseFloat(display);
    const result = evaluate(prevValue!, operation, current);
    if (!isFinite(result) || isNaN(result)) {
      setDisplay('Error');
      setNewNumber(true);
      setOperation(null);
      setPrevValue(null);
      setSubDisplay('');
      return;
    }
    const formatted = formatNumber(result);
    addTapeEntry(
      `${formatNumber(prevValue!)} ${operation} ${formatNumber(current)}`,
      `= ${formatted}`
    );
    setDisplay(formatted);
    setSubDisplay('');
    setPrevValue(result);
    setOperation(null);
    setNewNumber(true);
  };

  const handleNegate = () => {
    if (display !== '0') {
      setDisplay(display.startsWith('-') ? display.slice(1) : '-' + display);
    }
  };

  const clearTape = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    persistTape([]);
  };

  const s = useMemo(
    () => ({
      container: { flex: 1, backgroundColor: colors.bg } as const,
      displayArea: {
        backgroundColor: colors.displayBg,
        paddingHorizontal: 24,
        paddingTop: 16,
        paddingBottom: 12,
        borderTopLeftRadius: 0,
        borderTopRightRadius: 0,
        ...Platform.select({
          ios: {
            shadowColor: colors.shadow,
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: isDark ? 0.3 : 0.08,
            shadowRadius: 16,
          },
          android: { elevation: 4 },
        }),
      } as const,
      subDisplay: {
        fontSize: 16,
        color: colors.displaySub,
        fontWeight: '500',
        fontVariant: ['tabular-nums'] as any,
        height: 22,
      } as const,
      mainDisplay: {
        fontSize: 42,
        color: colors.displayText,
        fontWeight: '300',
        fontVariant: ['tabular-nums'] as any,
        letterSpacing: -1,
      } as const,
      tapeContainer: {
        flex: 1,
        backgroundColor: colors.tapeBg,
      } as const,
      headerSection: {
        backgroundColor: colors.bg,
        paddingTop: 12,
        paddingBottom: 8,
        paddingHorizontal: 24,
      } as const,
      headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' } as const,
      headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 } as const,
      headerTitle: { fontSize: 22, fontWeight: '800', color: colors.accent, letterSpacing: -0.3 } as const,
      headerSub: { fontSize: 11, color: colors.tapeText, fontWeight: '600' } as const,
      tapeEntry: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 6,
        paddingHorizontal: 24,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.tapeSeparator,
      } as const,
      tapeExpr: { fontSize: 14, color: colors.tapeText, fontVariant: ['tabular-nums'] as any } as const,
      tapeResult: { fontSize: 14, color: colors.accent, fontWeight: '600', fontVariant: ['tabular-nums'] as any } as const,
      keypad: {
        paddingHorizontal: 8,
        paddingTop: 8,
        paddingBottom: Platform.OS === 'ios' ? 20 : 12,
        backgroundColor: colors.bg,
      } as const,
      keypadRow: { flexDirection: 'row', marginBottom: 0 } as const,
    }),
    [colors, isDark]
  );

  const renderTapeItem = ({ item }: { item: TapeEntry }) => (
    <View style={s.tapeEntry}>
      <Text style={s.tapeExpr}>{item.expression}</Text>
      <Text style={s.tapeResult}>{item.result}</Text>
    </View>
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />

        <View style={s.headerSection}>
          <View style={s.headerRow}>
            <View style={s.headerLeft}>
              <MaterialCommunityIcons name="calculator" size={20} color={colors.accent} />
              <Text style={s.headerTitle}>TapeCalc</Text>
            </View>
            {tape.length > 0 && (
              <Pressable onPress={clearTape} hitSlop={8}>
                <MaterialCommunityIcons name="delete-sweep-outline" size={20} color={colors.tapeText} />
              </Pressable>
            )}
          </View>
        </View>

        <View style={s.displayArea}>
          <Text style={s.subDisplay}>{subDisplay}</Text>
          <Text style={s.mainDisplay} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
            {display}
          </Text>
        </View>

        <View style={s.tapeContainer}>
          {tape.length > 0 ? (
            <FlatList
              ref={tapeRef}
              data={tape}
              keyExtractor={(item) => item.id}
              renderItem={renderTapeItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 8 }}
            />
          ) : (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', opacity: 0.4 }}>
              <MaterialCommunityIcons name="receipt-text-outline" size={40} color={colors.tapeText} />
              <Text style={{ color: colors.tapeText, fontSize: 14, marginTop: 8, fontWeight: '500' }}>
                Paper tape empty
              </Text>
            </View>
          )}
        </View>

        <View style={s.keypad}>
          <View style={s.keypadRow}>
            <CalcButton label="AC" onPress={clearAll} color={colors.fnBtnText} bgColor={colors.fnBtn} />
            <CalcButton label="C" onPress={clearEntry} color={colors.fnBtnText} bgColor={colors.fnBtn} />
            <CalcButton label="⌫" onPress={backspace} color={colors.fnBtnText} bgColor={colors.fnBtn} />
            <CalcButton label="÷" onPress={() => handleOperator('÷')} color={colors.opBtnText} bgColor={colors.opBtn} />
          </View>
          <View style={s.keypadRow}>
            <CalcButton label="7" onPress={() => inputDigit('7')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="8" onPress={() => inputDigit('8')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="9" onPress={() => inputDigit('9')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="×" onPress={() => handleOperator('×')} color={colors.opBtnText} bgColor={colors.opBtn} />
          </View>
          <View style={s.keypadRow}>
            <CalcButton label="4" onPress={() => inputDigit('4')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="5" onPress={() => inputDigit('5')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="6" onPress={() => inputDigit('6')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="−" onPress={() => handleOperator('-')} color={colors.opBtnText} bgColor={colors.opBtn} />
          </View>
          <View style={s.keypadRow}>
            <CalcButton label="1" onPress={() => inputDigit('1')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="2" onPress={() => inputDigit('2')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="3" onPress={() => inputDigit('3')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="+" onPress={() => handleOperator('+')} color={colors.opBtnText} bgColor={colors.opBtn} />
          </View>
          <View style={s.keypadRow}>
            <CalcButton
              label="±"
              onPress={handleNegate}
              color={colors.fnBtnText}
              bgColor={colors.fnBtn}
            />
            <CalcButton label="0" onPress={() => inputDigit('0')} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="." onPress={inputDecimal} color={colors.numBtnText} bgColor={colors.numBtn} />
            <CalcButton label="=" onPress={handleEquals} color={colors.eqBtnText} bgColor={colors.eqBtn} />
          </View>
        </View>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

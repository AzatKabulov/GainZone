import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Fragment, useEffect, type ComponentProps, type ReactNode, type Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';
import { CALM } from '@/lib/motion';
import { alpha, fonts, useTheme } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/* ───────────────────────────── Text ───────────────────────────── */

type Variant =
  | 'hero'
  | 'display'
  | 'h1'
  | 'h2'
  | 'title'
  | 'body'
  | 'small'
  | 'label'
  | 'mono';

const VARIANTS: Record<Variant, TextStyle> = {
  hero: { fontFamily: fonts.display, fontSize: 62, lineHeight: 60, letterSpacing: 0.5 },
  display: { fontFamily: fonts.display, fontSize: 42, lineHeight: 42, letterSpacing: 0.5 },
  h1: { fontFamily: fonts.display, fontSize: 32, lineHeight: 33, letterSpacing: 0.6 },
  h2: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 0.8 },
  title: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.mono, fontSize: 10.5, lineHeight: 14, letterSpacing: 1.6 },
  mono: { fontFamily: fonts.mono, fontSize: 12.5, lineHeight: 17, letterSpacing: 0.4 },
};

const EMOJI = /((?:[\u{1F000}-\u{1FAFF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]\u{FE0F}?\u{200D}?)+)/u;

/**
 * The display font's lines leave little room above its capitals (0.7 em), so a full-size emoji in a
 * name gets its top cut off. This draws emoji at the height of the capitals instead.
 */
export function fitEmoji(children: ReactNode, fontSize: number): ReactNode {
  if (Array.isArray(children)) return children.map((child, i) => <Fragment key={i}>{fitEmoji(child, fontSize)}</Fragment>);
  if (typeof children !== 'string') return children;
  const parts = children.split(EMOJI);
  if (parts.length === 1) return children;
  // the captured emoji are the odd pieces
  return parts.map((part, i) => (i % 2 ? <Text key={i} style={{ fontSize: Math.round(fontSize * 0.7) }}>{part}</Text> : part));
}

const CYRILLIC = /[\u0400-\u04FF]/;
const isCyrillic = (n: ReactNode): boolean => (typeof n === 'string' ? CYRILLIC.test(n) : Array.isArray(n) && n.some(isCyrillic));

/** For display text that may be Russian: the font that has those letters, at the same height of the capitals. */
export function displayFont(text: ReactNode, fontSize: number): TextStyle | null {
  if (!isCyrillic(text)) return null;
  // the line is taller, so the marks on Й and Ё are not cut off
  return { fontFamily: fonts.displayRu, fontSize: Math.round(fontSize * 0.86), lineHeight: Math.round(fontSize * 1.2), letterSpacing: 0.2 };
}

export function Txt({
  variant = 'body',
  color,
  size,
  style,
  children,
  ...rest
}: TextProps & { variant?: Variant; color?: string; size?: number }) {
  const { c } = useTheme();
  const base = VARIANTS[variant];
  const dim = variant === 'label';
  const sized = size ? { fontSize: size, lineHeight: Math.round(size * (base.fontFamily === fonts.display ? 1 : 1.35)) } : null;
  const fontSize = base.fontFamily === fonts.display ? (StyleSheet.flatten([base, sized, style])?.fontSize ?? 24) : 0;
  return (
    <Text {...rest} style={[base, { color: color ?? (dim ? c.textDim : c.text) }, sized, style, fontSize ? displayFont(children, fontSize) : null]}>
      {fontSize ? fitEmoji(children, fontSize) : children}
    </Text>
  );
}

/* ─────────────────────────── Pressable ─────────────────────────── */

const APressable = Animated.createAnimatedComponent(Pressable);

export function Press({
  scaleTo = 0.96,
  tapHaptic = false,
  onPress,
  style,
  children,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  scaleTo?: number;
  tapHaptic?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APressable
      {...rest}
      onPressIn={(e) => {
        s.set(withTiming(scaleTo, { duration: 90 }));
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withTiming(1, CALM));
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (tapHaptic) haptic.tap();
        onPress?.(e);
      }}
      style={[style, a]}
    >
      {children}
    </APressable>
  );
}

/* ──────────────────────────── Button ──────────────────────────── */

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  small,
  style,
  color,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'outline' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  color?: string;
}) {
  const { c, accent, onAccent } = useTheme();
  const fill = color ?? accent;
  const fg =
    variant === 'primary'
      ? onAccent
      : variant === 'danger'
        ? c.danger
        : variant === 'ghost'
          ? c.textDim
          : c.text;
  return (
    <Press
      disabled={disabled}
      tapHaptic
      onPress={onPress}
      style={[
        {
          height: small ? 40 : 54,
          paddingHorizontal: small ? 14 : 20,
          borderRadius: small ? 14 : 18,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.4 : 1,
        },
        variant === 'primary' && { backgroundColor: fill },
        variant === 'outline' && { borderWidth: 1, borderColor: c.borderStrong },
        variant === 'danger' && { borderWidth: 1, borderColor: alpha(c.danger, 0.35) },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text
        style={[
          {
            fontFamily: fonts.display,
            fontSize: small ? 17 : 21,
            letterSpacing: 1.4,
            color: fg,
            marginTop: 2,
          },
          displayFont(label, small ? 17 : 21),
        ]}
      >
        {label}
      </Text>
    </Press>
  );
}

/* ───────────────────────────── Card ───────────────────────────── */

export function Card({ style, children, ...rest }: ViewProps) {
  const { c } = useTheme();
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: c.surface,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: c.border,
          padding: 16,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/* ───────────────────────────── Chip ───────────────────────────── */

export function Chip({
  label,
  active,
  onPress,
  color,
  icon,
  style,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  /** Tinted style in this colour instead of the solid accent. */
  color?: string;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const { c, accent, onAccent } = useTheme();
  const tint = color;
  const bg = active ? (tint ? alpha(tint, 0.16) : accent) : c.surface2;
  const border = active ? (tint ?? accent) : c.border;
  const fg = active ? (tint ?? onAccent) : c.textDim;
  return (
    <Press
      tapHaptic
      onPress={onPress}
      style={[
        {
          height: 34,
          paddingHorizontal: 13,
          borderRadius: 17,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: bg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={13} color={fg} /> : null}
      <Text style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.2, color: fg }}>
        {label}
      </Text>
    </Press>
  );
}

/* ─────────────────────────── IconButton ─────────────────────────── */

export function IconBtn({
  icon,
  onPress,
  accentFill,
  size = 40,
  color,
  style,
  disabled,
  accessibilityLabel,
}: {
  icon: IconName;
  onPress?: () => void;
  accentFill?: boolean;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { c, accent, onAccent } = useTheme();
  return (
    <Press
      tapHaptic
      scaleTo={0.9}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          opacity: disabled ? 0.35 : 1,
          width: size,
          height: size,
          borderRadius: size * 0.36,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: accentFill ? accent : c.surface2,
          borderWidth: accentFill ? 0 : 1,
          borderColor: c.border,
        },
        style,
      ]}
    >
      <Ionicons
        name={icon}
        size={size * 0.5}
        color={color ?? (accentFill ? onAccent : c.text)}
      />
    </Press>
  );
}

/* ─────────────────────────── Section header ─────────────────────────── */

export function Section({
  label,
  count,
  action,
  onAction,
  style,
}: {
  label: string;
  count?: number | string;
  action?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { c, accent } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>
      <Txt variant="label" color={c.text}>
        {label}
      </Txt>
      {count !== undefined ? (
        <Txt variant="label" color={c.textFaint}>
          {String(count).padStart(2, '0')}
        </Txt>
      ) : null}
      <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
      {action ? (
        <Press onPress={onAction} tapHaptic hitSlop={10}>
          <Txt variant="label" color={accent}>
            {action}
          </Txt>
        </Press>
      ) : null}
    </View>
  );
}

/* ───────────────────────────── Input ───────────────────────────── */

export function Input({ style, ...rest }: TextInputProps & { ref?: Ref<TextInputInstance> }) {
  const { c, accent, isDark } = useTheme();
  return (
    <TextInput
      placeholderTextColor={c.textFaint}
      selectionColor={accent}
      keyboardAppearance={isDark ? 'dark' : 'light'}
      {...rest}
      style={[
        {
          backgroundColor: c.surface2,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: c.border,
          paddingHorizontal: 16,
          paddingVertical: 14,
          fontFamily: fonts.body,
          fontSize: 16,
          color: c.text,
        },
        style,
      ]}
    />
  );
}

/* ───────────────────────────── Toggle ───────────────────────────── */

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label?: string }) {
  const { c, accent } = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      accessibilityLabel={label}
      trackColor={{ true: accent, false: c.surface3 }}
      thumbColor="#FFFFFF"
      // iOS switches stick to the top of a row unless told otherwise
      style={{ alignSelf: 'center' }}
    />
  );
}

/* ───────────────────────────── Edge fade ───────────────────────────── */

/** Soft edge over a scrolling list, so content fades out under a header or button instead of being cut. */
export function EdgeFade({ edge, color, size = 22 }: { edge: 'top' | 'bottom'; color: string; size?: number }) {
  const clear = alpha(color, 0);
  return (
    <LinearGradient
      pointerEvents="none"
      colors={edge === 'top' ? [color, clear] : [clear, color]}
      style={{ position: 'absolute', left: 0, right: 0, height: size, ...(edge === 'top' ? { top: 0 } : { bottom: 0 }) }}
    />
  );
}

/* ─────────────────────────── Progress bar ─────────────────────────── */

export function ProgressBar({
  value,
  color,
  height = 6,
  track,
  style,
}: {
  value: number;
  color?: string;
  height?: number;
  track?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { c, accent } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(Math.max(0, Math.min(1, value)), { duration: 700 });
  }, [value, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View
      style={[
        {
          height,
          borderRadius: height / 2,
          backgroundColor: track ?? c.surface3,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View
        style={[{ height: '100%', borderRadius: height / 2, backgroundColor: color ?? accent }, a]}
      />
    </View>
  );
}

/* ───────────────────────────── Screen ───────────────────────────── */

/** Space to leave at the bottom of tab screens so content clears the floating tab bar. */
export const TAB_BAR_SPACE = 110;

export function Screen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }, style]}>{children}</View>
  );
}

/** Big title row used at the top of every tab. */
export function ScreenTitle({
  kicker,
  title,
  middle,
  right,
}: {
  kicker?: string;
  title: string;
  /** Shown right after the title (e.g. a progress ring). */
  middle?: ReactNode;
  right?: ReactNode;
}) {
  const { accent } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingTop: 10, marginBottom: 18 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 14 }}>
        <View style={{ flexShrink: 1 }}>
          {kicker ? (
            <Txt variant="label" numberOfLines={1}>
              {kicker}
            </Txt>
          ) : null}
          {/* next to four buttons on a narrow phone the title gets a little smaller instead of wrapping */}
          <Txt variant="display" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ marginTop: 6 }}>
            {title}
            <Text style={{ color: accent }}>.</Text>
          </Txt>
        </View>
        {middle}
      </View>
      {right ? <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>{right}</View> : null}
    </View>
  );
}

/* ───────────────────────────── Empty ───────────────────────────── */

export function Empty({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: IconName;
  title: string;
  text?: string;
  action?: string;
  onAction?: () => void;
}) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, gap: 10 }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={24} color={c.textFaint} />
      </View>
      <Txt variant="h2" style={{ marginTop: 6 }}>
        {title}
      </Txt>
      {text ? (
        <Txt variant="small" color={c.textDim} style={{ textAlign: 'center', maxWidth: 260 }}>
          {text}
        </Txt>
      ) : null}
      {action ? (
        <Button label={action} small variant="outline" onPress={onAction} style={{ marginTop: 8 }} />
      ) : null}
    </View>
  );
}

export const hairline = StyleSheet.hairlineWidth;

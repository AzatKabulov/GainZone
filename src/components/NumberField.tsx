import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, type TextInputInstance, type TextStyle, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { CALM } from '@/lib/motion';
import { fmtKg } from '@/lib/stats';
import { alpha, fonts, useTheme } from '@/theme';

const show = (v: number | null | undefined) => (v === null || v === undefined ? '' : fmtKg(v));

/**
 * A number you type (weight, reps, time…). There is no text cursor: the whole box lights up while you
 * edit and the old number is tinted until the first key, because typing replaces it.
 */
export function NumberField({
  value,
  onChange,
  unit,
  decimal = true,
  placeholder = '0',
  box,
  text: textStyle,
  accessoryID,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  /** written right after the number, e.g. "kg" */
  unit?: string;
  decimal?: boolean;
  placeholder?: string;
  /** size, corners and border of the box */
  box: ViewStyle;
  text?: TextStyle;
  accessoryID?: string;
}) {
  const { c, accent, isDark } = useTheme();
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState(show(value));
  const [focused, setFocused] = useState(false);
  /** the old number is selected: the next key replaces it */
  const [fresh, setFresh] = useState(false);

  // follow changes from outside (prefill, copy previous…), but never while typing
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setText(show(value));
  }, [value]);

  const glow = useSharedValue(0);
  useEffect(() => {
    glow.set(withTiming(focused ? 1 : 0, CALM));
  }, [focused, glow]);
  const lit = useAnimatedStyle(() => ({ opacity: glow.value }));

  const press = () => {
    if (!focused) return input.current?.focus();
    // a second tap selects the number again; without a cursor there is no position to pick inside it
    input.current?.setSelection(0, text.length);
    setFresh(true);
  };

  return (
    <Pressable onPress={press} accessible={false} style={[{ flexDirection: 'row', alignItems: 'center' }, box]}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { margin: -(box.borderWidth ?? 0), borderRadius: box.borderRadius, borderWidth: 1.5, borderColor: alpha(accent, 0.7), backgroundColor: alpha(accent, 0.12), pointerEvents: 'none' }, lit]}
      />
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', pointerEvents: 'none' }}>
        <TextInput
          ref={input}
          value={text}
          onChangeText={(t) => {
            const clean = t.replace(',', '.').replace(/[^0-9.]/g, '');
            setText(clean);
            setFresh(false);
            const n = clean === '' ? null : Number(clean);
            if (n === null || Number.isFinite(n)) onChange(n);
          }}
          onFocus={() => {
            editing.current = true;
            setFocused(true);
            setFresh(true);
          }}
          onBlur={() => {
            editing.current = false;
            setFocused(false);
            setFresh(false);
            setText(show(value));
          }}
          selectTextOnFocus
          caretHidden
          selectionColor="transparent"
          keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          inputAccessoryViewID={accessoryID}
          placeholder={placeholder}
          placeholderTextColor={c.textFaint}
          accessibilityLabel={unit}
          style={[
            { flex: unit ? 1.15 : 1, width: 0, minWidth: 0, height: '100%', padding: 0, textAlign: unit ? 'right' : 'center', fontFamily: fonts.semibold, fontSize: 18, color: c.text },
            textStyle,
            focused && fresh && { color: accent },
          ]}
        />
        {unit ? <Text style={{ flex: 1, paddingLeft: 5, paddingTop: 2, fontFamily: fonts.body, fontSize: 13, color: c.textDim }}>{unit}</Text> : null}
      </View>
    </Pressable>
  );
}

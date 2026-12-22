import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { alpha, fonts, useTheme } from '@/theme';
import { Press } from './ui';

/** Rows of equal columns: everything lines up whatever the labels say, and a short last row keeps its column width. */
export function PickGrid<T>({ items, cols, gap = 8, render }: { items: T[]; cols: number; gap?: number; render: (item: T) => ReactNode }) {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap }}>
          {Array.from({ length: cols }, (_, i) => (
            <View key={i} style={{ flex: 1 }}>
              {i < row.length ? render(row[i]) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function usePickStyle(on: boolean) {
  const { c, accent } = useTheme();
  return {
    fg: on ? c.text : c.textDim,
    box: {
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: on ? accent : c.border,
      backgroundColor: on ? alpha(accent, 0.12) : c.surface2,
    },
  };
}

/** Picture or icon with its name underneath. */
export function PickTile({ label, on, onPress, children }: { label: string; on: boolean; onPress: () => void; children: ReactNode }) {
  const { fg, box } = usePickStyle(on);
  return (
    <Press
      tapHaptic
      scaleTo={0.95}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={[box, { alignItems: 'center', paddingTop: 8, paddingBottom: 9, gap: 7 }]}
    >
      {children}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: fonts.semibold, fontSize: 11, letterSpacing: -0.2, color: fg }}>
        {label}
      </Text>
    </Press>
  );
}

/** Text option, with an optional example below the name. */
export function PickCell({ label, hint, on, onPress }: { label: string; hint?: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const { fg, box } = usePickStyle(on);
  return (
    <Press
      tapHaptic
      scaleTo={0.97}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={hint ? `${label}, for example ${hint}` : label}
      style={[box, hint ? { paddingHorizontal: 14, paddingVertical: 11, gap: 3 } : { height: 44, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' }]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: fonts.semibold, fontSize: hint ? 14.5 : 13, color: fg }}>
        {label}
      </Text>
      {hint ? <Text style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.3, color: on ? c.textDim : c.textFaint }}>{hint}</Text> : null}
    </Press>
  );
}

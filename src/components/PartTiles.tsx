import { Text, View } from 'react-native';

import { Txt } from '@/components/ui';
import type { MuscleId } from '@/data/muscles';
import { alpha, fonts, useTheme } from '@/theme';

const COLS = 3;

/** The parts of a muscle group as squares, each with its sets; the more it got, the stronger its fill. */
export function PartTiles({ parts }: { parts: { id: MuscleId; name: string; sets: number }[] }) {
  const { c, accent } = useTheme();
  const max = Math.max(1, ...parts.map((p) => p.sets));
  const rows: (typeof parts)[] = [];
  for (let i = 0; i < parts.length; i += COLS) rows.push(parts.slice(i, i + COLS));
  return (
    <View style={{ gap: 8 }}>
      {rows.map((row) => (
        <View key={row[0].id} style={{ flexDirection: 'row', gap: 8 }}>
          {row.map((part) => {
            const on = part.sets > 0;
            return (
              <View
                key={part.id}
                accessible
                accessibilityLabel={`${part.name}, ${part.sets} ${part.sets === 1 ? 'set' : 'sets'}`}
                style={{
                  flex: 1,
                  aspectRatio: 1,
                  borderRadius: 16,
                  padding: 10,
                  justifyContent: 'space-between',
                  backgroundColor: on ? alpha(accent, 0.1 + 0.16 * (part.sets / max)) : 'transparent',
                  borderWidth: 1,
                  borderColor: on ? alpha(accent, 0.65) : c.border,
                }}
              >
                <Txt variant="title" numberOfLines={2} color={on ? c.text : c.textDim} style={{ fontSize: 13, lineHeight: 16 }}>
                  {part.name}
                </Txt>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                  <Text style={{ fontFamily: fonts.display, fontSize: 40, lineHeight: 42, color: on ? accent : c.textFaint }}>{part.sets}</Text>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1, color: on ? c.textDim : c.textFaint }}>
                    {part.sets === 1 ? 'SET' : 'SETS'}
                  </Text>
                </View>
              </View>
            );
          })}
          {/* keeps the squares of a short row the same size as the others */}
          {Array.from({ length: COLS - row.length }, (_, i) => (
            <View key={i} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

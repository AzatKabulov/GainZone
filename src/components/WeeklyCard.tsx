import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { fonts, useTheme } from '@/theme';
import { ProgressRing } from './ProgressRing';
import { Card, Press, Txt } from './ui';

export interface RingSpec {
  label: string;
  done: number;
  /** null = nothing to compare to yet (the ring stays empty). */
  target: number | null;
  /** How to print numbers (default: as they are). */
  format?: (n: number) => string;
}

export interface RingPage {
  title: string;
  rings: [RingSpec, RingSpec, RingSpec];
  /** Small line under the rings; with onPress it becomes a link. */
  note?: { text: string; onPress?: () => void };
}

/** Column widths (ring + label) of the left, middle and right ring at full size: 96 + 126 + 96 = 318. */
const COL = [96, 126, 96];
const RING = [88, 126, 88];
const STROKE = [8, 10, 8];

/**
 * Weekly progress card: three rings (small, big, small) with "N left" inside and "N target" under
 * them. Swipe sideways for the next page; the dots show where you are.
 */
export function WeeklyCard({ kicker, pages }: { kicker: string; pages: RingPage[] }) {
  const { c, accent } = useTheme();
  const [w, setW] = useState(0);
  const [page, setPage] = useState(0);
  const k = w > 0 ? Math.min(1, w / 318) : 1;

  return (
    <Card style={{ borderRadius: 20, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))}
          >
            {pages.map((p) => (
              <View key={p.title} style={{ width: w }}>
                <Txt variant="label">{kicker}</Txt>
                <Txt variant="h1" style={{ marginTop: 4 }}>
                  {p.title.toUpperCase()}
                </Txt>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: RING[1] * k, marginTop: 18 }}>
                  {p.rings.map((r, i) => (
                    <View key={r.label} style={{ width: COL[i] * k, alignItems: 'center' }}>
                      <Ring spec={r} size={RING[i] * k} stroke={STROKE[i]} />
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 }}>
                  {p.rings.map((r, i) => (
                    <View key={r.label} style={{ width: COL[i] * k, alignItems: 'center' }}>
                      <Txt variant="h2" size={20} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                        {r.label.toUpperCase()}
                      </Txt>
                      <Txt variant="label" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 9.5, marginTop: 3 }}>
                        {r.target ? `${(r.format ?? String)(r.target)} TARGET` : 'NO TARGET'}
                      </Txt>
                    </View>
                  ))}
                </View>

                {p.note ? (
                  <Press
                    disabled={!p.note.onPress}
                    onPress={p.note.onPress}
                    scaleTo={0.98}
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 16 }}
                  >
                    <Txt variant="label" color={p.note.onPress ? accent : c.textFaint} style={{ fontSize: 9, letterSpacing: 1.3 }}>
                      {p.note.text}
                    </Txt>
                    {p.note.onPress ? <Ionicons name="chevron-forward" size={11} color={accent} /> : null}
                  </Press>
                ) : null}
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={{ height: 270 }} />
        )}
      </View>

      {pages.length > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 16 }}>
          {pages.map((p, i) => (
            <View key={p.title} style={{ width: i === page ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === page ? accent : c.surface3 }} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function Ring({ spec, size, stroke }: { spec: RingSpec; size: number; stroke: number }) {
  const { c, accent } = useTheme();
  const f = spec.format ?? String;
  const known = spec.target !== null && spec.target > 0;
  const complete = known && spec.done >= (spec.target ?? 0);
  const left = known ? Math.max(0, (spec.target ?? 0) - spec.done) : 0;
  const color = complete ? c.success : accent;
  return (
    <ProgressRing value={known ? spec.done / (spec.target ?? 1) : 0} size={size} stroke={stroke} color={color}>
      <Text style={{ fontFamily: fonts.display, fontSize: size * 0.36, lineHeight: size * 0.38, letterSpacing: 0.6, color: c.text }}>{f(spec.done)}</Text>
      <Txt
        variant="label"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        color={complete ? c.success : c.textDim}
        style={{ fontSize: 9.5, letterSpacing: 1.2, maxWidth: size - stroke * 2 - 8, marginTop: 1 }}
      >
        {known ? (complete ? 'DONE' : `${f(left)} LEFT`) : 'THIS WEEK'}
      </Txt>
    </ProgressRing>
  );
}

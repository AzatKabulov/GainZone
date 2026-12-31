import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FxHost } from '@/components/FxHost';
import { SheetHeader } from '@/components/kit';
import { MonthGrid, MonthHeader, shiftMonth } from '@/components/MonthCalendar';
import { PhotoCaption, PhotoView } from '@/components/PhotoView';
import { Button, Card, Chip, Press, Section, Txt } from '@/components/ui';
import { dayNum, diffDays, monthShort, todayKey } from '@/lib/date';
import { shortDate } from '@/lib/measure';
import { goBack } from '@/lib/nav';
import { comparable, photosByDay, photosSorted, poseLabel, POSES, spanLabel } from '@/lib/progressPhotos';
import { useAuth } from '@/store/auth';
import { useData, type Pose } from '@/store/data';
import { loadPhotoFiles } from '@/store/photos';
import { alpha, fonts, useTheme } from '@/theme';

/** Progress photos on a month calendar: tap a day to add or see its photos, or compare the first with the latest. */
export default function PhotosScreen() {
  const { c, accent, onAccent } = useTheme();
  const insets = useSafeAreaInsets();
  const photos = useData((s) => s.photos);
  const signedIn = useAuth((s) => !!s.session);
  const today = todayKey();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [pose, setPose] = useState<Pose | null>(null);
  useEffect(() => void loadPhotoFiles(), []);

  const byDay = useMemo(() => photosByDay(photosSorted(photos, pose)), [photos, pose]);
  const all = useMemo(() => photosSorted(photos), [photos]);
  const pair = useMemo(() => comparable(photos, pose), [photos, pose]);
  const first = pair?.list[0];
  const last = pair?.list[pair.list.length - 1];
  const waiting = all.filter((p) => !p.path).length;
  const hasToday = all.some((p) => p.date === today);

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="BODY" title="PROGRESS PHOTOS" onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        {pair && first && last ? (
          <Press scaleTo={0.985} onPress={() => router.push(`/photos/compare?pose=${pair.pose}`)} accessibilityRole="button" accessibilityLabel="Compare before and after" style={{ marginBottom: 16 }}>
            <View style={{ flexDirection: 'row', gap: 3, borderRadius: 22, overflow: 'hidden' }}>
              <PhotoView photo={first} style={{ flex: 1, aspectRatio: 3 / 4 }}>
                <PhotoCaption title="BEFORE" sub={`${shortDate(first.date)} ${first.date.slice(0, 4)}`} />
              </PhotoView>
              <PhotoView photo={last} style={{ flex: 1, aspectRatio: 3 / 4 }}>
                <PhotoCaption title="NOW" sub={`${shortDate(last.date)} ${last.date.slice(0, 4)}`} />
              </PhotoView>
              <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' }}>
                <View style={{ height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: accent, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.monoBold, fontSize: 10.5, letterSpacing: 1.1, color: onAccent }}>
                    {spanLabel(diffDays(first.date, last.date))} · COMPARE
                  </Text>
                </View>
              </View>
            </View>
          </Press>
        ) : (
          <Txt variant="small" color={c.textDim} style={{ marginBottom: 14 }}>
            {all.length
              ? 'Take the same pose again in two to four weeks: before and after will show up here.'
              : 'One photo every two to four weeks. Same place, same light, same pose: that is what makes the change visible.'}
          </Txt>
        )}
        <Button label={hasToday ? "TODAY'S PHOTOS" : "ADD TODAY'S PHOTO"} icon="camera" onPress={() => router.push(`/photos/${today}`)} />

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 20, marginBottom: 12 }}>
          <Chip label="ALL" active={!pose} onPress={() => setPose(null)} style={{ flex: 1, justifyContent: 'center' }} />
          {POSES.map((p) => (
            <Chip key={p.id} label={p.label} active={pose === p.id} onPress={() => setPose(p.id)} style={{ flex: 1.2, justifyContent: 'center', paddingHorizontal: 6 }} />
          ))}
        </View>
        <Card style={{ paddingHorizontal: 12 }}>
          <MonthHeader month={month} onShift={(n) => setMonth(shiftMonth(month, n))} canNext={month < today.slice(0, 7)} />
          <View style={{ height: 14 }} />
          <MonthGrid
            month={month}
            aspect={0.78}
            renderDay={(k) => {
              const day = byDay[k];
              const isToday = k === today;
              const future = k > today;
              return (
                <Press
                  scaleTo={0.92}
                  tapHaptic
                  disabled={future}
                  onPress={() => router.push(pose ? `/photos/${k}?pose=${pose}` : `/photos/${k}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${dayNum(k)} ${monthShort(k)}: ${day ? `${day.length} ${day.length === 1 ? 'photo' : 'photos'}` : 'no photos'}`}
                  style={{ flex: 1, borderRadius: 11, overflow: 'hidden', borderWidth: isToday ? 2 : day ? 0 : 1, borderColor: isToday ? accent : c.border, backgroundColor: day ? c.surface2 : 'transparent', opacity: future ? 0.3 : 1 }}
                >
                  {day ? (
                    <PhotoView photo={day[0]} style={StyleSheet.absoluteFill}>
                      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 26 }} />
                    </PhotoView>
                  ) : null}
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 11.5, marginLeft: 6, marginTop: 4, color: day ? '#FFFFFF' : isToday ? accent : c.textDim }}>{dayNum(k)}</Text>
                  {day && day.length > 1 ? (
                    <View style={{ position: 'absolute', bottom: 5, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 3 }}>
                      {day.map((p) => (
                        <View key={p.id} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
                      ))}
                    </View>
                  ) : null}
                </Press>
              );
            }}
          />
        </Card>

        {all.length ? (
          <>
            <Section label="LATEST" count={all.length} style={{ marginTop: 24, marginBottom: 12 }} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {[...all]
                .reverse()
                .slice(0, 20)
                .map((p) => (
                  <Press key={p.id} scaleTo={0.96} onPress={() => router.push(`/photos/${p.date}?pose=${p.pose}`)} accessibilityLabel={`${poseLabel(p.pose)} ${shortDate(p.date)}`}>
                    <PhotoView photo={p} style={{ width: 104, height: 139, borderRadius: 16 }}>
                      <PhotoCaption title={shortDate(p.date)} sub={poseLabel(p.pose)} />
                    </PhotoView>
                  </Press>
                ))}
            </ScrollView>
          </>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 22, padding: 14, borderRadius: 16, backgroundColor: alpha(accent, 0.07), borderWidth: 1, borderColor: alpha(accent, 0.22) }}>
          <Txt variant="small" color={c.textDim} style={{ flex: 1 }}>
            {!signedIn
              ? 'Your photos are only on this phone. Sign in to keep a copy in your private cloud folder. A JSON backup does not contain the pictures.'
              : waiting
                ? `${waiting} ${waiting === 1 ? 'photo is' : 'photos are'} only on this phone and will go to your private cloud folder. Nobody but you can open it.`
                : 'Your photos are kept on this phone and in your private cloud folder. Nobody but you can open it.'}
          </Txt>
        </View>
      </ScrollView>
      <FxHost inSheet />
    </View>
  );
}

import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FxHost } from '@/components/FxHost';
import { MenuHost } from '@/components/MenuHost';
import { SheetHeader } from '@/components/kit';
import { PhotoView } from '@/components/PhotoView';
import { Button, IconBtn, Press, Txt } from '@/components/ui';
import { addDays, dayNum, monthLong, parseKey, relativeLabel, todayKey, weekday } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { shortDate } from '@/lib/measure';
import { confirm, openMenu } from '@/lib/menu';
import { goBack } from '@/lib/nav';
import { pickProgressPhoto, type PhotoSource } from '@/lib/photo';
import { comparable, photosSorted, poseLabel, POSES, weightAround } from '@/lib/progressPhotos';
import { fmtKg } from '@/lib/stats';
import { useData, type Pose } from '@/store/data';
import { useFx } from '@/store/fx';
import { addPhoto, loadPhotoFiles, removePhoto } from '@/store/photos';
import { alpha, fonts, useTheme } from '@/theme';

/** The photos of one day: front, side and back. */
export default function PhotoDayScreen() {
  const params = useLocalSearchParams<{ day: string; pose?: Pose }>();
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const photos = useData((s) => s.photos);
  const metrics = useData((s) => s.metrics);
  const today = todayKey();
  const [day, setDay] = useState(params.day);
  const [picked, setPicked] = useState<Pose | null>(params.pose ?? null);
  const [busy, setBusy] = useState(false);
  useEffect(() => void loadPhotoFiles(), []);

  const ofDay = useMemo(() => photosSorted(photos).filter((p) => p.date === day), [photos, day]);
  const pose = picked ?? ofDay[0]?.pose ?? 'front';
  const photo = ofDay.find((p) => p.pose === pose);
  const weight = weightAround(metrics, day);
  const canCompare = !!comparable(photos, pose);

  const go = (n: number) => {
    setDay(addDays(day, n));
    setPicked(null);
  };

  const keep = async (uri: string, date: string) => {
    setBusy(true);
    try {
      await addPhoto(uri, date, pose);
      haptic.success();
      setDay(date);
      setPicked(pose);
    } catch (e) {
      haptic.warning();
      useFx.getState().info('PHOTO NOT SAVED', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const add = async (from: PhotoSource) => {
    if (busy) return;
    const res = await pickProgressPhoto(from);
    if (!res) return;
    if (!res.takenOn || res.takenOn === day) return keep(res.uri, day);
    const { uri, takenOn } = res;
    openMenu(`Taken on ${shortDate(takenOn)} ${takenOn.slice(0, 4)}`, [
      { label: `Put it on ${shortDate(takenOn)} ${takenOn.slice(0, 4)}`, onPress: () => void keep(uri, takenOn) },
      { label: `Keep it on ${relativeLabel(day).toLowerCase()}`, onPress: () => void keep(uri, day) },
    ]);
  };

  const more = () => {
    if (!photo) return;
    openMenu(`${poseLabel(pose)} · ${shortDate(day)}`, [
      { label: 'Replace with a new photo', onPress: () => void add('camera') },
      { label: 'Replace from the library', onPress: () => void add('library') },
      {
        label: 'Delete photo',
        destructive: true,
        onPress: () =>
          confirm('Delete this photo?', 'It is removed from this phone and from your cloud folder. This can’t be undone.', 'Delete', () => {
            void removePhoto(photo.id);
            haptic.warning();
          }),
      },
    ]);
  };

  const d = parseKey(day);
  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker={`${weekday(day)}${weight ? ` · ${fmtKg(weight)} KG` : ''}`} title={day === today ? 'TODAY' : `${dayNum(day)} ${monthLong(d)} ${d.getFullYear()}`} onClose={() => goBack()} right={photo ? <IconBtn icon="ellipsis-horizontal" size={36} accessibilityLabel="More" onPress={more} /> : null} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        <PhotoView photo={photo} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 24, borderWidth: photo ? 0 : 1.5, borderStyle: 'dashed', borderColor: c.borderStrong }}>
          {photo ? null : (
            <View style={{ alignItems: 'center', gap: 10, paddingHorizontal: 24, width: '100%' }}>
              <PoseIcon pose={pose} size={92} color={alpha(accent, 0.75)} />
              <Txt variant="h2">{poseLabel(pose)}</Txt>
              <Txt variant="small" color={c.textDim} style={{ textAlign: 'center', maxWidth: 240 }}>
                Stand the phone at chest height, about two metres away, and stay relaxed.
              </Txt>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, alignSelf: 'stretch' }}>
                <Button label="CAMERA" icon="camera" small disabled={busy} onPress={() => void add('camera')} style={{ flex: 1, height: 48 }} />
                <Button label="LIBRARY" icon="images-outline" small variant="outline" disabled={busy} onPress={() => void add('library')} style={{ flex: 1, height: 48 }} />
              </View>
            </View>
          )}
          {busy ? (
            <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(c.bg, 0.6) }]}>
              <ActivityIndicator color={accent} size="large" />
            </View>
          ) : null}
        </PhotoView>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          {POSES.map((p) => {
            const have = ofDay.find((x) => x.pose === p.id);
            const on = p.id === pose;
            return (
              <Press key={p.id} tapHaptic scaleTo={0.95} onPress={() => setPicked(p.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${p.label}: ${have ? 'photo' : 'no photo yet'}`} style={{ flex: 1, gap: 6, alignItems: 'center' }}>
                <PhotoView photo={have} style={{ width: '100%', aspectRatio: 1, borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? accent : c.border }}>
                  {have ? null : <PoseIcon pose={p.id} size={44} color={on ? accent : c.textFaint} />}
                </PhotoView>
                <Text style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2, color: on ? c.text : c.textDim }}>{p.label}</Text>
              </Press>
            );
          })}
        </View>

        {canCompare ? <Button label="COMPARE" icon="git-compare-outline" variant="outline" onPress={() => router.push(`/photos/compare?pose=${pose}${photo ? `&to=${photo.id}` : ''}`)} style={{ marginTop: 18 }} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18 }}>
          <IconBtn icon="chevron-back" size={36} accessibilityLabel="Day before" onPress={() => go(-1)} />
          <Txt variant="label" style={{ flex: 1, textAlign: 'center' }}>
            {relativeLabel(day)}
          </Txt>
          <IconBtn icon="chevron-forward" size={36} accessibilityLabel="Next day" disabled={day >= today} onPress={() => go(1)} />
        </View>
      </ScrollView>
      <MenuHost />
      <FxHost inSheet />
    </View>
  );
}

function PoseIcon({ pose, size, color }: { pose: Pose; size: number; color: string }) {
  return <Ionicons name={pose === 'side' ? 'walk-outline' : pose === 'back' ? 'body-outline' : 'accessibility-outline'} size={size} color={color} />;
}

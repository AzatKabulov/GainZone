import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MenuHost } from '@/components/MenuHost';
import { ProgressRing } from '@/components/ProgressRing';
import { StretchModel, useStage, useStretchPart } from '@/components/StretchModel';
import { Button, displayFont, Empty, Press, Txt, type IconName } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { openMenu } from '@/lib/menu';
import { goBack } from '@/lib/nav';
import { playBeep, warmUpAudio } from '@/lib/rest';
import { routineById, say, sideOf, stepsOf, stretchName, type Step } from '@/lib/stretching';
import { useData } from '@/store/data';
import { useSettings } from '@/store/settings';
import { alpha, fonts, useTheme } from '@/theme';

interface Clock {
  step: number;
  /** the time before a set, the set itself, or everything is done */
  phase: 'lead' | 'work' | 'done';
  /** length of this phase and what is left of it, seconds */
  total: number;
  left: number;
  running: boolean;
}

const startOf = (steps: Step[], i: number): Clock => ({ step: i, phase: 'lead', total: steps[i].lead, left: steps[i].lead, running: true });

export default function StretchPlayer() {
  const params = useLocalSearchParams<{ id: string; moves?: string; name?: string }>();
  const { c } = useTheme();
  const steps = useMemo(() => stepsOf(params.moves ? params.moves.split(',') : (routineById(params.id)?.moves ?? [])), [params.moves, params.id]);
  if (steps.length) return <Session steps={steps} routine={params.id} name={params.name || 'Stretching'} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center' }}>
      <Empty icon="leaf-outline" title="NOTHING TO STRETCH" action="BACK" onAction={() => goBack()} />
    </View>
  );
}

/** Guided stretching: the model moves with you, the clock counts holds, repetitions and rests, one side after the other. */
function Session({ steps, routine, name: title }: { steps: Step[]; routine: string; name: string }) {
  const { c, accent, onAccent } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const lang = useSettings((s) => s.exLang);
  const stage = useStage();
  const [clock, setClock] = useState(() => startOf(steps, 0));
  /** the height that is left for the model */
  const [room, setRoom] = useState(0);
  const [startedAt] = useState(() => new Date().toISOString());
  /** seconds that really ran, and how many of them each exercise was worked for */
  const spent = useRef(0);
  const worked = useRef(new Map<string, number>());
  const saved = useRef(false);
  const [result, setResult] = useState({ min: 0, count: 0 });

  const { step, phase, running } = clock;
  const cur = steps[step];
  const tempo = 'reps' in cur.stretch.dose ? cur.stretch.dose.tempo : 0;
  const { at, glow } = useStretchPart(`${step}-${phase}`, { kind: phase === 'work' ? 'work' : cur.before, total: clock.total, tempo }, clock.total - clock.left, running);

  const begin = (i: number) => setClock(startOf(steps, i));

  /** An exercise counts when at least half of its work was done. */
  const held = () => {
    const ids = [...new Set(steps.map((s) => s.stretch.id))];
    return ids.filter((id) => (worked.current.get(id) ?? 0) >= steps.reduce((sum, s) => sum + (s.stretch.id === id ? s.work : 0), 0) / 2 - 0.5);
  };

  const finish = () => {
    const moves = held();
    setResult({ min: Math.max(1, Math.round(spent.current / 60)), count: moves.length });
    setClock((k) => ({ ...k, phase: 'done', left: 0, running: false }));
    if (saved.current || !moves.length) return;
    saved.current = true;
    useData.getState().create('stretches', { routine, name: title, started_at: startedAt, duration_sec: Math.round(spent.current), moves });
  };

  /** This phase is over, or was skipped. */
  const advance = (skipped: boolean) => {
    const sound = useSettings.getState().sound;
    if (phase === 'lead') {
      haptic.success();
      if (sound && !skipped) void playBeep('go');
      return setClock({ step, phase: 'work', total: cur.work, left: cur.work, running: true });
    }
    if (!skipped) {
      haptic.heavy();
      if (sound) void playBeep();
    }
    // a skip leaves out the other sets as well
    const to = skipped ? steps.findIndex((s) => s.block > cur.block) : step + 1;
    if (to > 0 && to < steps.length) return begin(to);
    // skipped to the end without doing anything: nothing to celebrate or save
    if (!held().length) return goBack();
    haptic.celebrate();
    finish();
  };

  /** Back to the start of this exercise, or to the one before when it has only just begun. */
  const back = () => {
    const first = steps.findIndex((s) => s.block === cur.block);
    const fresh = step === first && phase === 'lead';
    begin(Math.max(0, fresh ? steps.findIndex((s) => s.block === cur.block - 1) : first));
  };

  // a clock of real time, so a slow frame never makes a hold longer
  const tick = useRef(advance);
  useEffect(() => {
    tick.current = advance;
  });
  useEffect(() => {
    if (!running) return;
    const { total, left } = clock;
    const from = Date.now();
    let last = from;
    let said = Math.ceil(left);
    let rep = tempo ? Math.floor((total - left) / tempo) : 0;
    const t = setInterval(() => {
      const now = Date.now();
      const passed = (now - last) / 1000;
      last = now;
      spent.current += passed;
      if (phase === 'work') worked.current.set(cur.stretch.id, (worked.current.get(cur.stretch.id) ?? 0) + passed);
      const rest = left - (now - from) / 1000;
      if (rest <= 0) {
        clearInterval(t);
        return tick.current(false);
      }
      if (phase === 'work' && tempo) {
        // every repetition can be felt without looking
        const n = Math.floor((total - rest) / tempo);
        if (n !== rep) haptic.light();
        rep = n;
      } else if (Math.ceil(rest) !== said) {
        // and so can the last three seconds
        said = Math.ceil(rest);
        if (said <= 3) haptic.tap();
      }
      setClock((k) => (k.running && k.total === total ? { ...k, left: rest } : k));
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `left` is only read when the clock starts
  }, [running, step, phase]);

  useEffect(() => {
    warmUpAudio();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') setClock((k) => ({ ...k, running: false }));
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    activateKeepAwakeAsync('stretch').catch(() => {});
    return () => {
      deactivateKeepAwake('stretch').catch(() => {});
    };
  }, []);

  const leave = () => {
    if (phase === 'done' || !held().length) return goBack();
    setClock((k) => ({ ...k, running: false }));
    openMenu('End stretching?', [
      {
        label: 'Finish and save',
        onPress: () => {
          haptic.success();
          finish();
        },
      },
      { label: 'Leave without saving', destructive: true, onPress: () => goBack() },
    ]);
  };

  if (phase === 'done') {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24, paddingHorizontal: 24 }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View entering={FadeIn.duration(400)}>
            <ProgressRing value={1} size={176} stroke={10}>
              <Ionicons name="checkmark-sharp" size={76} color={accent} />
            </ProgressRing>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(150).duration(400)} style={{ alignItems: 'center', marginTop: 28 }}>
            <Txt variant="hero">LOOSE.</Txt>
            <Txt variant="label" color={accent} style={{ marginTop: 8 }}>
              {result.min} MIN · {result.count} {result.count === 1 ? 'EXERCISE' : 'EXERCISES'}
            </Txt>
          </Animated.View>
        </View>
        <Button label="DONE" icon="checkmark" onPress={() => goBack()} />
      </View>
    );
  }

  const { stretch, side } = cur;
  const name = stretchName(stretch, lang);
  const small = height < 740;
  const done = clock.total - clock.left;
  /** how many there are to count, while they are counted */
  const reps = phase === 'work' && tempo ? Math.round(cur.work / tempo) : 0;
  const of = sideOf(cur);
  const what = phase === 'work' ? (tempo ? 'MOVE' : 'HOLD') : { ready: 'GET READY', switch: 'SWITCH', rest: 'REST' }[cur.before];
  // first how to get into position, then set by set what to do and what to mind
  const round = steps.slice(0, step).filter((s) => s.stretch === stretch).length;
  const line = say(stretch.how[phase === 'lead' && cur.before !== 'rest' ? 0 : 1 + (round % 2)], lang);
  const next = steps.find((s) => s.block > cur.block);
  const blocks = steps[steps.length - 1].block + 1;
  /** how much of an exercise is done, 0..1 */
  const filled = (block: number) => {
    const own = steps.flatMap((s, i) => (s.block === block ? [i] : []));
    return own.reduce((sum, i) => sum + (i < step ? 1 : i === step && phase === 'work' ? done / clock.total : 0), 0) / own.length;
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 24 }}>
        <View style={{ flex: 1, flexDirection: 'row', gap: 3 }}>
          {Array.from({ length: blocks }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: c.surface3, overflow: 'hidden' }}>
              <View style={{ height: 4, width: `${filled(i) * 100}%`, backgroundColor: accent }} />
            </View>
          ))}
        </View>
        <Press tapHaptic scaleTo={0.9} onPress={leave} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={21} color={c.text} />
        </Press>
      </View>

      <View onLayout={(e) => setRoom(e.nativeEvent.layout.height)} style={{ flex: 1, marginVertical: 8 }}>
        {room ? (
          <Animated.View key={cur.block} entering={FadeIn.duration(320)} exiting={FadeOut.duration(120)} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', marginHorizontal: 10, borderRadius: 24, backgroundColor: stage }]}>
            <StretchModel id={stretch.id} width={Math.min(width - 20, 560)} height={room} at={at} glow={glow} mirror={side === 'right'} />
          </Animated.View>
        ) : null}
      </View>

      <View style={{ alignItems: 'center', paddingHorizontal: 24 }}>
        <ProgressRing key={`${step}-${phase}`} value={done / clock.total} size={small ? 96 : 118} stroke={small ? 6 : 7} color={phase === 'work' ? accent : c.textFaint}>
          <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <Text style={{ fontFamily: fonts.display, fontSize: small ? 54 : 66, lineHeight: small ? 58 : 71, letterSpacing: 1, color: phase === 'work' ? c.text : accent, fontVariant: ['tabular-nums'] }}>
              {reps ? Math.min(reps, Math.floor(done / tempo) + 1) : Math.ceil(clock.left)}
            </Text>
            {reps ? <Text style={{ fontFamily: fonts.display, fontSize: small ? 20 : 24, color: c.textDim }}>/{reps}</Text> : null}
          </View>
        </ProgressRing>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, height: 26, paddingHorizontal: 12, borderRadius: 13, marginTop: 10, backgroundColor: phase === 'work' ? alpha(accent, 0.14) : c.surface2 }}>
          <Text style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4, color: phase === 'work' ? accent : c.textDim }}>
            {running ? what : 'PAUSED'}
            {of ? ` · ${of}` : ''}
          </Text>
          {cur.sets > 1 ? (
            <View accessible accessibilityLabel={`Set ${cur.set + 1} of ${cur.sets}`} style={{ flexDirection: 'row', gap: 4 }}>
              {Array.from({ length: cur.sets }, (_, i) => (
                <View key={i} style={{ width: 7, height: 7, borderRadius: 4, borderWidth: 1, borderColor: i <= cur.set ? accent : c.textFaint, backgroundColor: i < cur.set || (i === cur.set && phase === 'work') ? accent : 'transparent' }} />
              ))}
            </View>
          ) : null}
        </View>

        {/* both keep their height, so the model does not change its size from one line to the next */}
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 34, height: 40, letterSpacing: 0.6, color: c.text, textAlign: 'center', marginTop: small ? 8 : 14, ...displayFont(name, 32) }}>
          {name.toUpperCase()}
        </Text>
        <Animated.View key={line} entering={FadeIn.duration(260)} style={{ height: 63, marginBottom: 8 }}>
          <Txt variant="body" color={c.textDim} style={{ textAlign: 'center', maxWidth: 350 }}>
            {line}
          </Txt>
        </Animated.View>
      </View>

      <Txt variant="label" numberOfLines={1} style={{ textAlign: 'center', marginBottom: 14, paddingHorizontal: 24 }}>
        {next ? `NEXT · ${next.stretch === stretch ? sideOf(next) : stretchName(next.stretch, lang).toUpperCase()}` : 'LAST ONE'}
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22 }}>
        <Round icon="play-skip-back" label="Back" disabled={!step && phase === 'lead'} onPress={back} />
        <Press
          tapHaptic
          scaleTo={0.93}
          onPress={() => setClock((k) => ({ ...k, running: !k.running }))}
          accessibilityRole="button"
          accessibilityLabel={running ? 'Pause' : 'Continue'}
          style={{ width: 78, height: 78, borderRadius: 39, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name={running ? 'pause' : 'play'} size={34} color={onAccent} style={running ? undefined : { marginLeft: 4 }} />
        </Press>
        <Round icon="play-skip-forward" label={phase === 'lead' ? 'Start now' : 'Next'} onPress={() => advance(true)} />
      </View>
      <MenuHost />
    </View>
  );
}

function Round({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Press tapHaptic scaleTo={0.9} disabled={disabled} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}>
      <Ionicons name={icon} size={22} color={c.text} />
    </Press>
  );
}

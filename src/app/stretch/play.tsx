import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MenuHost } from '@/components/MenuHost';
import { ProgressRing } from '@/components/ProgressRing';
import { StretchFigure } from '@/components/StretchFigure';
import { Button, displayFont, Empty, Press, Txt, type IconName } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { openMenu } from '@/lib/menu';
import { goBack } from '@/lib/nav';
import { playBeep, warmUpAudio } from '@/lib/rest';
import { READY, routineById, stepsOf, stretchCue, stretchName, SWITCH } from '@/lib/stretching';
import { useData } from '@/store/data';
import { useSettings } from '@/store/settings';
import { alpha, fonts, useTheme } from '@/theme';

interface Clock {
  step: number;
  /** getting into position, holding, or everything is done */
  phase: 'ready' | 'hold' | 'done';
  /** length of this phase and what is left of it, seconds */
  total: number;
  left: number;
  running: boolean;
}

/** Guided stretching: the figure, a countdown ring, both sides, one after the other. */
export default function StretchPlayer() {
  const params = useLocalSearchParams<{ id: string; moves?: string; name?: string }>();
  const { c, accent, onAccent } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const lang = useSettings((s) => s.exLang);
  // the length chosen when it started counts to the end
  const [hold] = useState(() => useSettings.getState().stretchHold);
  const steps = useMemo(() => stepsOf(params.moves ? params.moves.split(',') : (routineById(params.id)?.moves ?? [])), [params.moves, params.id]);
  const [clock, setClock] = useState<Clock>({ step: 0, phase: 'ready', total: READY, left: READY, running: true });
  const [startedAt] = useState(() => new Date().toISOString());
  /** seconds that really ran, and the stretches that were held */
  const spent = useRef(0);
  const held = useRef(new Set<string>());
  const saved = useRef(false);
  const [result, setResult] = useState({ min: 0, count: 0 });

  const { step, phase, running } = clock;
  const cur = steps[step];
  const next = steps[step + 1];

  const begin = (i: number) => {
    const s = steps[i];
    const total = s.side === 'right' ? SWITCH : READY;
    setClock({ step: i, phase: 'ready', total, left: total, running: true });
  };

  const finish = () => {
    setResult({ min: Math.max(1, Math.round(spent.current / 60)), count: held.current.size });
    setClock((k) => ({ ...k, phase: 'done', left: 0, running: false }));
    if (saved.current || !held.current.size) return;
    saved.current = true;
    useData.getState().create('stretches', { routine: params.id, name: params.name || 'Stretching', started_at: startedAt, duration_sec: Math.round(spent.current), moves: [...held.current] });
  };

  /** This phase is over, or was skipped. */
  const advance = (skipped: boolean) => {
    if (phase === 'ready' && !skipped) {
      haptic.success();
      return setClock({ step, phase: 'hold', total: hold, left: hold, running: true });
    }
    // half of it or more counts, also when you go on early
    if (phase === 'hold' && (!skipped || clock.left <= hold / 2)) held.current.add(cur.stretch.id);
    if (!skipped) {
      haptic.heavy();
      if (useSettings.getState().sound) void playBeep();
    }
    if (next) return begin(step + 1);
    // skipped to the end without holding anything: nothing to celebrate or save
    if (!held.current.size) return goBack();
    haptic.celebrate();
    finish();
  };

  // a clock of real time, so a slow frame never makes a stretch longer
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
    const t = setInterval(() => {
      const at = Date.now();
      spent.current += (at - last) / 1000;
      last = at;
      const rest = left - (at - from) / 1000;
      if (rest <= 0) {
        clearInterval(t);
        return tick.current(false);
      }
      // the last three seconds can be felt without looking
      if (Math.ceil(rest) !== said) {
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

  const pause = () => setClock((k) => ({ ...k, running: false }));
  const leave = () => {
    if (phase === 'done' || !steps.length) return goBack();
    if (!held.current.size) return goBack();
    pause();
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

  if (!cur) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center' }}>
        <Empty icon="leaf-outline" title="NOTHING TO STRETCH" action="BACK" onAction={() => goBack()} />
      </View>
    );
  }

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
              {result.min} MIN · {result.count} {result.count === 1 ? 'STRETCH' : 'STRETCHES'}
            </Txt>
          </Animated.View>
        </View>
        <Button label="DONE" icon="checkmark" onPress={() => goBack()} />
      </View>
    );
  }

  const ring = Math.round(Math.min(width - 56, height * 0.42, 380));
  const name = stretchName(cur.stretch, lang);
  const progress = (step + (phase === 'hold' ? 1 - clock.left / clock.total : 0)) / steps.length;
  const sideLabel = cur.side ? `${cur.side.toUpperCase()} SIDE` : null;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20, paddingHorizontal: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1, flexDirection: 'row', gap: 3 }}>
          {steps.map((_, i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: c.surface3, overflow: 'hidden' }}>
              <View style={{ height: 4, width: `${Math.max(0, Math.min(1, progress * steps.length - i)) * 100}%`, backgroundColor: accent }} />
            </View>
          ))}
        </View>
        <Press tapHaptic scaleTo={0.9} onPress={leave} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={21} color={c.text} />
        </Press>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ProgressRing value={phase === 'hold' ? 1 - clock.left / clock.total : 0} size={ring} stroke={9}>
          <Animated.View key={`${step}`} entering={FadeIn.duration(320)} exiting={FadeOut.duration(120)}>
            <StretchFigure fig={cur.stretch.fig} size={Math.round(ring * 0.66)} mirror={cur.side === 'right'} />
          </Animated.View>
        </ProgressRing>

        <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.display, fontSize: 84, lineHeight: 86, letterSpacing: 1, color: phase === 'hold' ? c.text : accent, marginTop: 14, fontVariant: ['tabular-nums'] }}>
          {Math.ceil(clock.left)}
        </Text>
        <View style={{ height: 26, paddingHorizontal: 12, borderRadius: 13, justifyContent: 'center', backgroundColor: phase === 'hold' ? alpha(accent, 0.14) : c.surface2 }}>
          <Text style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4, color: phase === 'hold' ? accent : c.textDim }}>
            {!running ? 'PAUSED' : phase === 'ready' ? (cur.side === 'right' ? 'SWITCH SIDES' : 'GET READY') : 'HOLD'}
            {sideLabel ? ` · ${sideLabel}` : ''}
          </Text>
        </View>
        <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 0.6, color: c.text, textAlign: 'center', marginTop: 16, ...displayFont(name, 34) }}>
          {name.toUpperCase()}
        </Text>
        <Txt variant="body" color={c.textDim} style={{ textAlign: 'center', marginTop: 6, maxWidth: 330, minHeight: 63 }}>
          {stretchCue(cur.stretch, lang)}
        </Txt>
      </View>

      <Txt variant="label" numberOfLines={1} style={{ textAlign: 'center', marginBottom: 14 }}>
        {next ? `NEXT · ${next.stretch.id === cur.stretch.id ? 'OTHER SIDE' : stretchName(next.stretch, lang).toUpperCase()}` : 'LAST ONE'}
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22 }}>
        <Round icon="play-skip-back" label="Back" disabled={!step} onPress={() => begin(Math.max(0, step - 1))} />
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
        <Round icon="play-skip-forward" label="Next" onPress={() => advance(true)} />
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

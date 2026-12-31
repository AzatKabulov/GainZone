import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { DEFAULT_MUSCLES, orderedSections, sectionItems, sectionOn, toggleItem, toggleSection, type DashPrefs, type DashSection } from '@/lib/dashboard';
import { haptic } from '@/lib/haptics';
import { useSettings } from '@/store/settings';
import { alpha, fonts, useTheme } from '@/theme';
import { Backdrop, SheetGrab, SheetModal, SheetPanel, useSheetDrag } from './Backdrop';
import { DragList } from './DragList';
import { Button, EdgeFade, Press, Toggle, Txt } from './ui';

/** Bottom sheet behind the dashboard's sliders button: switch blocks on and off, pick what's inside, drag to reorder. */
export function DashboardSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <SheetModal visible={visible} onClose={onClose}>
      {visible ? <Body onClose={onClose} /> : null}
    </SheetModal>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const drag = useSheetDrag(onClose);
  const dashOrder = useSettings((s) => s.dashOrder);
  const dashHidden = useSettings((s) => s.dashHidden);
  const dashMuscles = useSettings((s) => s.dashMuscles);
  const set = useSettings((s) => s.set);
  const prefs: DashPrefs = { dashOrder, dashHidden, dashMuscles };
  const sections = orderedSections(dashOrder);
  const isDefault = !dashOrder.length && !dashHidden.length && dashMuscles.join() === DEFAULT_MUSCLES.join();

  const apply = (patch: Partial<DashPrefs>) => {
    haptic.tap();
    set(patch);
  };

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Backdrop onPress={drag.close} drag={drag} />
      <SheetPanel
        drag={drag}
        style={{ maxHeight: '88%', backgroundColor: c.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: c.border, paddingBottom: insets.bottom + 12 }}
      >
        <SheetGrab drag={drag} style={{ paddingTop: 12, paddingHorizontal: 20 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 14 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="h1" style={{ flex: 1 }}>
              YOUR DASHBOARD
            </Txt>
            {!isDefault ? (
              <Press tapHaptic hitSlop={12} onPress={() => set({ dashOrder: [], dashHidden: [], dashMuscles: DEFAULT_MUSCLES })}>
                <Txt variant="label" color={accent}>
                  RESET
                </Txt>
              </Press>
            ) : null}
          </View>
          <Txt variant="small" color={c.textDim} style={{ marginTop: 6, marginBottom: 4 }}>
            Switch blocks on or off. Drag <Ionicons name="reorder-two" size={15} color={c.text} /> to reorder.
          </Txt>
        </SheetGrab>

        <View style={{ flexShrink: 1 }}>
          <DragList
            ids={sections.map((s) => s.id)}
            onOrder={(ids) => set({ dashOrder: ids })}
            contentStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18 }}
            renderRow={(id, grip, held) => {
              const s = sections.find((x) => x.id === id)!;
              const handle = grip(
                <View accessibilityLabel="Drag to reorder" style={{ width: 40, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="reorder-two" size={22} color={held ? c.text : c.textDim} />
                </View>,
              );
              return <Block s={s} prefs={prefs} handle={handle} onToggle={() => apply(toggleSection(s, prefs))} onItem={(item) => apply(toggleItem(s, item, prefs))} />;
            }}
          />
          <EdgeFade edge="top" color={c.surface} size={12} />
          <EdgeFade edge="bottom" color={c.surface} />
        </View>
        <View style={{ paddingHorizontal: 20, marginTop: 4 }}>
          <Button label="DONE" icon="checkmark" onPress={drag.close} />
        </View>
      </SheetPanel>
    </View>
  );
}

/** One dashboard block: drag handle, what it looks like, name, on/off switch, and below it what's inside. */
function Block({ s, prefs, handle, onToggle, onItem }: { s: DashSection; prefs: DashPrefs; handle: ReactNode; onToggle: () => void; onItem: (id: string) => void }) {
  const { c } = useTheme();
  const on = sectionOn(s, prefs);
  const items = sectionItems(s, prefs);
  return (
    <View style={{ borderRadius: 22, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 68, paddingRight: 14 }}>
        {handle}
        <Glyph id={s.id} on={on} />
        <View style={{ flex: 1, marginHorizontal: 12, opacity: on ? 1 : 0.5 }}>
          <Txt variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {s.title}
          </Txt>
          <Txt variant="small" color={c.textDim} numberOfLines={1} style={{ fontSize: 12.5 }}>
            {on ? s.about : 'Hidden'}
          </Txt>
        </View>
        <Toggle value={on} onChange={onToggle} label={s.title} />
      </View>
      {on && items.length ? (
        <Animated.View entering={FadeIn.duration(160)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 14, paddingBottom: 14 }}>
          {items.map((i) => (
            <Pick key={i.id} label={i.title} on={i.on} onPress={() => onItem(i.id)} />
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

function Pick({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { c, accent } = useTheme();
  return (
    <Press
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={{ height: 34, paddingLeft: 10, paddingRight: 13, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: on ? alpha(accent, 0.14) : c.surface3 }}
    >
      <Ionicons name={on ? 'checkmark' : 'add'} size={15} color={on ? accent : c.textDim} />
      <Text style={{ fontFamily: fonts.medium, fontSize: 13.5, color: on ? c.text : c.textDim }}>{label}</Text>
    </Press>
  );
}

/** Tiny picture of what the block looks like on the dashboard. */
function Glyph({ id, on }: { id: string; on: boolean }) {
  const { c, accent } = useTheme();
  const col = on ? accent : c.textFaint;
  const soft = alpha(col, 0.3);
  return (
    <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: alpha(col, 0.1), alignItems: 'center', justifyContent: 'center' }}>
      {id === 'weekly' ? (
        <Svg width={26} height={26}>
          <Circle cx={13} cy={13} r={10} stroke={soft} strokeWidth={4} fill="none" />
          <Circle cx={13} cy={13} r={10} stroke={col} strokeWidth={4} strokeLinecap="round" fill="none" strokeDasharray="36 63" transform="rotate(-90 13 13)" />
        </Svg>
      ) : id === 'insights' ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 22 }}>
          {[9, 14, 11, 21].map((h, i) => (
            <View key={i} style={{ width: 4, height: h, borderRadius: 2, backgroundColor: i === 3 ? col : soft }} />
          ))}
        </View>
      ) : id === 'habits' ? (
        <View style={{ width: 25, flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>
          {[1, 0, 1, 1, 1, 1, 0, 1, 1].map((x, i) => (
            <View key={i} style={{ width: 6, height: 6, borderRadius: 2, backgroundColor: x ? col : soft }} />
          ))}
        </View>
      ) : (
        <Ionicons name={id === 'progress' ? 'trending-up' : 'body'} size={22} color={col} />
      )}
    </View>
  );
}

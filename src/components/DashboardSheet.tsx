import { Ionicons } from '@expo/vector-icons';
import { Modal, ScrollView, Switch, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';
import { orderedSections, tileKey } from '@/lib/dashboard';
import { useSettings } from '@/store/settings';
import { alpha, useTheme } from '@/theme';
import { Backdrop, SHEET_IN } from './Backdrop';
import { Button, Press, Txt } from './ui';

/** Bottom sheet behind the dashboard's sliders button: show / hide sections and tiles, move sections up and down. */
export function DashboardSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      {visible ? <Body onClose={onClose} /> : null}
    </Modal>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const order = useSettings((s) => s.dashOrder);
  const hidden = useSettings((s) => s.dashHidden);
  const set = useSettings((s) => s.set);
  const sections = orderedSections(order);
  const isDefault = order.length === 0 && hidden.length === 0;

  const toggle = (key: string) => {
    haptic.tap();
    set({ dashHidden: hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key] });
  };
  const move = (id: string, dir: -1 | 1) => {
    const ids = sections.map((s) => s.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    haptic.tap();
    set({ dashOrder: ids });
  };

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Backdrop onPress={onClose} />
      <Animated.View
        entering={SHEET_IN}
        style={{
          maxHeight: '82%',
          backgroundColor: c.surface,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          borderWidth: 1,
          borderColor: c.border,
          paddingTop: 12,
          paddingBottom: insets.bottom + 12,
        }}
      >
        <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 14 }} />
        <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Txt variant="label" color={accent}>
              DASHBOARD
            </Txt>
            <Txt variant="h1" style={{ marginTop: 4 }}>
              CUSTOMIZE
            </Txt>
          </View>
          {!isDefault ? (
            <Press
              tapHaptic
              hitSlop={10}
              onPress={() => set({ dashOrder: [], dashHidden: [] })}
              style={{ marginBottom: 4 }}
            >
              <Txt variant="label" color={accent}>
                RESET
              </Txt>
            </Press>
          ) : null}
        </View>
        <Txt variant="small" color={c.textDim} style={{ paddingHorizontal: 20, marginTop: 8, marginBottom: 14 }}>
          Choose what the dashboard shows and in which order.
        </Txt>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 6 }} showsVerticalScrollIndicator={false}>
          {sections.map((s, i) => {
            const off = hidden.includes(s.id);
            return (
              <Animated.View
                key={s.id}
                layout={LinearTransition.springify().damping(20)}
                style={{ borderRadius: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: alpha(accent, off ? 0.05 : 0.14), alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={s.icon} size={18} color={off ? c.textFaint : accent} />
                  </View>
                  <Txt variant="title" style={{ flex: 1, opacity: off ? 0.5 : 1 }} numberOfLines={2}>
                    {s.title}
                  </Txt>
                  <Arrow icon="chevron-up" disabled={i === 0} onPress={() => move(s.id, -1)} />
                  <Arrow icon="chevron-down" disabled={i === sections.length - 1} onPress={() => move(s.id, 1)} />
                  <Toggle value={!off} onChange={() => toggle(s.id)} />
                </View>
                {s.tiles?.map((t) => {
                  const key = tileKey(s.id, t.id);
                  return (
                    <View
                      key={t.id}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingLeft: 60, paddingRight: 12, borderTopWidth: 1, borderTopColor: c.border, opacity: off ? 0.4 : 1 }}
                    >
                      <Txt variant="small" style={{ flex: 1 }}>
                        {t.title}
                      </Txt>
                      <Toggle value={!hidden.includes(key)} onChange={() => toggle(key)} disabled={off} />
                    </View>
                  );
                })}
              </Animated.View>
            );
          })}
        </ScrollView>
        <View style={{ paddingHorizontal: 20, marginTop: 14 }}>
          <Button label="DONE" icon="checkmark" onPress={onClose} />
        </View>
      </Animated.View>
    </View>
  );
}

function Arrow({ icon, disabled, onPress }: { icon: 'chevron-up' | 'chevron-down'; disabled?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      scaleTo={0.88}
      style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: c.surface3, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }}
    >
      <Ionicons name={icon} size={16} color={c.text} />
    </Press>
  );
}

function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c, accent } = useTheme();
  return <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: accent, false: c.surface3 }} thumbColor="#FFFFFF" />;
}

import type { ReactNode } from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import type { Equip } from '@/data/exerciseTypes';

/** Line icon of a piece of gym equipment, drawn on a 24 × 24 grid. */
export function EquipIcon({ equip, size = 24, color }: { equip: Equip; size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[equip](color)}
    </Svg>
  );
}

const SHAPES: Record<Equip, (color: string) => ReactNode> = {
  barbell: () => (
    <>
      <Path d="M1.5 12h2M9 12h6M20.5 12h2" />
      <Rect x={3.5} y={5.5} width={3} height={13} rx={1.2} />
      <Rect x={6.5} y={8} width={2.5} height={8} rx={1} />
      <Rect x={15} y={8} width={2.5} height={8} rx={1} />
      <Rect x={17.5} y={5.5} width={3} height={13} rx={1.2} />
    </>
  ),
  dumbbell: () => (
    <G transform="rotate(-35 12 12)">
      <Path d="M9 12h6M1.5 10.5v3M22.5 10.5v3" />
      <Rect x={3.5} y={7} width={5.5} height={10} rx={1.6} />
      <Rect x={15} y={7} width={5.5} height={10} rx={1.6} />
    </G>
  ),
  cable: () => (
    <>
      <Path d="M5 2h14M12 2v1.5M12 8.5V14" />
      <Circle cx={12} cy={6} r={2.5} />
      <Path d="M12 14l-5 5.5M12 14l5 5.5M6 20.5h12" />
    </>
  ),
  machine: () => (
    <>
      <Path d="M12 2v5" />
      <Rect x={4.5} y={7} width={13} height={14.5} rx={1.6} />
      <Path d="M4.5 10.6h13M4.5 14.2h13M4.5 17.8h13M17.5 14.2H22" />
    </>
  ),
  smith: () => (
    <>
      <Path d="M6.5 2v19.5M17.5 2v19.5M4.5 21.5h4M15.5 21.5h4M6.5 2h11M1.5 11.5h21" />
      <Path d="M3.5 7.5v8M20.5 7.5v8" />
    </>
  ),
  bodyweight: () => (
    <>
      <Path d="M3 2.5h18" />
      <Circle cx={12} cy={6.6} r={2} />
      <Path d="M6.5 2.5l3 8.5h5l3-8.5M9.5 11l.7 5.5V22M14.5 11l-.7 5.5V22M10.2 16.5h3.6" />
    </>
  ),
  ezbar: () => (
    <>
      <Path d="M1.5 12h2M6.5 12h1.2l2-3 2.3 5.5L14.3 9l2 3h1.2M20.5 12h2" />
      <Rect x={3.5} y={6.5} width={3} height={11} rx={1.2} />
      <Rect x={17.5} y={6.5} width={3} height={11} rx={1.2} />
    </>
  ),
  kettlebell: () => (
    <>
      <Path d="M8 10.2L7 6.2C6.5 3.7 8 2.5 12 2.5s5.5 1.2 5 3.7l-1 4" />
      <Path d="M7.2 20.8a6.7 6.7 0 1 1 9.6 0c-.4.4-1 .7-1.6.7H8.8c-.6 0-1.2-.3-1.6-.7z" />
    </>
  ),
  band: () => (
    <G transform="rotate(-35 12 12)">
      <Rect x={1.5} y={7.5} width={21} height={9} rx={4.5} />
      <Rect x={4.5} y={10.5} width={15} height={3} rx={1.5} />
    </G>
  ),
  cardio: () => <Path d="M1.5 12.5h4l2.5-7 4.5 13 3-8.5 1.3 2.5h5.7" />,
  other: (color) => (
    <>
      <Circle cx={5} cy={12} r={1.4} fill={color} />
      <Circle cx={12} cy={12} r={1.4} fill={color} />
      <Circle cx={19} cy={12} r={1.4} fill={color} />
    </>
  ),
};

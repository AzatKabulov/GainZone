import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

import { mix } from '@/components/kit';
import type { Figure, Pt } from '@/data/stretches';
import { useTheme } from '@/theme';

const FLOOR = 187;

/** Straight through every joint. */
const limb = (p: Pt[]) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');

/** Three points make one smooth bend that passes through the middle one. */
function curve(p: Pt[]): string {
  if (p.length !== 3) return limb(p);
  const [a, b, d] = p;
  const cx = 2 * b[0] - (a[0] + d[0]) / 2;
  const cy = 2 * b[1] - (a[1] + d[1]) / 2;
  return `M${a[0]} ${a[1]} Q${cx} ${cy} ${d[0]} ${d[1]}`;
}

/** The person doing a stretch, drawn from its joints. `mirror` is the other side. */
export function StretchFigure({ fig, size, mirror = false }: { fig: Figure; size: number; mirror?: boolean }) {
  const { c, accent, isDark } = useTheme();
  const near = isDark ? '#E4DFD5' : '#A8A49A';
  const far = fig.front ? near : mix(near, c.bgElevated, 0.55);
  const line = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const [nearArm, farArm] = fig.arms;
  const [nearLeg, farLeg] = fig.legs;
  const prop = { stroke: c.borderStrong, strokeWidth: 4, strokeLinecap: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <G transform={mirror ? 'translate(200 0) scale(-1 1)' : undefined}>
        {fig.prop === 'mat' ? <Rect x={12} y={12} width={176} height={180} rx={22} fill={c.surface2} /> : <Line x1={10} x2={190} y1={FLOOR} y2={FLOOR} {...prop} />}
        {fig.prop === 'wall-left' || fig.prop === 'door' ? <Line x1={fig.prop === 'door' ? 42 : 22} x2={fig.prop === 'door' ? 42 : 22} y1={14} y2={FLOOR} {...prop} /> : null}
        {fig.prop === 'wall-right' || fig.prop === 'door' ? <Line x1={fig.prop === 'door' ? 158 : 164} x2={fig.prop === 'door' ? 158 : 164} y1={14} y2={FLOOR} {...prop} /> : null}
        {farArm ? <Path d={limb(farArm)} stroke={far} strokeWidth={10} {...line} /> : null}
        {farLeg ? <Path d={limb(farLeg)} stroke={far} strokeWidth={14} {...line} /> : null}
        <Path d={limb(nearLeg)} stroke={near} strokeWidth={14} {...line} />
        <Path d={curve(fig.body)} stroke={near} strokeWidth={fig.front ? 29 : 25} {...line} />
        <Circle cx={fig.head[0]} cy={fig.head[1]} r={13} fill={near} />
        <Path d={limb(nearArm)} stroke={c.bgElevated} strokeWidth={13.5} {...line} />
        <Path d={limb(nearArm)} stroke={near} strokeWidth={10} {...line} />
        {fig.feel.map((p, i) => (
          <G key={i}>
            <Path d={curve(p)} stroke={accent} strokeOpacity={0.28} strokeWidth={15} {...line} />
            <Path d={curve(p)} stroke={accent} strokeWidth={6.5} {...line} />
          </G>
        ))}
      </G>
    </Svg>
  );
}

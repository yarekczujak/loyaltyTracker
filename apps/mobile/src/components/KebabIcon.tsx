import React from 'react';
import Svg, {Circle, Ellipse, Path} from 'react-native-svg';

const OUTLINE = '#1E1510';

/** the wrap from the logo's troll hand, simplified - on the reward screen */
export function KebabIcon({size}: {size: number}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {/* the filling over the wrap's mouth */}
      <Path
        d="M20 42 Q24 22 38 30 Q46 14 58 26 Q72 16 80 42 Z"
        fill="#6E8B3D"
        stroke={OUTLINE}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <Circle cx={42} cy={34} r={7} fill="#C8452F" stroke={OUTLINE} strokeWidth={2.5} />
      <Ellipse cx={60} cy={35} rx={9} ry={6} fill="#8A4A2B" stroke={OUTLINE} strokeWidth={2.5} />
      {/* the tortilla */}
      <Path
        d="M18 42 L82 42 L58 90 Q50 97 42 90 Z"
        fill="#D99A4E"
        stroke={OUTLINE}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      {/* its folds */}
      <Path
        d="M30 56 Q50 62 70 56 M38 72 Q50 77 62 72"
        fill="none"
        stroke={OUTLINE}
        strokeWidth={3}
        strokeLinecap="round"
      />
    </Svg>
  );
}

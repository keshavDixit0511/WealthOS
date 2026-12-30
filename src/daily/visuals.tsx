import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { SvgXml, Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Progress, Txt, styles, useTheme } from '../ui';

const trees = [
  [333, 38, 2.4],
  [309, 60, 1.8],
  [294, 76, 1.18],
  [349, 46, 2.35],
  [226, 84, 1],
  [238, 78, 1.25],
  [191, 83, 1.4],
  [175, 76, 1.8],
];
const colours = {
  Emerald: ['#084B40', '#10725F', '#104C50'],
  Blue: ['#1a4269', '#417CBB', '#264876'],
  Purple: ['#493b78', '#7963b1', '#342950'],
  Orange: ['#793716', '#b96028', '#61361e'],
  Monochrome: ['#293437', '#556669', '#283438'],
};
export function Landscape({ label, title, progress }: { label: string; title: string; progress?: number }) {
  const { dark, compact, accent } = useTheme();
  const [base, sky, night] = colours[accent];
  const mono = accent === 'Monochrome';
  return (
    <View
      style={{
        backgroundColor: base,
        borderRadius: 22,
        padding: compact ? 13 : 18,
        overflow: 'hidden',
        minHeight: compact ? 88 : 103,
        justifyContent: 'center',
      }}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 354 116" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="fade" x1="0%" x2="100%" y1="0%" y2="0%">
              <Stop offset="0.58" stopColor={base} />
              <Stop offset="1" stopColor={base} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width={354} height={116} fill={dark ? night : sky} />
          {[86, 63, 43].map((r, i) => (
            <Circle key={r} cx={269} cy={42} r={r} fill="#fff" opacity={[0.05, 0.075, 0.14][i]} />
          ))}
          <Circle cx="269" cy="42" r="26" fill={mono ? '#f6f6f6' : dark ? '#f7e6ba' : '#ffe59f'} />
          {dark ? (
            <>
              <Circle cx="281" cy="34" r="24" fill={night} />
              <Path stroke="white" d="M222 14v6m-3-3h6m88 5v6m-3-3h6m-14 18v5m-2-2h5" />
            </>
          ) : (
            <Path
              stroke={base}
              strokeWidth={1.6}
              fill="none"
              strokeLinecap="round"
              d="M223 26q5 0 7 4q3-4 7-4m-28 9q3 0 5 3q2-3 5-3m76-18q3 0 5 3q2-3 5-3"
            />
          )}
          <Path d="M70 96L160 64 188 78 229 44 265 69 308 38 361 57V120H70Z" fill="#fff" opacity={0.39} />
          <Path d="M80 77L165 41 220 75 241 60 280 75 335 52 358 61V116H80Z" fill={sky} opacity={0.68} />
          <Path d="M80 65 Q150 39 211 73T354 55V116H80Z" fill={base} opacity={0.48} />
          <Path d="M145 78 Q195 80 222 89L278 82 310 87 354 84V120H145Z" fill="#fff" opacity={0.51} />
          <Path d="M222 93h60M238 98h34M224 103h21" stroke="#f9edbc" strokeWidth={1.2} />
          <Path d="M80 61Q187 73 241 116H80M246 116Q299 83 355 82V116Z" fill={base} />
          {trees.map(([x, y, z]) => (
            <Path
              key={x}
              transform={`translate(${x} ${y}) scale(${z})`}
              d="M0 0 -3 8 -1.5 8 -5 14 -2.5 14 -7 22 -1 22 -1 27 1 27 1 22 7 22 2.5 14 5 14 1.5 8 3 8Z"
              fill="#082529"
            />
          ))}
          <Rect width={246} height={116} fill="url(#fade)" />
        </Svg>
      </View>
      <View style={{ width: '62%', gap: 4 }}>
        <Txt variant="label" color="#D9ECE5">
          {label}
        </Txt>
        <Txt variant="metric" color="#fff" style={{ fontSize: 23, lineHeight: 29 }}>
          {title}
        </Txt>
        {progress !== undefined && (
          <View style={{ width: '78%', marginTop: 5 }}>
            <Progress height={7} track="#FFFFFF35" color="#D9F9E8" value={progress} />
          </View>
        )}
      </View>
    </View>
  );
}

export function Panel({ children, background = '#10483F' }: { children: ReactNode; background?: string }) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: background, overflow: 'hidden', borderWidth: 0, padding: 18, borderRadius: 22 },
      ]}
    >
      <View
        pointerEvents="none"
        style={{ position: 'absolute', right: -68, top: -35, transform: [{ rotate: '-32deg' }] }}
      >
        <Svg width={300} height={230}>
          {Array.from({ length: 22 }, (_, i) => (
            <Ellipse
              key={i}
              cx={154 + i * 2}
              cy={120 - i}
              rx={110 + i * 3}
              ry={65 + i * 2}
              fill="none"
              stroke="#ffffff"
              opacity={0.15}
              strokeWidth={0.9}
            />
          ))}
        </Svg>
      </View>
      {children}
    </View>
  );
}
export const FirstDay = () => (
  <SvgXml
    xml={`<svg viewBox="0 0 260 174" width="236" height="158" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="130" cy="152" rx="93" ry="9" fill="#49856c20"/><circle cx="124" cy="86" r="73" fill="#49856c20"/>
    <path d="M77 142Q30 127 35 84Q68 88 77 142M77 143Q45 76 76 63Q92 79 77 143" fill="#79bba1"/>
    <path d="M80 143L48 103M76 79L78 141" stroke="#175146" stroke-width="2"/>
    <g transform="rotate(9,144,90)"><rect x="100" y="36" width="98" height="111" rx="14" fill="#289077"/><rect x="92" y="30" width="98" height="111" rx="14" fill="#fff" stroke="#37645c" stroke-width="2"/>
    <rect x="92" y="30" width="98" height="28" rx="12" fill="#086853"/><path d="M92 45H190V58H92" fill="#086853"/>
    <path d="M112 23v16M169 23v16" stroke="#ffcc77" stroke-width="7" stroke-linecap="round"/>
    <path d="M123 78h47m-47 17h33m-33 17h27" stroke="#b9d1c9" stroke-width="5" stroke-linecap="round"/><path d="M103 76l4 4 7-8" stroke="#086853" fill="none" stroke-width="3"/><circle cx="108" cy="95" r="4" fill="#b9d1c9"/><circle cx="108" cy="112" r="4" fill="#b9d1c9"/></g>
    <circle cx="186" cy="127" r="24" fill="#ffcc77"/><path d="M175 127h22m-11-11v22" stroke="#41391b" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M37 56h16m-8-8v16m159-6h14m-7-7v14m-7 14h6" stroke="#39896A" stroke-width="2.5" stroke-linecap="round"/></svg>`}
  />
);

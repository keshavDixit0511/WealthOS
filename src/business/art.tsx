import Svg, { Circle, Path, Rect, G, Ellipse } from 'react-native-svg';
export function Storefront() {
  return (
    <Svg width="100%" height={224} viewBox="0 0 328 219">
      <Circle cx="160" cy="121" r="91" fill="#99DCC0" opacity=".4" />
      <Circle cx="242" cy="50" r="24" fill="#FFCE7A" />
      <Path
        d="M31 78h63c-2-9-9-11-18-11C73 48 51 51 48 66c-12 0-15 5-17 12M221 83h75c-3-7-8-10-17-10-8-15-28-14-32 1-10-4-20 0-26 9"
        fill="#fff"
        opacity=".86"
      />
      <Ellipse cx="161" cy="193" rx="138" ry="9" fill="#0A5845" opacity=".2" />
      <G strokeLinejoin="round" strokeLinecap="round">
        <Path d="M38 188Q5 150 21 142q13-8 27 37-10-64 7-62t4 55q16-45 27-28t-23 40" fill="#499D79" />
        <Path d="M257 188q-22-42-12-46t21 22q-9-58 10-55t0 58q20-44 30-34t-16 43q22-18 24-8t-20 22" fill="#539F7F" />
        <Path d="M83 190h161V85L162 64 83 85z" fill="#FFF2D3" stroke="#144F44" strokeWidth="3" />
        <Path d="M85 96h157v28L85 111z" fill="#F6D1A7" />
        <Path d="M99 124h71v51H99zM184 123h45v67h-45z" fill="#236F61" stroke="#124D42" strokeWidth="3" />
        <Path d="M105 130h59v39h-59zM190 129h33v36h-33z" fill="#9DDFC2" />
        <Path d="M111 151l16-16m-10 21 21-21m57 14 14-15m-8 20 15-15" stroke="white" opacity=".74" strokeWidth="3" />
        <Path d="M93 173h83v8H93zM80 188h168v6H80z" fill="#187257" stroke="#114C3F" strokeWidth="2.3" />
        <Circle cx="193" cy="174" r="3" fill="#ffd48c" />
        <Rect x="90" y="47" width="148" height="33" rx="7" fill="#075445" stroke="#114C3F" strokeWidth="2" />
        <Path d="M147 63h10l4-8 6 16 4-9h11" stroke="#fcfff1" strokeWidth="3.5" fill="none" />
        <Path d="M91 78h146l23 22H68z" fill="#FFECD4" />
        <Path d="M91 78h21l-16 22H68zm42 0h21l-3 22h-27zm41 0h21l10 22h-28zm42 0h21l23 22h-27z" fill="#F1885B" />
        <Path
          d="M68 100q0 15 14 15t14-15q0 15 14 15t14-15q0 15 13.5 15t13.5-15q0 15 13 15t13-15q0 15 14 15t14-15q0 15 14 15t14-15q0 15 13.5 15t13.5-15"
          fill="#FFEDD8"
        />
        <Path
          d="M68 100q0 15 14 15t14-15m28 0q0 15 13.5 15t13.5-15m26 0q0 15 14 15t14-15m28 0q0 15 13.5 15t13.5-15"
          fill="#DF6341"
        />
        <Path
          d="M68 100l23-22h146l23 22q0 15-13.5 15T233 100q0 15-14 15t-14-15q0 15-14 15t-14-15q0 15-13 15t-13-15q0 15-13.5 15T124 100q0 15-14 15t-14-15q0 15-14 15t-14-15"
          stroke="#144F44"
          strokeWidth="2.3"
          fill="none"
        />
        <Rect x="51" y="163" width="35" height="30" rx="3" fill="#FFC06D" stroke="#144F44" strokeWidth="2.4" />
        <Path d="M60 166v-6c0-11 17-11 17 0v6" fill="none" stroke="#144F44" strokeWidth="2.4" />
        <Path d="M242 167h39l-5 26h-29z" fill="#F58B63" stroke="#144F44" strokeWidth="2.5" />
        <Path d="M262 167q-38-33-17-36 9 1 16 26 3-27 15-26t-11 36" fill="#10705A" />
      </G>
    </Svg>
  );
}
export function Waves() {
  return (
    <Svg width={170} height={145} style={{ position: 'absolute', bottom: 0, right: 0 }} pointerEvents="none">
      {Array.from({ length: 19 }, (_, i) => (
        <Path
          key={i}
          d={`M${5 + i * 4} 150C${70 + i * 3} ${140 - i * 3} ${60 + i * 4} ${14 - i * 3} 181 ${30 - i * 4}`}
          stroke="#9ff0c5"
          strokeOpacity={0.17}
          fill="none"
        />
      ))}
    </Svg>
  );
}

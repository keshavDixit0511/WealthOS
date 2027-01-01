import { useIsFocused } from 'expo-router';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useRef, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, useColorScheme, useWindowDimensions, type TextInputProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Line, Polygon, Polyline, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useStore } from './store';

const palettes = {
 dark:{bg:'#101616',panel:'#1B2323',text:'#F2F7F5',sub:'#B0BEBB',line:'#2C3837',muted:'#263130',gold:'#82E7BE',ink:'#0D2B25',info:'#9ABFFF',purple:'#C1AAFF',amber:'#FFB176',bad:'#FF97A6',teal:'#7DDCEA',good:'#82E7BE',hero:'#123831',warm:'#40311E',warmText:'#F6DFB1',tint:'#294339'},
 light:{bg:'#F4F6F4',panel:'#FFFFFF',text:'#192B29',sub:'#586C68',line:'#E1E7E4',muted:'#E9EEEC',gold:'#066C54',ink:'#FFFFFF',info:'#245CBB',purple:'#7152BA',amber:'#A74A16',bad:'#B43346',teal:'#057384',good:'#066C54',hero:'#EAF3EF',warm:'#FFECD6',warmText:'#773D09',tint:'#E6F0EE'}
};
export const accentColours={Emerald:['#066C54','#82E7BE'],Blue:['#235AC1','#98BCFF'],Purple:['#7152BA','#C1AAFF'],Orange:['#A74A16','#FFB176'],Monochrome:['#192B29','#F2F7F5']};
type Accent=keyof typeof accentColours;
const themes=new Map<string,typeof palettes.light>();
function palette(dark:boolean,oled:boolean,accent:Accent){
 const key=(oled?'oled':dark?'dark':'light')+accent;
 const existing=themes.get(key);
 if(existing)return existing;
 const base=dark?palettes.dark:palettes.light;
 const gold=accentColours[accent][dark?1:0],panel=oled?'#101313':base.panel;
 const tint='#'+[1,3,5].map(i=>{
 const a=parseInt(gold.slice(i,i+2),16),p=parseInt(panel.slice(i,i+2),16);
 return Math.round(p+(a-p)*(dark?.14:.1)).toString(16).padStart(2,'0')
 }).join('');
 const result={...base,...(oled?{bg:'#000000',line:'#2B3130',muted:'#191E1E'}:{}),panel,gold,tint};
 themes.set(key,result);
 return result;
}
export type Palette = typeof palettes.dark;
export const fonts = { regular: 'Manrope_400Regular', medium: 'Manrope_600SemiBold', bold: 'Manrope_700Bold', heavy: 'Manrope_800ExtraBold', title: 'Manrope_800ExtraBold' };
export type IconName = ComponentProps<typeof Ionicons>['name'];
export function useTheme() {
  const {theme,accent='Emerald',compact} = useStore(state => state.data.profile);
  const system = useColorScheme();
  const dark = theme === 'OLED' || theme === 'Dark' || (theme === 'System' && system !== 'light');
  return { c: palette(dark,theme==='OLED',accent), dark, compact:!!compact, accent };
}
export function pulse() {
  if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
}
const glyphs:Partial<Record<IconName,ComponentProps<typeof Feather>['name']>>={
 'home-outline':'home',home:'home','grid-outline':'grid',grid:'grid','layers-outline':'layers',layers:'layers','time-outline':'clock',time:'clock',add:'plus','add-outline':'plus','notifications-outline':'bell','calendar-outline':'calendar','calendar-number-outline':'calendar','book-outline':'book-open','wallet-outline':'credit-card','timer-outline':'watch','briefcase-outline':'briefcase','storefront-outline':'shopping-bag','shield-checkmark-outline':'check-circle','stats-chart-outline':'bar-chart-2','settings-outline':'settings','options-outline':'sliders','search-outline':'search','checkmark-circle-outline':'check-circle','repeat-outline':'repeat','play-outline':'play','chevron-forward':'chevron-right','chevron-back':'chevron-left','close':'x','create-outline':'edit-3','checkmark':'check','archive-outline':'archive','trash-outline':'trash-2'
};
export function Icon({ name, size = 21, color }: { name: IconName; size?: number; color?: string }) {
  const { c } = useTheme();
  const glyph=glyphs[name];
  if(glyph)return <Feather name={glyph} size={size} color={color??c.text} accessible={false}/>;
  return <Ionicons name={name} size={size} color={color ?? c.text} accessible={false} />;
}
export function useReduceMotion() {
  const preference=useStore(s=>s.data.daily?.layout?.reduce);
  const [reduce, set] = useState(Platform.OS === 'web' && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(set);
    const event = AccessibilityInfo.addEventListener('reduceMotionChanged', set);
    return () => event.remove();
  }, []);
  return reduce || !!preference;
}
export function Motion({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const reduce = useReduceMotion();
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) { value.setValue(1); return; }
    const animation = Animated.timing(value, { toValue: 1, delay, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [value, delay, reduce]);
  return <Animated.View style={{ opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }] }}>{children}</Animated.View>;
}
export function Txt({ children, variant = 'body', color, style, lines }: {
  children: ReactNode; variant?: 'body' | 'small' | 'label' | 'title' | 'heading' | 'metric' | 'display'; color?: string;
  style?: ComponentProps<typeof Text>['style']; lines?: number;
}) {
  const { c } = useTheme();
  const large=useStore(s=>s.data.daily?.layout?.large);
  const font=text[variant];
  return <Text numberOfLines={lines} style={[{ color: color ?? c.text }, font, large && {fontSize:font.fontSize+2,lineHeight:font.lineHeight+3}, style]}>{children}</Text>;
}
const text = StyleSheet.create({
  body: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21,letterSpacing:-0.22 },
  small: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18,letterSpacing:-0.1 },
  label: { fontFamily: fonts.heavy, fontSize: 10, letterSpacing: 1.55, lineHeight: 16 },
  title: { fontFamily: fonts.title, fontSize: 27, letterSpacing: -1.1, lineHeight: 34 },
  heading: { fontFamily: fonts.title, fontSize: 18, letterSpacing: -0.48, lineHeight: 24 },
  metric: { fontFamily: fonts.heavy, fontSize: 25, letterSpacing: -1, lineHeight: 31, fontVariant: ['tabular-nums'] },
  display: { fontFamily: fonts.title, fontSize: 48, lineHeight: 54, letterSpacing: -1.7 },
});
export function Button({ label, onPress, icon, mode = 'gold', disabled = false }: {
  label: string; onPress: () => void; icon?: IconName; mode?: 'gold' | 'secondary' | 'danger' | 'text'; disabled?: boolean;
}) {
  const { c } = useTheme();
  const color = mode === 'gold' ? c.ink : mode === 'danger' ? c.bad : c.gold;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    onPress={() => { pulse(); onPress(); }}
    style={({ pressed }) => [styles.button, {
      backgroundColor: mode === 'gold' ? c.gold : mode === 'secondary' ? c.tint : mode === 'danger' ? c.bad+'14' : 'transparent',
      borderColor: 'transparent',
      opacity: disabled ? 0.45 : pressed ? 0.78 : 1, transform: [{ scale: pressed ? 0.98 : 1 }],
    }]}>
    {icon && <Icon name={icon} color={color} size={18} />}
    <Txt variant="small" color={color} style={{ flexShrink:1,textAlign:'center',fontFamily: fonts.heavy,fontSize: mode==='text'?13:15 }}>{label}</Txt>
  </Pressable>;
}
export function IconButton({ name, label, onPress, color }: { name: IconName; label: string; onPress: () => void; color?: string }) {
  const { c } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={() => { pulse(); onPress(); }}
    style={({ pressed }) => ({ width: 40, height: 40, opacity: pressed ? 0.65 : 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.panel, borderColor: c.line, borderWidth: 1, borderRadius: 20 })}>
    <Icon name={name} color={color ?? c.text} size={18} />
  </Pressable>;
}
export function Card({ children, style, onPress, label }: { children: ReactNode; style?: ViewStyle; onPress?: () => void; label?: string }) {
  const { c } = useTheme();
  const compact=useStore(s=>s.data.profile.compact);
  const cardStyle = [styles.card,{ backgroundColor:c.panel,borderColor:c.line,boxShadow:'0 3px 10px #0b382006'},compact&&{padding:11,gap:6},style];
  return onPress ?
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { pulse(); onPress(); }}
      style={({ pressed }) => [...cardStyle, { opacity: pressed ? 0.77 : 1 }]}>{children}</Pressable> :
    <View style={cardStyle}>{children}</View>;
}
export function Hero({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <LinearGradient colors={[c.tint,c.panel]}
    start={{ x: 0.08, y: 0 }} end={{ x: 0.9, y: 1 }}
    style={[styles.card, { padding: 20, borderColor: c.line, overflow: 'hidden', borderRadius: 22 }]}>
    <View pointerEvents="none" style={{ position: 'absolute', height: 282, width: 282, borderRadius: 141, borderWidth: 1, borderColor: c.gold + '22', right: -86, top: -108 }} />
    <View pointerEvents="none" style={{ position: 'absolute', height: 235, width: 235, borderRadius: 118, borderWidth: 1, borderColor: c.gold + '18', right: -58, top: -82 }} />
    {children}
  </LinearGradient>;
}
export function Badge({ label, color }: { label: string; color?: string }) {
  const { c } = useTheme();
  const tint = color ?? c.gold;
  return <View style={{ alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: tint + '1C' }}>
    <Txt variant="small" color={tint} style={{ fontFamily:fonts.heavy,fontSize:11.5 }}>{label}</Txt>
  </View>;
}
export function Screen({ title, subtitle, action, children, compactTitle }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; compactTitle?: boolean }) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const { c,compact } = useTheme();
  return <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: c.bg, display: focused ? 'flex' : 'none' }} accessibilityElementsHidden={!focused} importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'} contentContainerStyle={{ alignItems: 'center', paddingTop: insets.top + 14, paddingBottom: 52 }}>
    <View style={[styles.container,compact&&{gap:10},width<360&&{paddingHorizontal:13}]}>
      {!!title && <View style={styles.between}>
        <View style={{ flex: 1 }}>
          <Txt variant="title" style={compactTitle && width < 430 ? { fontSize: 24, lineHeight: 31, letterSpacing: -0.9 } : undefined}>{title}</Txt>
          {!!subtitle && <Txt variant="small" color={c.sub} style={{ marginTop: 3 }}>{subtitle}</Txt>}
        </View>
        {action}
      </View>}
      {children}
    </View>
  </ScrollView>;
}
export function Section({ title, action }: { title: string; action?: ReactNode }) {
  return <View style={styles.between}><Txt variant="heading" style={{ flex: 1 }}>{title}</Txt>{action}</View>;
}
export function Row({ title, body, icon, color, end, endAction, onPress, onLongPress, hint }: {
  title: string; body?: string; icon?: IconName; color?: string; end?: ReactNode; endAction?: ReactNode; onPress?: () => void; onLongPress?:()=>void; hint?:string;
}) {
  const { c } = useTheme();
  const compact=useStore(s=>s.data.profile.compact);
  const row=[styles.row,compact&&{minHeight:48,paddingVertical:4}];
  const content = <>{icon && <View style={[styles.tileIcon, { backgroundColor: (color ?? c.gold) + '1B' }]}><Icon name={icon} size={18} color={color ?? c.gold} /></View>}
    <View style={{ flex: 1 }}><Txt style={{ fontFamily: fonts.bold }}>{title}</Txt>{!!body && <Txt variant="small" color={c.sub}>{body}</Txt>}</View>
    {end ?? (onPress && !endAction && <Icon name="chevron-forward" size={16} color={c.sub} />)}</>;
  if (!onPress) return <View style={row}>{content}</View>;
  const item = <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint??body} onPress={onPress} onLongPress={onLongPress}
    style={({ pressed }) => [row, { flex: endAction ? 1 : undefined, opacity: pressed ? 0.64 : 1 }]}>{content}</Pressable>;
  return endAction ? <View style={styles.between}>{item}{endAction}</View> : item;
}
export function Field({label,style,onFocus,onBlur,...props}: TextInputProps & {label:string}) {
  const {c}=useTheme();
  const large=useStore(s=>s.data.daily?.layout?.large);
  const [active,set]=useState(false);
  const {fontScale,width}=useWindowDimensions();
  const above=label.length*(large?8:7)*fontScale>width-110;
  return <View style={{paddingTop:above?0:9}}>
    {above&&<Txt variant="small" color={c.sub} style={{marginBottom:5}}>{label}</Txt>}
    <TextInput {...props} accessibilityLabel={props.accessibilityLabel??label} placeholderTextColor={c.sub} selectionColor={c.gold}
     onFocus={e=>{set(true);onFocus?.(e)}} onBlur={e=>{set(false);onBlur?.(e)}}
     style={[styles.input,{backgroundColor:c.panel,borderColor:active?c.gold:c.sub+'66',borderWidth:active?1.7:1,color:c.text,fontSize:large?18:15,minHeight:props.multiline?105:55}, props.multiline&&{textAlignVertical:'top'},style]}/>
    {!above&&<View pointerEvents="none" style={{position:'absolute',top:0,left:11,maxWidth:'91%',paddingHorizontal:5,backgroundColor:c.panel,borderRadius:5}}><Txt lines={1} variant="small" color={active?c.gold:c.sub} style={{fontFamily:fonts.bold,fontSize:large?14:12}}>{label}</Txt></View>}
  </View>
}
export function Segments({ options, value, select }: { options: readonly string[]; value: string; select: (value: string) => void }) {
  const { c } = useTheme();
  return <View style={styles.wrap}>{options.map(item => {
    const active = value === item;
    return <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={item}
      onPress={() => { pulse(); select(item); }}
      style={({ pressed }) => ({ borderRadius: 10, minHeight: 48, backgroundColor: active ? c.tint : c.muted,
        borderWidth: 1, borderColor: active ? c.gold : c.line, paddingHorizontal: 12, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Txt variant="small" color={active ? c.gold : c.sub} style={{ fontFamily: active ? fonts.heavy : fonts.medium }}>{item}</Txt>
    </Pressable>;
  })}</View>;
}
const SheetBack = createContext<{ current: (() => void) | undefined } | null>(null);
export function useSheetBack(back?: () => void) {
  const handlerRef = useContext(SheetBack);
  useEffect(() => {
    if (!handlerRef) return;
    handlerRef.current = back;
    return () => { handlerRef.current = undefined; };
  }, [handlerRef, back]);
}
export function Sheet({ title, close, children, footer }: { title: string; close: () => void; children: ReactNode; footer?: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const back = useRef<(() => void) | undefined>(undefined);
  return <Modal visible animationType={reduce ? 'none' : 'slide'} transparent onRequestClose={() => (back.current ?? close)()}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
      <Pressable accessibilityLabel="Dismiss dialog" style={[StyleSheet.absoluteFill, { backgroundColor:'#04171576' }]} onPress={close} />
      <View accessibilityViewIsModal style={{ backgroundColor: c.panel, borderColor: c.line, borderWidth: 1, width: '100%', maxWidth: 620,
        borderTopLeftRadius: 29, borderTopRightRadius: 29, maxHeight: '91%', paddingHorizontal: 18, paddingTop: 14, paddingBottom: Math.max(insets.bottom, 14) }}>
        <View style={{ height: 4, width: 36, borderRadius: 3, alignSelf: 'center', marginBottom: 10, backgroundColor: c.line }} />
        <View style={[styles.between, { marginBottom: 12 }]}><Txt variant="heading" style={{ flex: 1,fontSize:22,lineHeight:29 }}>{title}</Txt><IconButton name="close" label="Close dialog" onPress={close} /></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 13, paddingBottom: 12 }}><SheetBack.Provider value={back}>{children}</SheetBack.Provider></ScrollView>
        {footer}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
export function Empty({ icon = 'file-tray-outline', title, body }: { icon?: IconName; title: string; body: string }) {
  const { c } = useTheme();
  return <Card style={{ alignItems: 'center', paddingVertical: 22 }}><Icon name={icon} color={c.gold} /><Txt variant="heading">{title}</Txt>
    <Txt variant="small" color={c.sub} style={{ textAlign: 'center' }}>{body}</Txt></Card>;
}
export function Progress({ value, color, track, height = 7 }: {track?:string; value: number; color?: string; height?: number }) {
  const { c } = useTheme();
  const reduce = useReduceMotion();
  const [animated] = useState(() => new Animated.Value(Math.max(0, Math.min(1, value))));
  useEffect(() => {
    const target = Math.max(0, Math.min(1, value));
    if (reduce || Platform.OS === 'web') { animated.setValue(target); return; }
    const animation = Animated.timing(animated, { toValue: target, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [animated, value, reduce]);
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.max(0, Math.min(100, Math.round(value * 100))) }}
    style={{ height, backgroundColor: track??c.line, borderRadius: height, overflow: 'hidden' }}>
    <Animated.View style={{ height, width: animated.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), backgroundColor: color ?? c.gold, borderRadius: height }} />
  </View>;
}
const RingArc = Animated.createAnimatedComponent(Circle);
export function Ring({ progress, center, label, size = 128, colors }: {
  progress: number; center: string; label: string; size?: number;
  colors?: { accent: string; track: string; text: string; label: string };
}) {
  const { c } = useTheme();
  const reduce = useReduceMotion();
  const radius = size / 2 - 10;
  const length = radius * 2 * Math.PI;
  const [animated] = useState(() => new Animated.Value(length * (1 - Math.min(1, Math.max(0, progress)))));
  useEffect(() => {
    const target = length * (1 - Math.min(1, Math.max(0, progress)));
    if (reduce || Platform.OS === 'web') { animated.setValue(target); return; }
    const animation = Animated.timing(animated, { toValue: target, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [animated, progress, length, reduce]);
  return <View accessible accessibilityLabel={center + ' ' + label} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors?.track ?? c.gold + '2A'} strokeWidth={10} fill="none" />
      {!!label && <Circle cx={size / 2} cy={size / 2} r={radius - 12} stroke={colors?.track ?? c.gold + '20'} strokeDasharray="1,5" strokeWidth={2} fill="none" />}
      {progress > 0 && <RingArc cx={size / 2} cy={size / 2} r={radius} stroke={colors?.accent ?? c.gold} strokeWidth={10} strokeLinecap="round" strokeDasharray={length}
        strokeDashoffset={animated as never} rotation={-90} originX={size / 2} originY={size / 2} fill="none" />}
      <Circle cx={size / 2} cy={10} r={3} fill={colors?.accent ?? c.gold} />
    </Svg>
    <Txt variant="metric" color={colors?.text} style={{ fontSize: size < 100 ? 20 : 30, lineHeight: size < 100 ? 24 : 36 }}>{center}</Txt>{!!label && <Txt variant="label" color={colors?.label ?? c.sub} style={{ fontSize: 8, letterSpacing: 0.85 }}>{label}</Txt>}
  </View>;
}
export function Trend({ values, label, color }: { values: number[]; label: string; color?: string }) {
  const { c } = useTheme();
  const ink = color ?? c.gold;
  if (!values.length) return <Txt variant="small" color={c.sub}>Log data to see a trend.</Txt>;
  const low = Math.min(...values);
  const span = Math.max(1, Math.max(...values) - low);
  const points = values.map((value, index) => [values.length === 1 ? 150 : 8 + index * 284 / (values.length - 1), 84 - (value - low) / span * 69]);
  const path = points.map(pair => pair.join(',')).join(' ');
  const [lastX, lastY] = points[points.length - 1];
  return <Svg accessible accessibilityLabel={label} width="100%" height={105} viewBox="0 0 300 100" preserveAspectRatio="none">
    <Defs><SvgGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={ink} stopOpacity="0.26" /><Stop offset="1" stopColor={ink} stopOpacity="0" /></SvgGradient></Defs>
    {[17, 39, 61, 84].map(y => <Line key={y} x1={0} x2={300} y1={y} y2={y} stroke={c.line} strokeDasharray="4 5" />)}
    <Polygon points={`${points[0][0]},95 ${path} ${lastX},95`} fill="url(#trendFill)" />
    <Polyline points={path} stroke={ink} strokeWidth={2.4} fill="none" strokeLinejoin="round" />
    <Circle cx={lastX} cy={lastY} r={4} fill={ink} />
  </Svg>;
}
export function useWide() { return useWindowDimensions().width >= 800; }
export const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: 680, paddingHorizontal: 18, gap: 14 },
  card: { padding: 15, borderRadius: 20, borderWidth: 1, gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: 11, paddingVertical: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tileIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  button: { flexDirection: 'row', borderWidth: 1, paddingHorizontal: 13, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 15 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, fontFamily: fonts.medium, fontSize: 15 },
  stack: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});

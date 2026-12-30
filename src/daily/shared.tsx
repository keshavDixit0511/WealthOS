import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { labelDate, todayKey } from '../domain';
import { readable, useDialog } from '../forms';
import { useStore } from '../store';
import { Button, Icon, Txt, fonts, styles, useTheme } from '../ui';
import { schedule } from './plans';
import type { Action, Plan } from './schema';

const readClock = (zone?: string) => (zone ? todayKey(zone) : Math.floor(Date.now() / 60000));
function useClock(zone: string): string;
function useClock(): number;
function useClock(zone?: string) {
  const [value, set] = useState(() => readClock(zone));
  useEffect(() => {
    const refresh = () => set(readClock(zone));
    refresh();
    const timer = setInterval(refresh, 30000);
    const sub = AppState.addEventListener('change', refresh);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [zone]);
  return value;
}
export function useToday() {
  return useClock(useStore((s) => s.data.profile.zone));
}
export function useMinute() {
  return useClock() * 60000;
}
export const dateText = (day: string) => labelDate(day, { day: 'numeric', month: 'short', year: 'numeric' });
export const range = (p: Plan) => dateText(p.start) + (p.end ? ' – ' + dateText(p.end) : ' onwards');
export const summary = (a: Action) =>
  [a.mode === 'Tick it off' ? '' : [a.target, a.unit].filter(Boolean).join(' '), schedule(a), a.time]
    .filter(Boolean)
    .join(' · ');
export function Hills() {
  return (
    <View style={{ borderRadius: 20, overflow: 'hidden', aspectRatio: 2.4 }}>
      <Svg viewBox="0 0 360 150" width="100%" height="100%">
        <Rect width="360" height="150" fill="#E2F1E5" />
        <Circle cx="219" cy="49" r="36" fill="#FFCA68" />
        <Path d="M0 66 Q83 116 180 76 T360 52 V150 H0Z" fill="#BBDDB9" />
        <Path d="M0 106 Q147 38 360 132 V150 H0Z" fill="#80B99D" />
        <Path d="M0 111 C100 88 138 191 360 108 V150 H0Z" fill="#2D7964" />
        <Path d="M121 29 l8 5 9 -6 M148 18 l6 4 6 -4" stroke="#215A49" strokeWidth="2.2" fill="none" />
      </Svg>
    </View>
  );
}
export function Switcher<T extends string>({
  options,
  value,
  select,
}: {
  options: readonly T[];
  value: T;
  select: (v: T) => void;
}) {
  const { c } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  return (
    <View style={{ backgroundColor: c.muted, flexDirection: 'row', flexWrap: 'wrap', borderRadius: 14, padding: 4 }}>
      {options.map((o) => (
        <Pressable
          key={o}
          accessibilityRole="button"
          accessibilityLabel={o}
          aria-selected={value === o}
          onPress={() => select(o)}
          style={{
            flexGrow: 1,
            flexBasis:
              options.length === 5 && width / fontScale < 365
                ? '33%'
                : width / fontScale < 355 && options.length > 3
                  ? '50%'
                  : 0,
            minHeight: 40,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 11,
            backgroundColor: value === o ? c.panel : 'transparent',
          }}
        >
          <Txt
            variant="small"
            color={value === o ? c.gold : c.sub}
            style={{ fontFamily: fonts.heavy, fontSize: options.length > 4 ? 12 : 13, textAlign: 'center' }}
          >
            {o}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}
export function Hint({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c.tint, padding: 14, gap: 5, borderRadius: 14 }}>
      <Txt variant="small" color={c.gold}>
        {children}
      </Txt>
    </View>
  );
}
export function Choice({
  title,
  value,
  open,
  icon,
}: {
  title: string;
  value?: string;
  open: () => void;
  icon?: React.ComponentProps<typeof Icon>['name'];
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={value}
      onPress={open}
      style={[styles.between, { minHeight: 48, paddingVertical: 5 }]}
    >
      {icon && <Icon name={icon} size={19} color={c.gold} />}
      <Txt style={{ flex: 1, fontFamily: fonts.bold }}>{title}</Txt>
      {value && (
        <Txt variant="small" color={c.sub} style={{ flexShrink: 1, textAlign: 'right', maxWidth: '53%' }}>
          {value}
        </Txt>
      )}
      <Icon name="chevron-forward" size={16} color={c.sub} />
    </Pressable>
  );
}
export function Footer({
  back,
  label,
  run,
  disabled,
}: {
  back?: () => void;
  label: string;
  run: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.between}>
      {back && <Button mode="secondary" label="Back" onPress={back} />}
      <View style={{ flex: 1 }}>
        <Button label={label} disabled={disabled} onPress={run} />
      </View>
    </View>
  );
}
export function useSubmit() {
  const { close } = useDialog();
  const [error, set] = useState('');
  const busy = useRef(false);
  async function submit(change: () => Promise<void>, after = close) {
    if (busy.current) return;
    busy.current = true;
    try {
      await change();
      after();
    } catch (e) {
      set(readable(e));
    } finally {
      busy.current = false;
    }
  }
  const { c } = useTheme();
  return { submit, fail: set, error: error ? <Txt color={c.bad}>{error}</Txt> : null };
}

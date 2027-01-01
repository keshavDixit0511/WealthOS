import { useState, type ReactNode } from 'react';
import { Pressable, TextInput, View, Keyboard } from 'react-native';
import { labelDate, validDay } from '../domain';
import { Button, Field, Icon, Sheet, Txt, fonts, styles, useTheme, type IconName } from '../ui';
import { Dates } from '../pickers';
import { useToday } from '../daily/shared';

export function Group({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.between}>
        <Txt variant="heading" style={{ flex: 1, fontSize: 17, lineHeight: 23 }}>
          {title}
        </Txt>
        {aside}
      </View>
      {children}
    </View>
  );
}

export function Choices({
  items,
  value,
  select,
  icons,
  wrap = false,
}: {
  items: readonly string[];
  value: string | string[];
  select: (v: string) => void;
  icons?: IconName[];
  wrap?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.wrap}>
      {items.map((item, i) => {
        const on = Array.isArray(value) ? value.includes(item) : item === value;
        return (
          <Pressable
            key={item}
            accessibilityRole="button"
            accessibilityLabel={item}
            aria-selected={on}
            onPress={() => {
              Keyboard.dismiss();
              select(item);
            }}
            style={{
              flexBasis: icons ? '30%' : wrap || items.length > 4 ? 'auto' : 0,
              flexGrow: wrap ? 0 : 1,
              maxWidth: '100%',
              minHeight: icons ? 68 : 44,
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: wrap ? 12 : 4,
              paddingVertical: 6,
              backgroundColor: on ? c.tint : c.bg,
              borderWidth: on ? 1.5 : 1,
              borderColor: on ? c.gold : c.line,
              borderRadius: 13,
            }}
          >
            {icons && <Icon name={icons[i]} color={on ? c.gold : c.text} />}
            <Txt variant="small" color={on ? c.gold : c.text} style={{ textAlign: 'center', fontFamily: fonts.bold }}>
              {item}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
export function Option({
  icon,
  label,
  value,
  onPress,
  color,
}: {
  icon: IconName;
  label: string;
  value?: string;
  onPress: () => void;
  color?: string;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={value}
      onPress={onPress}
      style={[
        styles.between,
        { backgroundColor: c.bg, paddingHorizontal: 12, borderRadius: 14, minHeight: 47, paddingVertical: 7 },
      ]}
    >
      <Icon name={icon} color={color ?? c.gold} size={19} />
      <Txt style={{ flex: 1, fontFamily: fonts.bold, fontSize: 14 }}>{label}</Txt>
      {!!value && (
        <Txt variant="small" color={c.gold} style={{ maxWidth: '48%', fontFamily: fonts.bold }}>
          {value}
        </Txt>
      )}
      <Icon name="chevron-forward" size={16} color={c.sub} />
    </Pressable>
  );
}
export function Extra({
  icon,
  label,
  children,
  color,
  initial = false,
}: {
  icon: IconName;
  label: string;
  children: ReactNode;
  color?: string;
  initial?: boolean;
}) {
  const [open, set] = useState(initial);
  return (
    <>
      <Option icon={icon} label={label} onPress={() => set(!open)} color={color} />
      {open && children}
    </>
  );
}
export function DateButton({
  label = 'Date',
  value,
  set,
  optional = false,
  display,
}: {
  label?: string;
  value: string;
  set: (v: string) => void;
  optional?: boolean;
  display?: string;
}) {
  const today = useToday();
  const [text, type] = useState<string>();
  const pick = (v: string) => {
    set(v);
    type(undefined);
  };
  return (
    <>
      <Option
        icon="calendar-outline"
        label={label === 'Date' && value === today ? 'Today' : label}
        value={
          display ||
          (validDay(value)
            ? labelDate(value, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: value.slice(0, 4) !== today.slice(0, 4) ? 'numeric' : undefined,
              })
            : value || 'No end')
        }
        onPress={() => {
          Keyboard.dismiss();
          type(validDay(value) ? value : '');
        }}
      />
      {text !== undefined && (
        <Sheet title={label} close={() => type(undefined)}>
          <Dates value={text} monthOnly={false} pick={pick} />
          <Field label="Date (YYYY-MM-DD)" value={text} onChangeText={type} maxLength={10} />
          <Button label="Apply date" disabled={!validDay(text)} onPress={() => pick(text)} />
          {optional && <Button mode="text" label="Clear date" onPress={() => pick('')} />}
        </Sheet>
      )}
    </>
  );
}

export function Step({
  label,
  value,
  set,
  min = 1,
  max = 1000000,
  unit = '',
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  min?: number;
  max?: number;
  unit?: string;
}) {
  const { c } = useTheme();
  const change = (delta: number) =>
    set(String(Math.min(max, Math.max(min, Math.round(((Number(value) || 0) + delta) * 1000) / 1000))));
  const control = (n: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={(n > 0 ? 'Increase ' : 'Decrease ') + label}
      onPress={() => change(n)}
      style={{
        backgroundColor: c.bg,
        borderRadius: 12,
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Icon name={n > 0 ? 'add' : 'remove'} color={c.gold} />
    </Pressable>
  );
  return (
    <View style={{ flexGrow: 1, minWidth: 135, gap: 6 }}>
      <Txt style={{ fontFamily: fonts.bold, fontSize: 14 }}>{label}</Txt>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: c.line,
          borderRadius: 15,
          padding: 5,
        }}
      >
        {control(-1)}
        <TextInput
          accessibilityLabel={label}
          value={value}
          keyboardType={min === 0 ? 'decimal-pad' : 'number-pad'}
          onChangeText={set}
          selectTextOnFocus
          style={{
            color: c.text,
            minHeight: 44,
            width: 0,
            minWidth: 0,
            fontSize: 19,
            fontFamily: fonts.heavy,
            textAlign: 'center',
            flex: 1,
            padding: 0,
          }}
        />
        {!!unit && (
          <Txt variant="small" color={c.sub} style={{ marginRight: 12, maxWidth: '38%' }}>
            {unit}
          </Txt>
        )}
        {control(1)}
      </View>
    </View>
  );
}

export function WeightPad({ value, change, last }: { value: string; change: (v: string) => void; last?: string }) {
  const { c } = useTheme();
  const type = (v: string) => {
    if (/^\d{0,3}(\.\d{0,2})?$/.test(v)) change(v);
  };
  return (
    <>
      <View style={{ alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <TextInput
            accessibilityLabel="Weight (kg)"
            keyboardType="decimal-pad"
            showSoftInputOnFocus={false}
            placeholder="0"
            placeholderTextColor={c.sub}
            value={value}
            onChangeText={type}
            style={{
              fontFamily: fonts.heavy,
              fontSize: value.length > 5 ? 42 : 52,
              letterSpacing: -2,
              padding: 0,
              color: c.text,
              width: Math.max(42, value.length * (value.length > 5 ? 27 : 33)),
              textAlign: 'right',
            }}
          />
          <Txt variant="heading" color={c.sub}>
            kg
          </Txt>
        </View>
        {!!last && (
          <Txt variant="small" color={c.sub}>
            {last}
          </Txt>
        )}
      </View>
      <View style={styles.wrap}>
        {[...'123456789.0', 'Backspace'].map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={k}
            onPress={() => type(k === 'Backspace' ? value.slice(0, -1) : k === '.' && !value ? '0.' : value + k)}
            style={({ pressed }) => ({
              minHeight: 46,
              flexBasis: '30%',
              flexGrow: 1,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 13,
              backgroundColor: pressed ? c.tint : c.bg,
            })}
          >
            {k === 'Backspace' ? (
              <Icon name="backspace-outline" />
            ) : (
              <Txt variant="heading" style={{ fontSize: 22 }}>
                {k}
              </Txt>
            )}
          </Pressable>
        ))}
      </View>
    </>
  );
}

export function Pain({ value, set }: { value: number; set: (n: number) => void }) {
  const { c } = useTheme();
  const [width, measure] = useState(1);
  const change = (n: number) => set(Math.max(0, Math.min(10, n)));
  const point = (x: number) => change(Math.round((10 * x) / width));
  return (
    <Group title="Pain level">
      <View style={styles.between}>
        <Txt>{value} out of 10</Txt>
        <Txt color={c.gold}>{value <= 3 ? 'Mild' : value <= 6 ? 'Moderate' : 'Severe'}</Txt>
      </View>
      <View
        style={{ marginHorizontal: 10, justifyContent: 'center', height: 44 }}
        accessibilityRole="adjustable"
        accessibilityLabel="Pain level"
        accessibilityValue={{ min: 0, max: 10, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => change(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => point(e.nativeEvent.locationX)}
        onResponderMove={(e) => point(e.nativeEvent.locationX)}
      >
        <View pointerEvents="none" style={{ height: 7, backgroundColor: c.line, borderRadius: 7 }}>
          <View
            style={{ height: 7, width: (value * 10 + '%') as `${number}%`, backgroundColor: c.gold, borderRadius: 7 }}
          />
          <View
            style={{
              position: 'absolute',
              left: (value * 10 + '%') as `${number}%`,
              marginLeft: -11,
              top: -8,
              width: 23,
              height: 23,
              borderRadius: 13,
              backgroundColor: c.gold,
              borderWidth: 3,
              borderColor: c.panel,
            }}
          />
        </View>
      </View>
      <View style={styles.between}>
        <Txt variant="small" color={c.sub}>
          0 · None
        </Txt>
        <Txt variant="small" color={c.sub}>
          10 · Worst
        </Txt>
      </View>
    </Group>
  );
}

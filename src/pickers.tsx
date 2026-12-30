import { useState, type ComponentProps } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { Calendar, Switch } from './dashboard';
import { addDays, labelDate, timeSchema, todayKey, validDay } from './domain';
import { localClock } from './productivity';
import { useStore } from './store';
import { Button, Field, IconButton, Sheet, Txt, styles, useTheme } from './ui';

export type PickerKind = 'date' | 'month' | 'time' | 'weekday' | 'weekdays';
type Choice = { value: string; pick: (value: string) => void };

export function PickerField({ kind, ...props }: ComponentProps<typeof Field> & { kind?: PickerKind }) {
  return kind ? <SelectableField {...props} kind={kind} /> : <Field {...props} />;
}

function SelectableField({ kind, ...props }: ComponentProps<typeof Field> & { kind: PickerKind }) {
  const [open, show] = useState(false);
  const { c } = useTheme();
  const close = () => show(false);
  const pick = (value: string) => {
    props.onChangeText?.(value);
    close();
  };
  const value = props.value ?? '';
  const placeholder = { date: 'YYYY-MM-DD', time: 'HH:mm', month: 'YYYY-MM', weekday: '0–6', weekdays: '0,1,2' }[kind];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      <View style={{ flex: 1 }}><Field {...props} placeholder={props.placeholder ?? placeholder} /></View>
      <IconButton name={kind === 'time' ? 'time-outline' : 'calendar-outline'} color={c.gold}
        label={'Choose ' + kind + ' · ' + props.label} onPress={() => { Keyboard.dismiss(); show(true); }} />
      {open && (
        <Sheet title={props.label} close={close}>
          {kind === 'time' ? <Clock value={value} pick={pick} />
            : kind === 'weekday' || kind === 'weekdays' ? <Weekdays multiple={kind === 'weekdays'} value={value} pick={pick} />
            : <Dates monthOnly={kind === 'month'} value={value} pick={pick} />}
        </Sheet>
      )}
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

function Grid({ items, columns, selected, choose, prefix = '' }: {
  items: string[]; columns: number; selected: number[]; choose: (i: number) => void; prefix?: string;
}) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
    {items.map((item, i) => {
      const active = selected.includes(i);
      return <Pressable key={item} accessibilityRole="button" accessibilityLabel={prefix + item}
        accessibilityState={{ selected: active }} onPress={() => choose(i)}
        style={({ pressed }) => ({ width: `${100 / columns}%`, minHeight: 44, alignItems: 'center', justifyContent: 'center',
          borderRadius: 12, backgroundColor: active ? c.gold : pressed ? c.tint : 'transparent' })}>
        <Txt color={active ? c.ink : c.text}>{item}</Txt>
      </Pressable>;
    })}
  </View>;
}

export function Dates({ value, monthOnly, pick }: Choice & { monthOnly: boolean }) {
  const today = todayKey(useStore.getState().data.profile.zone);
  const selected = monthOnly ? value + '-01' : value;
  const [cursor, move] = useState((validDay(selected) ? selected : today).slice(0, 7));
  const [months, browse] = useState(monthOnly);
  const year = Number(cursor.slice(0, 4));
  const first = cursor + '-01';
  const step = (offset: number) => {
    const next = new Date(first + 'T00:00:00Z');
    next.setUTCMonth(next.getUTCMonth() + offset * (months ? 12 : 1));
    if (next.getUTCFullYear() >= 0 && next.getUTCFullYear() <= 9999) move(next.toISOString().slice(0, 7));
  };
  const month = (i: number) => cursor.slice(0, 5) + pad(i + 1);
  const unit = months ? 'year' : 'month';
  return <>
    <View style={styles.between}>
      <IconButton name="chevron-back" label={'Previous ' + unit} onPress={() => step(-1)} />
      {months ? <Txt variant="heading">{year}</Txt> :
        <Button label={labelDate(first, { month: 'long', year: 'numeric' })} icon="chevron-down" mode="text" onPress={() => browse(true)} />}
      <IconButton name="chevron-forward" label={'Next ' + unit} onPress={() => step(1)} />
    </View>
    {months ? <Grid columns={3} items={Array.from({ length: 12 }, (_, i) => labelDate(month(i) + '-01', { month: 'short' }))}
      selected={[Number(cursor.slice(5)) - 1]} choose={i => {
        if (monthOnly) return pick(month(i));
        move(month(i));
        browse(false);
      }} /> : <Calendar day={first} selected={selected} select={pick} month />}
    <View style={styles.wrap}>
      {monthOnly ? <Button label="This month" onPress={() => pick(today.slice(0, 7))} /> : <>
        <Button label="Today" onPress={() => pick(today)} />
        <Button mode="secondary" label="Tomorrow" onPress={() => pick(addDays(today, 1))} />
        <Button mode="secondary" label="In a week" onPress={() => pick(addDays(today, 7))} />
      </>}
    </View>
  </>;
}

export function Clock({ value, pick }: Choice) {
  const now = () => localClock(useStore.getState().data.profile.zone);
  const valid = timeSchema.safeParse(value).success;
  const [hour, change] = useState(() => (valid ? value : now()).slice(0, 2));
  const [minutes, switchTo] = useState(false);
  const minute = valid ? value.slice(3) : '00';
  const tabs = ['Hour · ' + hour, 'Minute · ' + minute];
  return <>
    <Switch options={tabs} value={tabs[Number(minutes)]} select={tab => switchTo(tab === tabs[1])} />
    <Grid columns={6} items={Array.from({ length: minutes ? 60 : 24 }, (_, i) => pad(i))}
      selected={[Number(minutes ? minute : hour)]} prefix={minutes ? 'Minute ' : 'Hour '}
      choose={i => {
        if (minutes) return pick(hour + ':' + pad(i));
        change(pad(i));
        switchTo(true);
      }} />
    <View style={styles.between}>
      <Button label="Now" mode="secondary" onPress={() => pick(now())} />
      <Button label={'Use ' + hour + ':' + minute} onPress={() => pick(hour + ':' + minute)} />
    </View>
  </>;
}

function Weekdays({ value, pick, multiple }: Choice & { multiple: boolean }) {
  const [days, set] = useState(() => [...new Set(value.split(',').map(s => s.trim()).filter(s => /^[0-6]$/.test(s)).map(Number))]);
  return <>
    <Grid columns={4} items={['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']} selected={days}
      choose={i => multiple ? set(days.includes(i) ? days.filter(d => d !== i) : [...days, i]) : pick(String(i))} />
    {multiple && <Button label="Use weekdays" disabled={!days.length} onPress={() => pick([...days].sort().join(','))} />}
  </>;
}

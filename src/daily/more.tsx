import { UpdateButton } from '../app-updates';
import { useState } from 'react';
import { create } from 'zustand';
import { Toggle, Inbox } from './alerts';
import { Add } from './add';
import { usePlannerFeedback } from '../planner';
import { startTimer } from '../productivity';
import { studyData } from '../study';
import { todayKey, uid } from '../domain';
import { View, Switch, Pressable, useWindowDimensions } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Backup, NotificationsList, Settings } from '../settings';
import { Appearance } from '../appearance';
import { useActions } from '../actions';
import { Compass } from '../coach';
import { Focus } from '../focus';
import { useDialog } from '../forms';
import { useStore } from '../store';
import {
  Icon,
  type IconName,
  fonts,
  Button,
  Card,
  IconButton,
  Row,
  Section,
  Segments,
  Txt,
  styles,
  useTheme,
} from '../ui';
import { Choice, Hint, useSubmit, useToday } from './shared';
import { review, starters } from './starters';
import { sections, favourites, type Favourite, type Layout } from './schema';

export const defaultLayout: Layout = { order: [...sections], hidden: [], pin: 'None' };
export function useTools() {
  const router = useRouter();
  const { close, show } = useDialog();
  const actions = useActions();
  function open(route: Href) {
    router.navigate(route);
    close();
  }
  const { announce } = usePlannerFeedback();
  const tools: Record<Favourite, () => void> = {
    Expense: () => show('Add', <Add initial="Expense" notify={(title) => announce({ title })} />),
    Calendar: () => open(('/history?calendar=1&visit=' + uid()) as Href),
    'Study now': () => {
      const focus = () => show('Focus', <Focus />);
      if (useStore.getState().data.timer) return focus();
      void useStore
        .getState()
        .save((s) => {
          const d = studyData(s.records, s.active, todayKey(s.profile.zone));
          const node = d.logs.map((r) => d.byId.get(r.parent ?? '')).find((x) => x && !x.fields.Done) ?? d.pending[0];
          const next = startTimer(s, undefined, 'Stopwatch', 0, 0, node?.title ?? 'Study', 'career');
          return { ...next, timer: { ...next.timer!, studyId: node?.id } };
        })
        .then(focus)
        .catch((e) => announce({ title: e.message }));
    },
    Finance: () => open('/track?pillar=finance'),
    Study: () => open('/study'),
    Focus: () => show('Focus', <Focus />),
    Journal: () => actions.record('journal'),
    Planner: () => open('/plan'),
    Insights: () => open('/insights'),
    Fitness: () => open('/track?pillar=fitness'),
    Career: () => open('/track?pillar=career'),
    Business: () => open('/track?pillar=business'),
    Discipline: () => open('/track?pillar=discipline'),
    'Annual dashboard': () => open('/dashboard'),
  };
  return Object.fromEntries(
    favourites.map((name) => [
      name,
      () => {
        useRecent.setState(({ items }) => ({ items: [name, ...items.filter((x) => x !== name)].slice(0, 6) }));
        tools[name]();
      },
    ])
  ) as typeof tools;
}
const useRecent = create<{ items: Favourite[] }>(() => ({ items: [] }));
const icons: Record<Favourite, IconName> = {
  Finance: 'wallet-outline',
  Study: 'book-outline',
  Focus: 'timer-outline',
  Journal: 'create-outline',
  Planner: 'calendar-outline',
  Insights: 'stats-chart-outline',
  Fitness: 'barbell-outline',
  Career: 'briefcase-outline',
  Business: 'storefront-outline',
  Discipline: 'shield-checkmark-outline',
  'Annual dashboard': 'speedometer-outline',
  Expense: 'card-outline',
  Calendar: 'calendar-number-outline',
  'Study now': 'play-outline',
};
export function pins(layout: Layout): Favourite[] {
  return layout.pins ?? (layout.pin === 'None' ? ['Finance', 'Study', 'Fitness', 'Focus'] : [layout.pin]);
}
function Tools({
  items,
  columns = 3,
  tiles = false,
}: {
  items: readonly Favourite[];
  columns?: number;
  tiles?: boolean;
}) {
  const tools = useTools();
  const { c, compact } = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const large = useStore((s) => s.data.daily?.layout?.large);
  const count = width / fontScale < 310 || large ? Math.min(2, columns) : columns;
  const inks = [c.gold, c.info, c.amber, c.purple];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {items.map((name) => {
        const ink = inks[favourites.indexOf(name) % 4];
        return (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityLabel={name}
            onPress={tools[name]}
            style={({ pressed }) => ({
              width: (100 / count + '%') as `${number}%`,
              minHeight: tiles ? 86 : compact ? 55 : 66,
              justifyContent: 'center',
              alignItems: 'center',
              padding: 2,
              ...(tiles ? { backgroundColor: c.panel, borderRadius: 17, borderWidth: 3, borderColor: c.bg } : {}),
              gap: 5,
              opacity: pressed ? 0.62 : 1,
            })}
          >
            <View
              style={{
                height: compact ? 34 : 42,
                width: compact ? 36 : 44,
                borderRadius: 16,
                backgroundColor: ink + '1A',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={icons[name]} color={ink} size={21} />
            </View>
            <Txt variant="small" style={{ textAlign: 'center', fontFamily: fonts.bold, fontSize: 12 }}>
              {name}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
export function Shortcuts() {
  const layout = useStore((x) => x.data.daily?.layout) ?? defaultLayout;
  const items = pins(layout);
  return items.length ? <Tools items={items} columns={items.length} /> : null;
}
export function Bell() {
  const { show } = useDialog();
  return (
    <IconButton
      label="Notification centre"
      name="notifications-outline"
      onPress={() => show('Notification centre', <Inbox manage={() => show('Reminders', <NotificationsList />)} />)}
    />
  );
}
export function Menu() {
  const { show } = useDialog();
  const tools = useTools();
  const starter = useStore((s) => s.data.active.startsWith('transformation-'));
  const recent = useRecent((s) => s.items);
  const selected = pins(useStore((s) => s.data.daily?.layout) ?? defaultLayout);
  const rest = recent.filter((x) => !selected.includes(x)).slice(0, 3);
  const others = favourites.filter((x) => !selected.includes(x) && !rest.includes(x));
  return (
    <>
      <Button
        icon="search-outline"
        mode="secondary"
        label="Find a tool or entry"
        onPress={() => show('Global search', <Compass tools={tools} />)}
      />
      {!!selected.length && (
        <>
          <Section
            title="Favourites"
            action={
              <IconButton
                label="Edit shortcuts"
                name="options-outline"
                onPress={() => show('Your shortcuts', <Personalise quick />)}
              />
            }
          />
          <Tools items={selected} columns={Math.max(3, selected.length)} />
        </>
      )}
      {!!rest.length && (
        <>
          <Section title="Recently used" />
          <Tools items={rest} />
        </>
      )}
      <Section title="All tools" />
      <Tools items={others} tiles />
      <Section title="Manage" />
      <Card style={{ gap: 2 }}>
        <Choice
          title="Personalise Today"
          icon="options-outline"
          open={() => show('Personalise Today', <Personalise />)}
        />
        <Choice title="Appearance" icon="color-palette-outline" open={() => show('Appearance', <Appearance />)} />
        <Choice title="Reminders" icon="notifications-outline" open={() => show('Reminders', <NotificationsList />)} />
        <Choice title="Settings & privacy" icon="settings-outline" open={() => show('Settings', <Settings />)} />
        {starter && (
          <Choice
            title="Manage starter items"
            icon="list-outline"
            open={() => show('Manage starter items', <Starters />)}
          />
        )}
        <Choice title="Backup & recovery" icon="archive-outline" open={() => show('Backup and restore', <Backup />)} />
        <UpdateButton />
      </Card>
    </>
  );
}
export function Personalise({ quick = false }: { quick?: boolean }) {
  const [layout, set] = useState(() => useStore.getState().data.daily?.layout ?? defaultLayout);
  const { submit, error } = useSubmit();
  const { order, hidden } = layout;
  const selected = pins(layout);
  const { c } = useTheme();
  return (
    <>
      <Section title="What do you use most?" />
      <Txt variant="small" color={c.sub}>
        Choose up to four shortcuts for Today. Tap again to remove one.
      </Txt>
      <View style={styles.wrap}>
        {favourites.map((name) => {
          const active = selected.includes(name),
            disabled = !active && selected.length >= 4;
          return (
            <Pressable
              key={name}
              accessibilityRole="button"
              aria-selected={active}
              accessibilityLabel={name}
              disabled={disabled}
              onPress={() =>
                set({ ...layout, pin: 'None', pins: active ? selected.filter((x) => x !== name) : [...selected, name] })
              }
              style={{
                minHeight: 48,
                flexGrow: 1,
                flexBasis: '44%',
                paddingHorizontal: 12,
                gap: 6,
                borderRadius: 14,
                alignItems: 'center',
                flexDirection: 'row',
                backgroundColor: active ? c.gold : c.muted,
                opacity: disabled ? 0.65 : 1,
              }}
            >
              <Icon size={16} name={active ? 'checkmark' : icons[name]} color={active ? c.ink : c.sub} />
              <Txt style={{ flexShrink: 1 }} variant="small" color={active ? c.ink : c.text}>
                {name}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      {!quick && (
        <>
          <Section title="Display" />
          <Card>
            <Toggle title="Larger text" on={!!layout.large} set={(large) => set({ ...layout, large })} />
            <Toggle title="Reduce motion" on={!!layout.reduce} set={(reduce) => set({ ...layout, reduce })} />
          </Card>
          <Section title="What to show" />
          <Txt variant="small">Hide a section or change the order. Your entries stay in History.</Txt>
          <Card>
            {order.map((title, i) => {
              const arrow = (step: number) => (
                <IconButton
                  name={step === 1 ? 'arrow-down' : 'arrow-up'}
                  label={'Move ' + title + (step === 1 ? ' down' : ' up')}
                  onPress={() => {
                    const next = order.slice();
                    next.splice(i, 1);
                    next.splice(i + step, 0, title);
                    set({ ...layout, order: next });
                  }}
                />
              );
              return (
                <View key={title} style={styles.between}>
                  <Switch
                    accessibilityLabel={title}
                    value={!hidden.includes(title)}
                    onValueChange={(on) =>
                      set({ ...layout, hidden: on ? hidden.filter((x) => x !== title) : [...hidden, title] })
                    }
                  />
                  <Txt style={{ flex: 1 }}>{title}</Txt>
                  {i > 0 && arrow(-1)}
                  {i < order.length - 1 && arrow(1)}
                </View>
              );
            })}
          </Card>
        </>
      )}
      {!quick && <Button label="Restore default layout" mode="text" onPress={() => set(defaultLayout)} />}
      {error}
      <Button
        label={quick ? 'Save shortcuts' : 'Save layout'}
        onPress={() =>
          submit(() => useStore.getState().save((s) => ({ ...s, daily: { plans: [], ...s.daily, layout } })))
        }
      />
    </>
  );
}
export function Starters() {
  const today = useToday();
  const [ids, select] = useState<string[]>([]);
  const [tab, set] = useState('Available');
  const { submit, error } = useSubmit();
  const { c } = useTheme();
  const resume = tab === 'Paused';
  const rows = starters(useStore((s) => s.data)).filter((row) => !!row.paused === resume);
  return (
    <>
      <Segments
        options={['Available', 'Paused']}
        value={tab}
        select={(v) => {
          set(v);
          select([]);
        }}
      />
      <Section title={resume ? 'Choose what to resume' : 'Choose what to pause'} />
      <Hint>Past entries stay in History. Pausing stops linked alerts. Only unchanged starter items appear here.</Hint>
      {!rows.length && <Txt color={c.sub}>No items here.</Txt>}
      {rows.map((r) => (
        <Row
          key={r.id}
          title={r.title}
          body={'day' in r ? 'Task' : 'Habit'}
          icon={ids.includes(r.id) ? 'checkbox' : 'square-outline'}
          onPress={() => select(ids.includes(r.id) ? ids.filter((i) => i !== r.id) : [...ids, r.id])}
        />
      ))}
      {error}
      <Button
        label={(resume ? 'Resume ' : 'Pause ') + ids.length + (ids.length === 1 ? ' item' : ' items')}
        disabled={!ids.length}
        onPress={() => submit(() => useStore.getState().save((s) => review(s, ids, today, resume)))}
      />
    </>
  );
}

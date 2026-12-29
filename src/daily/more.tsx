import { UpdateButton } from '../app-updates';
import { useState } from 'react';
import { View, Switch } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Backup, NotificationsList, Settings } from '../../app/more';
import { useActions } from '../actions';
import { Compass } from '../coach';
import { Focus } from '../focus';
import { useDialog } from '../forms';
import { useStore } from '../store';
import { Button, Card, IconButton, Row, Section, Segments, Txt, styles, useTheme } from '../ui';
import { Choice, Hint, useSubmit, useToday } from './shared';
import { review, starters } from './starters';
import { sections, shortcuts, type Layout } from './schema';

export const defaultLayout: Layout = { order: [...sections], hidden: [], pin: 'None' };
export function useTools() {
  const router = useRouter();
  const { close, show } = useDialog();
  const actions = useActions();
  function open(route: Href) {
    router.navigate(route);
    close();
  }
  return {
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
}
export function More() {
  const { show } = useDialog();
  return <Button icon="menu-outline" label="More" mode="secondary" onPress={() => show('More', <Menu />)} />;
}
function Menu() {
  const { show } = useDialog();
  const tools = useTools();
  const starter = useStore((s) => s.data.active.startsWith('transformation-'));
  const [all, toggle] = useState(false);
  return (
    <>
      <Button
        icon="search-outline"
        mode="secondary"
        label="Find a tool or entry"
        onPress={() => show('Global search', <Compass tools={tools} />)}
      />
      <Card>
        <Choice title="Personalise Today" icon="options-outline" open={() => show('Personalise Today', <Personalise />)} />
        <Choice title="Reminders" icon="notifications-outline" open={() => show('Reminders', <NotificationsList />)} />
        <Choice title="Settings & privacy" icon="settings-outline" open={() => show('Settings', <Settings />)} />
        <UpdateButton />
      </Card>
      <Card>
        <Choice title="Finance" icon="wallet-outline" open={tools.Finance} />
        <Choice title="Study" icon="book-outline" open={tools.Study} />
        <Choice title="All tools" icon="grid-outline" open={() => toggle(!all)} />
        {all &&
          Object.entries(tools)
            .filter(([t]) => t !== 'Finance' && t !== 'Study')
            .map(([name, open]) => <Choice key={name} title={name} open={open} />)}
        {starter && (
          <Choice title="Manage starter items" icon="list-outline" open={() => show('Manage starter items', <Starters />)} />
        )}
        <Choice title="Backup & recovery" icon="archive-outline" open={() => show('Backup and restore', <Backup />)} />
      </Card>
    </>
  );
}
function Personalise() {
  const [layout, set] = useState(() => useStore.getState().data.daily?.layout ?? defaultLayout);
  const { submit, error } = useSubmit();
  const { order, hidden, pin } = layout;
  return (
    <>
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
                onValueChange={(on) => set({ ...layout, hidden: on ? hidden.filter((x) => x !== title) : [...hidden, title] })}
              />
              <Txt style={{ flex: 1 }}>{title}</Txt>
              {i > 0 && arrow(-1)}
              {i < order.length - 1 && arrow(1)}
            </View>
          );
        })}
      </Card>
      <Section title="Pin a shortcut" />
      <Segments options={shortcuts} value={pin} select={(v) => set({ ...layout, pin: v as Layout['pin'] })} />
      <Button label="Restore default layout" mode="text" onPress={() => set(defaultLayout)} />
      {error}
      <Button
        label="Save layout"
        onPress={() => submit(() => useStore.getState().save((s) => ({ ...s, daily: { plans: [], ...s.daily, layout } })))}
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

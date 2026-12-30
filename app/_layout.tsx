import { Add } from '../src/daily/add';
import { Nudge } from '../src/daily/reminders';
import { entries, pending } from '../src/daily/plans';
import { useToday } from '../src/daily/shared';
import { snapshot } from '../src/widget';

import { respond } from '../src/alert-actions';
import { todayKey, planOccurrences, actionableTask, taskStatus, reminderRoutes } from '../src/domain';
import { onReminderOpen, refreshReminders } from '../src/notify';
import { usePlannerFeedback, usePlanner, PlannerNotice, PlannerProvider } from '../src/planner';
import { TimerBar } from '../src/focus';
import { Feather } from '@expo/vector-icons';
import {
  Manrope_400Regular,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import { Tabs, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DialogProvider, Run, useDialog } from '../src/forms';
import { readData } from '../src/persistence';
import { exportFile } from '../src/files';
import { unlockDevice } from '../src/lock';
import { useData, useStore } from '../src/store';
import { Button, Card, Icon, Txt, fonts, useTheme, type IconName } from '../src/ui';

void useStore.getState().initialize();
const tabNames = [
  { name: 'index', label: 'Today', icon: 'home-outline', active: 'home' },
  { name: 'plans', label: 'Plans', icon: 'layers-outline', active: 'layers' },
  { name: 'history', label: 'History', icon: 'time-outline', active: 'time' },
] as const;
const routes: readonly string[] = reminderRoutes;

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return (
    <Stage>
      <Icon name="alert-circle-outline" />
      <Txt variant="heading">The screen could not open</Txt>
      <Txt variant="small">{error.message}</Txt>
      <Button label="Retry screen" onPress={() => void retry()} />
    </Stage>
  );
}
function Stage({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
      <Card style={{ maxWidth: 420, width: '100%' }}>{children}</Card>
    </View>
  );
}
export default function Layout() {
  const [fontsReady, fontError] = useFonts({
    ...Feather.font,
    Manrope_400Regular,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const ready = useStore((state) => state.ready);
  const initialize = useStore((state) => state.initialize);
  const error = useStore((state) => state.error);
  const { c, dark } = useTheme();
  if (!ready || (!fontsReady && !fontError))
    return (
      <Stage>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {error ? (
          <>
            <Txt variant="heading">Storage could not open</Txt>
            <Txt variant="small">
              Your saved data has not been replaced. A raw recovery file contains private information.
            </Txt>
            <Button label="Retry storage" onPress={() => void initialize()} />
            <Run
              label="Export raw recovery file"
              run={async () => {
                if (Platform.OS !== 'web' && !(await unlockDevice())) throw new Error('Authentication required.');
                const raw = await readData();
                if (!raw) throw new Error('No saved workspace available.');
                await exportFile('wealth-os-recovery.json', raw, 'application/json');
              }}
            />
          </>
        ) : (
          <>
            <ActivityIndicator color={c.gold} />
            <Txt variant="small" color={c.sub} style={{ textAlign: 'center' }}>
              Opening WEALTH OS
            </Txt>
          </>
        )}
      </Stage>
    );
  return <PrivacyGate />;
}

// The gate owns every modal as well as the navigation tree.
function PrivacyGate() {
  const locked = useStore((state) => state.data.profile.lock);
  const { c, dark } = useTheme();
  const [unlocked, setUnlocked] = useState(!locked || Platform.OS === 'web');
  const [unlockError, setUnlockError] = useState('');
  const [auth, setAuth] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'background' && useStore.getState().data.profile.lock) setUnlocked(false);
    });
    return () => subscription.remove();
  }, []);
  // Keep the dialog descriptor for pending file pickers, but unmount all sensitive views.
  const blocked = locked && !unlocked;
  return (
    <PlannerProvider>
      <DialogProvider locked={blocked}>
        {blocked ? (
          <Stage>
            <StatusBar style={dark ? 'light' : 'dark'} />
            <Icon name="lock-closed-outline" color={c.gold} />
            <Txt variant="heading">WEALTH OS is locked</Txt>
            {!!unlockError && (
              <Txt variant="small" color={c.bad}>
                {unlockError}
              </Txt>
            )}
            <Button
              label={auth ? 'Authenticating…' : 'Unlock'}
              disabled={auth}
              onPress={() => {
                setAuth(true);
                setUnlockError('');
                void unlockDevice()
                  .then((result) => {
                    if (result && AppState.currentState !== 'background') setUnlocked(true);
                    else setUnlockError('Authentication cancelled.');
                  })
                  .catch((error) => setUnlockError(String(error.message || error)))
                  .finally(() => setAuth(false));
              }}
            />
          </Stage>
        ) : (
          <Workspace />
        )}
      </DialogProvider>
    </PlannerProvider>
  );
}
function Workspace() {
  const data = useData(
    'daily',
    'habits',
    'profile',
    'reminders',
    'reminderPermission',
    'quietStart',
    'quietEnd',
    'accounts',
    'records',
    'transactions',
    'planning',
    'prefs',
    'tasks',
    'taskLogs',
    'timer',
    'programmes',
    'active'
  );

  const router = useRouter();

  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const [notice, setNotice] = useState('');

  const billLedger = data.planning?.notify && data.transactions;
  const billRecords = data.records;
  useEffect(() => {
    snapshot(useStore.getState().data);
    return useStore.subscribe(({ data }) => snapshot(data));
  }, []);
  const billAccounts = data.planning?.notify && data.accounts;
  const planner = usePlanner();
  const move = useRef(planner.move);
  useEffect(() => {
    move.current = planner.move;
  }, [planner.move]);
  const today = useToday();
  const dialog = useDialog();
  const { announce } = usePlannerFeedback();
  const show = useRef(dialog.show);
  useEffect(() => {
    show.current = dialog.show;
  }, [dialog.show]);
  const latest = useRef(data);
  useEffect(() => {
    latest.current = data;
  }, [data]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') snapshot(useStore.getState().data);
      if (appState === 'active')
        void refreshReminders(latest.current).catch(() =>
          setNotice('Reminders could not refresh. Check notification permission in More.')
        );
    });
    const unsubscribe = onReminderOpen((data, action) => {
      const { route, daily, task, date, original } = data;
      if (!routes.includes(route)) return;
      const { data: s, save } = useStore.getState();
      if (!daily && !task) {
        router.navigate(route as Href);
        return;
      }
      router.navigate('/');
      if (['done', 'later', 'widget', 'skip'].includes(action)) {
        void save((state) => respond(state, data, action)).catch((e) => setNotice(e.message));
        return;
      }
      if (date !== todayKey(s.profile.zone)) {
        setNotice('That reminder is from another day. Check History.');
        return;
      }
      if (daily) {
        const row = entries(s.daily?.plans ?? [], date).find((r) => r.a.id === daily);
        if (row && pending(row.p, row.a, date)) show.current('Plan reminder', <Nudge row={row} />);
        return;
      }
      const row = planOccurrences(s, date).find((r) => r.task.id === task && r.original === original);
      if (!row || !actionableTask(taskStatus(s, row.task, row.original))) return;
      if (action === 'move') move.current(row);
      else show.current('Task reminder', <Nudge task={row} />);
    });
    return () => {
      subscription.remove();
      unsubscribe();
    };
  }, [router, today]);
  useEffect(() => {
    void refreshReminders(latest.current)
      .then(() => setNotice(''))
      .catch(() => setNotice('Reminders could not refresh. Check notification permission in More.'));
  }, [
    today,
    data.habits,
    data.daily,
    data.reminders,
    data.reminderPermission,
    data.profile.zone,
    data.profile.lock,
    data.quietStart,
    data.quietEnd,
    data.planning,
    billLedger,
    billRecords,
    billAccounts,
    data.prefs,
    data.timer,
    data.tasks,
    data.taskLogs,
    data.active,
    data.programmes,
  ]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {!!notice && (
        <Txt
          variant="small"
          color={c.bad}
          style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, backgroundColor: c.panel }}
        >
          {notice}
        </Txt>
      )}
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, lazy: true }}
        tabBar={({ state }) => (
          <View
            style={{
              paddingBottom: Math.max(insets.bottom, 12),
              paddingTop: 6,
              paddingHorizontal: 14,
              backgroundColor: c.bg,
              alignItems: 'center',
            }}
          >
            <TimerBar />
            <View
              style={{
                maxWidth: 600,
                width: '100%',
                flexDirection: 'row',
                paddingHorizontal: 6,
                minHeight: 71,
                borderRadius: 26,
                borderWidth: 1,
                borderColor: c.line,
                backgroundColor: c.panel,
                boxShadow: '0 5px 21px #152d2615',
              }}
            >
              {[
                tabNames[0],
                tabNames[1],
                { name: 'add', label: 'Add', icon: 'add', active: 'add' } as const,
                tabNames[2],
                { name: 'menu', label: 'More', icon: 'grid-outline', active: 'grid' } as const,
              ].map((tab) => {
                const add = tab.name === 'add',
                  menu = tab.name === 'menu',
                  selected = menu
                    ? !tabNames.some((t) => t.name === state.routes[state.index].name)
                    : state.routes[state.index].name === tab.name;
                const color = selected ? c.gold : c.sub;
                return (
                  <Pressable
                    key={tab.name}
                    accessibilityRole={add || menu ? 'button' : 'tab'}
                    accessibilityLabel={tab.label}
                    accessibilityState={add || menu ? undefined : { selected }}
                    onPress={() => {
                      if (add) dialog.show('Add', <Add notify={(title) => announce({ title })} />);
                      else if (menu) router.navigate('/more');
                      else if (!selected) router.navigate((tab.name === 'index' ? '/' : '/' + tab.name) as Href);
                    }}
                    style={({ pressed }) => ({
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      minHeight: 54,
                      opacity: pressed ? 0.65 : 1,
                      gap: 2,
                    })}
                  >
                    <View
                      style={{
                        backgroundColor: add ? c.gold : 'transparent',
                        borderRadius: 18,
                        width: add ? 50 : 44,
                        height: add ? 49 : 27,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon
                        name={(selected ? tab.active : tab.icon) as IconName}
                        color={add ? c.ink : color}
                        size={add ? 26 : 21}
                      />
                    </View>
                    {!add && (
                      <Txt
                        variant="small"
                        color={color}
                        style={{ fontSize: 11, lineHeight: 16, fontFamily: fonts.heavy }}
                      >
                        {tab.label}
                      </Txt>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      >
        {tabNames.map((tab) => (
          <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />
        ))}
        {['track', 'insights', 'more', 'dashboard', 'plan', 'study'].map((name) => (
          <Tabs.Screen key={name} name={name} options={{ href: null }} />
        ))}
      </Tabs>
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          bottom: (data.timer ? 135 : 88) + Math.max(insets.bottom, 7),
          width: '100%',
          maxWidth: 680,
          alignSelf: 'center',
          paddingHorizontal: 19,
          alignItems: 'flex-end',
          gap: 9,
        }}
      >
        <PlannerNotice />
      </View>
    </View>
  );
}

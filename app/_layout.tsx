import {snapshot} from '../src/widget'
import {localClock,settings,statusChange} from '../src/productivity'
import {inQuietHours} from '../src/reminder-plan'
import {planOccurrences,actionableTask,taskStatus, reminderRoutes } from '../src/domain'
import {snooze, onReminderOpen, refreshReminders, requestReminderPermission } from '../src/notify'
import {usePlanner, PlannerNotice, PlannerProvider } from '../src/planner'
import {TimerBar} from '../src/focus'
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import { Tabs, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActions } from '../src/actions';
import { DialogProvider, Run, useDialog } from '../src/forms';
import { readData } from '../src/persistence';
import { exportFile } from '../src/files';
import { unlockDevice } from '../src/lock';
import { useData, useStore } from '../src/store';
import { Badge, Button, Card, Icon, Row, Txt, fonts, styles, useTheme, type IconName } from '../src/ui';
import { ProfileEditor } from './more';

void useStore.getState().initialize();
const tabNames = [
  { name: 'index', label: 'Home', icon: 'home-outline', active: 'home' },
  { name: 'plan', label: 'Plan', icon: 'calendar-outline', active: 'calendar' },
  { name: 'track', label: 'Track', icon: 'stats-chart-outline', active: 'stats-chart' },
  { name: 'insights', label: 'Insights', icon: 'trending-up-outline', active: 'trending-up' },
  { name: 'more', label: 'More', icon: 'ellipsis-horizontal', active: 'ellipsis-horizontal' },
] as const;
const routes: readonly string[] = reminderRoutes;

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return <Stage><Icon name="alert-circle-outline" /><Txt variant="heading">The screen could not open</Txt>
    <Txt variant="small">{error.message}</Txt><Button label="Retry screen" onPress={() => void retry()} /></Stage>;
}
function Stage({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
    <Card style={{ maxWidth: 420, width: '100%' }}>{children}</Card>
  </View>;
}
export default function Layout() {
  const [fontsReady, fontError] = useFonts({ Fraunces_700Bold, Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  const ready = useStore(state => state.ready);
  const initialize = useStore(state => state.initialize);
  const error = useStore(state => state.error);
  const { c, dark } = useTheme();
  if (!ready || (!fontsReady && !fontError)) return <Stage>
    <StatusBar style={dark ? 'light' : 'dark'} />
    {error ? <><Txt variant="heading">Storage could not open</Txt><Txt variant="small">Your saved data has not been replaced. A raw recovery file contains private information.</Txt>
      <Button label="Retry storage" onPress={() => void initialize()} />
      <Run label="Export raw recovery file" run={async () => {
        if (Platform.OS !== 'web' && !await unlockDevice()) throw new Error('Authentication required.');
        const raw = await readData();
        if (!raw) throw new Error('No saved workspace available.');
        await exportFile('wealth-os-recovery.json', raw, 'application/json');
      }} /></> :
      <><ActivityIndicator color={c.gold} /><Txt variant="small" color={c.sub} style={{ textAlign: 'center' }}>Opening WEALTH OS</Txt></>}
  </Stage>;
  return <PrivacyGate />;
}

// The gate owns every modal as well as the navigation tree.
function PrivacyGate() {
  const locked = useStore(state => state.data.profile.lock);
  const { c, dark } = useTheme();
  const [unlocked, setUnlocked] = useState(!locked || Platform.OS === 'web');
  const [unlockError, setUnlockError] = useState('');
  const [auth, setAuth] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', status => {
      if (status === 'background' && useStore.getState().data.profile.lock) setUnlocked(false);
    });
    return () => subscription.remove();
  }, []);
  // Keep the dialog descriptor for pending file pickers, but unmount all sensitive views.
  const blocked = locked && !unlocked;
  return <PlannerProvider><DialogProvider locked={blocked}>
    {blocked ? <Stage><StatusBar style={dark ? 'light' : 'dark'} />
    <Icon name="lock-closed-outline" color={c.gold} /><Txt variant="heading">WEALTH OS is locked</Txt>
    {!!unlockError && <Txt variant="small" color={c.bad}>{unlockError}</Txt>}
    <Button label={auth ? 'Authenticating…' : 'Unlock'} disabled={auth} onPress={() => {
      setAuth(true); setUnlockError(''); void unlockDevice().then(result => { if (result && AppState.currentState !== 'background') setUnlocked(true); else setUnlockError('Authentication cancelled.'); })
        .catch(error => setUnlockError(String(error.message || error))).finally(() => setAuth(false));
    }} /></Stage> : <Workspace />}
  </DialogProvider></PlannerProvider>;
}
function Workspace() {
  const data = useData('profile', 'reminders', 'reminderPermission', 'quietStart', 'quietEnd', 'accounts','records','transactions','planning','prefs','tasks','taskLogs','timer','programmes','active');
  const save = useStore(state => state.save);
  const actions = useActions();
  const router = useRouter();
  const { show } = useDialog();
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const [notice, setNotice] = useState('');
  const autoOpen = useRef(false);
  const billLedger=data.planning?.notify && data.transactions;
  const billRecords=data.records;
  useEffect(()=>{snapshot(useStore.getState().data);return useStore.subscribe(({data})=>snapshot(data))},[]);
  const billAccounts=data.planning?.notify && data.accounts;
  const planner=usePlanner()
  const move=useRef(planner.move)
  useEffect(()=>{move.current=planner.move},[planner.move])
  const latest = useRef(data);
  useEffect(() => { latest.current = data; }, [data]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', appState => {
      if (appState === 'active') snapshot(useStore.getState().data);
      if (appState === 'active') void refreshReminders(latest.current).catch(() => setNotice('Reminders could not refresh. Check notification permission in More.'));
    });
    const unsubscribe = onReminderOpen((route,action,link)=>{
 if(!routes.includes(route))return
 if(!link){router.navigate(route as Href);return}
 const {data:s,save}=useStore.getState()
 const row=planOccurrences(s,link.date).find(r=>r.task.id===link.task&&r.original===link.original)
 if(!row||!actionableTask(taskStatus(s,row.task,row.original)))return
 const minutes=settings(s).snooze
 if(action==='later'){
 if(inQuietHours(localClock(s.profile.zone,new Date(Date.now()+minutes*60000)),s.quietStart,s.quietEnd)){setNotice('This snooze falls during quiet hours.');return}
 void snooze(link.task+link.original,'Task reminder',route,minutes).catch(()=>setNotice('Could not snooze.'));return
 }
 router.navigate({pathname:'/plan',params:{day:link.date}})
 if(action==='done')void save(s=>statusChange(s,row,'Completed','Reminder')).catch(e=>setNotice(e.message))
 if(action==='move')move.current(row)
 });
    return () => { subscription.remove(); unsubscribe(); };
  }, [router]);
  useEffect(() => {
    void refreshReminders(latest.current).then(() => setNotice('')).catch(() => setNotice('Reminders could not refresh. Check notification permission in More.'));
  }, [data.reminders, data.reminderPermission, data.profile.zone, data.quietStart, data.quietEnd, data.planning, billLedger, billRecords, billAccounts,data.prefs,data.timer,data.tasks,data.taskLogs,data.active,data.programmes]);
  useEffect(() => {
    if (Platform.OS !== 'web' && !data.profile.onboarded && !autoOpen.current && !data.profile.lock) {
      autoOpen.current = true;
      show('Welcome to WEALTH OS', <Welcome />);
    }
  }, [data.profile.onboarded, data.profile.lock, show]);
  return <View style={{ flex: 1, backgroundColor: c.bg }}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    {!!notice && <Txt variant="small" color={c.bad} style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, backgroundColor: c.panel }}>{notice}</Txt>}
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, lazy: true }}
      tabBar={({ state }) => <View style={{ paddingBottom: Math.max(insets.bottom, 7), backgroundColor: c.panel, borderTopColor: c.line, borderTopWidth: 1, alignItems: 'center' }}>
        <TimerBar/>
        <View style={{ maxWidth: 600, width: '100%', flexDirection: 'row', paddingHorizontal: 8, paddingTop: 7 }}>
          {tabNames.map(item => state.routes.find(route => route.name === item.name)!).map(route => {
            const tab = tabNames.find(tab => tab.name === route.name)!;
            const current = state.routes[state.index];
            const selected = current?.key === route.key;
            return <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected }}
              onPress={() => { if (current?.key !== route.key) router.navigate((route.name === 'index' ? '/' : '/' + route.name) as Href); }}
              style={({ pressed }) => ({ flex: 1, marginHorizontal: 3, borderRadius: 13, backgroundColor: selected ? c.tint : 'transparent', alignItems: 'center', gap: 1, opacity: pressed ? 0.65 : 1, minHeight: 48 })}>
              <View style={{ backgroundColor: selected ? c.tint : 'transparent', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 4 }}>
                <Icon name={(selected ? tab.active : tab.icon) as IconName} color={selected ? c.gold : c.sub} size={21} />
              </View>
              <Txt variant="small" color={selected ? c.gold : c.sub} style={{ fontSize: 11, lineHeight: 17, fontFamily: fonts.bold }}>{tab.label}</Txt>
            </Pressable>;
          })}
        </View>
      </View>}>

      {tabNames.map(tab => <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />)}
    </Tabs>
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: (data.timer?119:76) + Math.max(insets.bottom, 7), width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 19, alignItems: 'flex-end', gap: 9 }}>
      <PlannerNotice />
      <Pressable accessibilityRole="button" accessibilityLabel="Log activity" onPress={actions.quick}
        style={({ pressed }) => ({ height: 54, width: 54, flexDirection: 'row', gap: 5, alignItems: 'center',
          justifyContent: 'center', borderRadius: 27, backgroundColor: c.gold, opacity: pressed ? 0.8 : 1,
          shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 4 })}>
        <Icon name="add" size={30} color={c.ink} />

      </Pressable>
    </View>
    {Platform.OS !== 'web' && !data.profile.onboarded && <View style={styles.wrap}>
      <Button label="Continue setup" mode="secondary" onPress={() => show('Welcome to WEALTH OS', <Welcome />)} />
      <Button label="Skip setup" mode="text" onPress={() => void save(state => ({ ...state, profile: { ...state.profile, onboarded: true } }))} />
    </View>}
  </View>;
}
function Welcome() {
  const data = useData('profile', 'programmes', 'active', 'reminderPermission');
  const save = useStore(state => state.save);
  const { show } = useDialog();
  const router = useRouter();
  const { c } = useTheme();
  return <>
    <Badge label={data.programmes.find(row => row.id === data.active)?.start.slice(0, 4) + ' PROGRAMME'} />
    <Txt variant="title">Build your year.</Txt>
    <Txt color={c.sub}>Build Discipline. Build Value. Build Wealth.</Txt>
    <Card>
      <Row title="Five pillars, one programme" body="Career, finance, fitness, entrepreneurship and discipline." icon="layers-outline" />
      <Row title="Verify the baseline" body="Review estimated balances and unverified employment terms before using them for decisions." icon="clipboard-outline" onPress={() => {
        router.navigate({ pathname: '/track', params: { pillar: 'finance' } }); show('Verify programme', <ProfileEditor onboarding />);
      }} />
      <Row title="Keep data on your device" body="Local storage, reminders and manual tracking work without an account." icon="lock-closed-outline" />
    </Card>
    <Button label="Review profile and theme" icon="arrow-forward" onPress={() => show('Review profile and theme', <ProfileEditor onboarding />)} />
    {!data.reminderPermission && <Run label="Enable local reminders" run={async () => {
      if (!await requestReminderPermission()) throw new Error('Notification permission was declined.');
      await save(state => ({ ...state, reminderPermission: true }));
    }} />}
    {!data.profile.lock && <Run label="Enable device app lock" run={async () => {
      if (!await unlockDevice()) throw new Error('Authentication was cancelled.');
      await save(state => ({ ...state, profile: { ...state.profile, lock: true } }));
    }} />}
  </>;
}

import { reminderRoutes } from '../src/domain';
import { Fraunces_500Medium } from '@expo-google-fonts/fraunces';
import { Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import { Tabs, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActions } from '../src/actions';
import { DialogProvider, Run, useDialog } from '../src/forms';
import { unlockDevice } from '../src/lock';
import { onReminderOpen, refreshReminders, requestReminderPermission } from '../src/notify';
import { useStore } from '../src/store';
import { Badge, Button, Card, Icon, Row, Txt, fonts, styles, useTheme, type IconName } from '../src/ui';
import { ProfileEditor } from './more';

const tabNames = [
  { name: 'index', label: 'Home', icon: 'grid-outline', active: 'grid' },
  { name: 'plan', label: 'Plan', icon: 'calendar-outline', active: 'calendar' },
  { name: 'track', label: 'Track', icon: 'layers-outline', active: 'layers' },
  { name: 'insights', label: 'Insights', icon: 'stats-chart-outline', active: 'stats-chart' },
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
  const [fontsReady, fontError] = useFonts({ Fraunces_500Medium, Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  const ready = useStore(state => state.ready);
  const initialize = useStore(state => state.initialize);
  const error = useStore(state => state.error);
  const { c, dark } = useTheme();
  useEffect(() => { void initialize(); }, [initialize]);
  if (!ready || (!fontsReady && !fontError)) return <Stage>
    <StatusBar style={dark ? 'light' : 'dark'} />
    {error ? <><Txt variant="heading">Storage could not open</Txt><Txt variant="small">{error}</Txt><Button label="Retry storage" onPress={() => void initialize()} /></> :
      <><ActivityIndicator color={c.gold} /><Txt variant="small" color={c.sub} style={{ textAlign: 'center' }}>Opening WEALTH OS</Txt></>}
  </Stage>;
  return <DialogProvider><Workspace /></DialogProvider>;
}
function Workspace() {
  const data = useStore(state => state.data);
  const save = useStore(state => state.save);
  const actions = useActions();
  const router = useRouter();
  const { show } = useDialog();
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const [unlocked, setUnlocked] = useState(!data.profile.lock || Platform.OS === 'web');
  const [unlockError, setUnlockError] = useState('');
  const [auth, setAuth] = useState(false);
  const [notice, setNotice] = useState('');
  const autoOpen = useRef(false);
  const latest = useRef(data);
  useEffect(() => { latest.current = data; }, [data]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', appState => {
      if (appState === 'background' && latest.current.profile.lock) setUnlocked(false);
      if (appState === 'active') void refreshReminders(latest.current).catch(() => setNotice('Reminders could not refresh. Check notification permission in More.'));
    });
    const unsubscribe = onReminderOpen(route => { if (routes.includes(route)) router.navigate(route as Href); });
    return () => { subscription.remove(); unsubscribe(); };
  }, [router]);
  useEffect(() => {
    void refreshReminders(latest.current).then(() => setNotice('')).catch(() => setNotice('Reminders could not refresh. Check notification permission in More.'));
  }, [data.reminders, data.reminderPermission, data.profile.zone, data.quietStart, data.quietEnd]);
  useEffect(() => {
    if (Platform.OS !== 'web' && !data.profile.onboarded && !autoOpen.current && !data.profile.lock) {
      autoOpen.current = true;
      show('Welcome to WEALTH OS', <Welcome />);
    }
  }, [data.profile.onboarded, data.profile.lock, show]);
  if (data.profile.lock && !unlocked) return <Stage><StatusBar style={dark ? 'light' : 'dark'} />
    <Icon name="lock-closed-outline" color={c.gold} /><Txt variant="heading">WEALTH OS is locked</Txt>
    {!!unlockError && <Txt variant="small" color={c.bad}>{unlockError}</Txt>}
    <Button label={auth ? 'Authenticating…' : 'Unlock'} disabled={auth} onPress={() => {
      setAuth(true); setUnlockError(''); void unlockDevice().then(result => { if (result) setUnlocked(true); else setUnlockError('Authentication cancelled.'); })
        .catch(error => setUnlockError(String(error.message || error))).finally(() => setAuth(false));
    }} /></Stage>;
  return <View style={{ flex: 1, backgroundColor: c.bg }}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    {!!notice && <Txt variant="small" color={c.bad} style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, backgroundColor: c.panel }}>{notice}</Txt>}
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, lazy: true }}
      tabBar={({ state }) => <View style={{ paddingBottom: Math.max(insets.bottom, 7), backgroundColor: c.panel, borderTopColor: c.line, borderTopWidth: 1, alignItems: 'center' }}>
        <View style={{ maxWidth: 600, width: '100%', flexDirection: 'row', paddingHorizontal: 8, paddingTop: 7 }}>
          {state.routes.filter(route => tabNames.some(tab => tab.name === route.name)).map(route => {
            const tab = tabNames.find(tab => tab.name === route.name)!;
            const selected = state.routes[state.index]?.key === route.key;
            return <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected }}
              onPress={() => { if (!selected) router.navigate((route.name === 'index' ? '/' : '/' + route.name) as Href); }}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 2, opacity: pressed ? 0.65 : 1, minHeight: 48 })}>
              <View style={{ backgroundColor: selected ? c.tint : 'transparent', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 4 }}>
                <Icon name={(selected ? tab.active : tab.icon) as IconName} color={selected ? c.gold : c.sub} size={18} />
              </View>
              <Txt variant="small" color={selected ? c.gold : c.sub} style={{ fontSize: 11, lineHeight: 17, fontFamily: fonts.bold }}>{tab.label}</Txt>
            </Pressable>;
          })}
        </View>
      </View>}>
      {tabNames.map(tab => <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />)}
    </Tabs>
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: 74 + insets.bottom, width: '100%', maxWidth: 1060, alignSelf: 'center', paddingHorizontal: 19, alignItems: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quick add" onPress={actions.quick}
        style={({ pressed }) => ({ height: 52, width: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: c.gold,
          borderWidth: 1, borderColor: c.gold, shadowColor: '#000000', shadowOpacity: 0.32, shadowRadius: 10, shadowOffset: { width: 0, height: 5 },
          elevation: 5, transform: [{ scale: pressed ? 0.93 : 1 }] })}>
        <Icon name="add" size={26} color={c.ink} />
      </Pressable>
    </View>
    {Platform.OS !== 'web' && !data.profile.onboarded && <View style={styles.wrap}>
      <Button label="Continue setup" mode="secondary" onPress={() => show('Welcome to WEALTH OS', <Welcome />)} />
      <Button label="Skip setup" mode="text" onPress={() => void save(state => ({ ...state, profile: { ...state.profile, onboarded: true } }))} />
    </View>}
  </View>;
}
function Welcome() {
  const data = useStore(state => state.data);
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

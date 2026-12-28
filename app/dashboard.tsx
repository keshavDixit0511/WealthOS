import {Fragment, useEffect, useState } from 'react'
import {Compass,Coach} from '../src/coach'
import {homeOrder,HomeExtras} from '../src/organize'
import {plannedMinutes, actionableTask, addDays, labelDate, linkedActivities, loggedMinutes, planOccurrences, taskStatus, todayKey, diffDays, scoreValue, scoreStreaks, officialDay } from '../src/domain'
import {Focus,FocusCard} from '../src/focus'
import { Calendar, Emerald, symbols } from '../src/dashboard';
import { NotificationsList } from './more';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useActions } from '../src/actions';
import { readable, useDialog } from '../src/forms';
import { displayTime, usePlanner } from '../src/planner';
import { useData } from '../src/store';
import { Button, Card, Icon, Ring, Screen, Section, Txt, fonts, styles, useTheme } from '../src/ui';

const priorityOrder = { High: 0, Medium: 1, Low: 2 };

export default function Home() {
  const router = useRouter();
  const actions = useActions();
  const planner = usePlanner();
  const data = useData('active', 'profile', 'programmes', 'tasks', 'records', 'taskLogs', 'scores', 'reminderPermission','prefs');
  const { c } = useTheme();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [instant, tick] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const today = todayKey(data.profile.zone,instant);
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: data.profile.zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant);
  const agenda = planOccurrences(data, today);
  const priorities = agenda.filter(({ task, original }) => !['Cancelled', 'Excused', 'Deferred','Completed'].includes(taskStatus(data, task, original)))
    .sort((a, b) => priorityOrder[a.task.priority] - priorityOrder[b.task.priority]).slice(0, 3);

  const upcoming = Array.from({ length: 7 }, (_, i) => addDays(today, i)).flatMap(day => day === today ? agenda : planOccurrences(data, day))
    .filter(({ task, original }) => actionableTask(taskStatus(data, task, original)) && taskStatus(data, task, original) !== 'Deferred');
  const next = upcoming.find(({ task, date }) => !!task.time && (date !== today || task.time >= now));
  const focus = next?.date===today?next:upcoming.find(row=>row.date===today)??next;
  const visible=(name:string)=>!data.prefs?.hidden.includes(name)
  const { show } = useDialog();
  const programme = data.programmes.find(row => row.id === data.active)!;
  const score = data.scores.find(row => row.programme === data.active && row.day === today);
  const percent = score && scoreValue(score).percentage;
  const name = data.profile.name === 'My programme' ? '' : data.profile.name.split(' ')[0];
  const greeting = now < '12:00' ? 'Good morning' : now < '17:00' ? 'Good afternoon' : 'Good evening';
  const openPlan = (day: string) => router.navigate({pathname:'/plan',params:{day}});
  const blocks:Record<string,React.ReactNode>={'Coach':<><Coach/>    </>, 'Calendar':<>{visible('Calendar')&&<Calendar day={today} select={openPlan}/>}
    </>, 'Up next':<><Card style={{backgroundColor:c.tint,padding:10,gap:6}}>
      <Section title="Up next"/>
      <View style={[styles.between,{backgroundColor:c.panel,borderRadius:12,padding:9}]}>
        <Icon name={focus?symbols[focus.task.pillar]:'calendar-outline'} color={c.gold} size={24}/>
        <View style={{flex:1}}><Txt style={{fontFamily:fonts.bold}}>{focus?.task.title??'Your day is open'}</Txt>
          {focus&&<Txt variant="small">{[focus.date!==today?labelDate(focus.date):'',displayTime(focus.task.time),plannedMinutes(focus.task)?plannedMinutes(focus.task)+' min':''].filter(Boolean).join(' · ')}</Txt>}</View>
        {focus?<Button label={focus.date===today?'Start':'View'} onPress={()=>focus.date===today?show('Focus',<Focus row={focus}/>):openPlan(focus.date)}/>:<Button label="Add a task" onPress={()=>actions.task(today)}/>}
      </View>
    </Card>
    </>, 'Priorities':<>{visible('Priorities')&&(priorities.length ? <Card style={{gap:2}}>
      <Section title="Priorities"/>
      {priorities.map((row, i) => {
        const { task, original } = row;
        const status = taskStatus(data, task, original);
        const done = status === 'Completed';
        const activity = loggedMinutes(linkedActivities(data, task.id, original));
        return <View key={task.id + original} style={[styles.between, { borderTopWidth: i ? 1 : 0, borderColor: c.line, minHeight: 46 }]}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={task.title} aria-checked={done} accessibilityState={{ disabled: pending }}
            disabled={pending} style={[styles.row, { width: 33 }]} onPress={() => {
              setPending(true); setError('');
              void planner.complete(row).catch(error => setError(readable(error))).finally(() => setPending(false));
            }}>
            <Icon name={done ? 'checkbox' : status === 'Partially completed' ? 'remove-circle-outline' : 'square-outline'}
              color={c.gold} size={24} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={done?'View '+task.title:activity?'Edit time':'Log time'}
            onPress={()=>done?openPlan(today):planner.log(row)} style={{flex:1,minHeight:46,justifyContent:'center',paddingRight:38}}>
              <Txt style={{ fontFamily: fonts.bold }}>{task.title}</Txt>
              {!!activity && <Txt variant="small" color={c.sub}>{activity} min logged · {status}</Txt>}

          </Pressable>
        </View>;
      })}
      {!!error && <Txt variant="small" color={c.bad}>{error}</Txt>}
    </Card> : focus && <Button label="Add a task for today" mode="secondary" icon="add" onPress={() => actions.task(today)} />)}
    </>, 'Focus':<>{visible('Focus')&&<FocusCard/>}
    </>, 'Overview':<><HomeExtras today={today} open={openPlan}/>
    </>, 'Check-in':<>{visible('Check-in')&&!!data.reminderPermission && <Card>
      <Section title="Daily check-in" />
      <Button label="Open nightly debrief" mode="text" onPress={() => actions.checkIn(today, 'Nightly debrief')} />
    </Card>}
</>};
  return <Screen title="">
    <View style={styles.between}>
      <View style={[styles.wrap,{alignItems:'center'}]}><Icon name="leaf" color="#D6A337" size={27}/><Txt variant="heading" style={{fontSize:25,lineHeight:34}}>WealthOS</Txt></View>
      <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="Search WealthOS" onPress={()=>show('Global search',<Compass/>)}><Icon name="search-outline" size={26}/></Pressable>
      <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="Reminders" onPress={()=>show('Reminders',<NotificationsList/>)}><Icon name="notifications-outline" size={26}/></Pressable>
    </View>
    <View><Txt variant="title" style={{fontSize:35,lineHeight:40}}>{greeting}{name ? ',\n'+name : ''}</Txt>
      <Txt color={c.sub} style={{marginTop:5}}>{labelDate(today,{weekday:'short',day:'numeric',month:'long'})}</Txt></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Daily score" onPress={()=>actions.score(today)}>
      <Emerald><View style={styles.between}>
        <View style={{flex:1,gap:8,borderRightWidth:1,borderColor:'#FFFFFF44'}}>
          <Txt variant="heading" color="#FFF8E9">Daily score</Txt>
          <Txt color="#FFF8E9">{officialDay(programme,today)?'Day '+(diffDays(programme.start,today)+1)+' of '+(diffDays(programme.start,programme.end)+1):today<programme.start?'Starts '+labelDate(programme.start):'Programme ended'}</Txt>
          <Txt variant="small" color="#FFF8E9"><Icon name="flame" color="#FFCB51" size={16}/> {scoreStreaks(data,today).current}-day streak</Txt>
        </View>
        <Ring progress={(percent??0)/100} center={percent==null?'—':percent+'%'} label="" size={124} colors={{accent:'#FFCB51',track:'#557541',text:'#FFF8E9',label:'#FFFFFF'}}/>
      </View></Emerald>
    </Pressable>
    <View style={{flexDirection:'row',gap:8}}>
      {([['Task','add-circle-outline',()=>actions.task(today)],['Study','book-outline',actions.study],['Expense','wallet-outline',actions.expense]] as const).map(([label,icon,action])=>
        <Pressable key={label} accessibilityRole="button" accessibilityLabel={'Quick '+label} onPress={action}
          style={({pressed})=>({flex:1,minHeight:48,flexDirection:'row',flexWrap:'wrap',gap:5,alignContent:'center',alignItems:'center',justifyContent:'center',borderRadius:14,backgroundColor:c.tint,opacity:pressed?0.6:1})}>
          <Icon name={icon} color={c.gold} size={18}/><Txt variant="small" color={c.gold} style={{fontFamily:fonts.bold}}>{label}</Txt>
        </Pressable>)}
    </View>
    {Array.from(new Set([...data.prefs?.order??[],...homeOrder])).map(key=>visible(key)&&blocks[key]?<Fragment key={key}>{blocks[key]}</Fragment>:null)}
  </Screen>;
}

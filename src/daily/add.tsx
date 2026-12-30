import { useState } from 'react';
import { NativeModules, PermissionsAndroid, Platform, Pressable, Switch, View } from 'react-native';
import { currencies, timeSchema, validDay, type Task, type Currency } from '../domain';
import { useActions } from '../actions';
import { useDialog } from '../forms';
import { requestReminderPermission } from '../notify';
import { AmountField, CategoryField, Selection } from '../finance-fields';
import { Clock, Dates, PickerField } from '../pickers';
import { displayTime } from '../planner';
import { draft, localClock } from '../productivity';
import { inQuietHours } from '../reminder-plan';
import { hasMoney } from '../safety';
import { useStore } from '../store';
import { Button, Card, Field, Icon, Txt, useTheme, Sheet, styles, useSheetBack } from '../ui';
import { Frequency } from './builder';
import { done, entries, newAction, newPlan, schedule, suggestion, updatePlan } from './plans';
import { activity, spend } from './quick';
import { Choice, dateText, Footer, Hint, Switcher, useSubmit, useToday } from './shared';

function DateTime({ date, time, pick }: { date: string; time?: string; pick: (date: string, time: string) => void }) {
  const { c } = useTheme();
  const today = useToday();
  const [which, open] = useState<'Date' | 'Time'>();
  const [input, type] = useState('');
  const calendar = which === 'Date';
  const apply = (v: string) => {
    pick(calendar ? v : date, calendar ? (time ?? '') : v);
    open(undefined);
  };
  return (
    <View style={styles.wrap}>
      {(['Date', 'Time'] as const).map((label) => {
        const day = label === 'Date';
        if (!day && time === undefined) return null;
        return (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => {
              type(day ? date : (time ?? ''));
              open(label);
            }}
            style={{
              flexGrow: 1,
              flexBasis: 125,
              borderWidth: 1,
              borderColor: c.sub + '66',
              borderRadius: 14,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
          >
            <Txt variant="small" color={c.sub}>
              {label}
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Icon name={day ? 'calendar-outline' : 'time-outline'} color={c.gold} size={16} />
              <Txt style={{ flexShrink: 1 }}>
                {day ? (date === today ? 'Today' : dateText(date)) : time ? displayTime(time) : 'Any time'}
              </Txt>
            </View>
          </Pressable>
        );
      })}
      {which && (
        <Sheet title={calendar ? 'Choose date' : 'Start time'} close={() => open(undefined)}>
          {calendar ? <Dates value={date} monthOnly={false} pick={apply} /> : <Clock value={time ?? ''} pick={apply} />}
          <Field label={calendar ? 'Date (YYYY-MM-DD)' : 'Time (HH:mm)'} value={input} onChangeText={type} />
          <Button
            label={'Apply ' + which.toLowerCase()}
            disabled={calendar ? !validDay(input) : !timeSchema.safeParse(input).success}
            onPress={() => apply(input)}
          />
          {!calendar && <Button mode="text" label="No time" onPress={() => apply('')} />}
        </Sheet>
      )}
    </View>
  );
}
type Kind = 'Task' | 'Habit' | 'Activity' | 'Expense';
export function Add({ initial = 'Task', notify }: { initial?: Kind; notify: (s: string) => void }) {
  const today = useToday();
  const actions = useActions();
  const { close } = useDialog();
  const { error, submit, fail } = useSubmit();
  const s = useStore((x) => x.data);
  const [kind, choose] = useState<Kind>(initial);
  const [text, type] = useState('');
  const [date, setDate] = useState(today);
  const [clock, setClock] = useState(initial === 'Activity' ? localClock(s.profile.zone, new Date()) : '');
  const [pattern, setPattern] = useState<Task['repeat']>('Once');
  const [priority, setPriority] = useState<Task['priority']>('Medium');
  const [alert, remind] = useState<boolean>();
  const [listening, listen] = useState(false);
  async function dictate() {
    listen(true);
    try {
      if ((await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) !== 'granted')
        throw Error('Microphone access is off. You can still type.');
      type((await NativeModules.WealthDevice.dictate()).slice(0, 120));
      fail('');
    } catch (e) {
      fail((e as Error).message);
    } finally {
      listen(false);
    }
  }
  const [accepted, accept] = useState(false);
  const [keep, ignore] = useState(false);
  const [panel, show] = useState('');
  const [action, edit] = useState(() => newAction(today));
  const [repeatDraft, repeat] = useState(action);
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [currency, setCurrency] = useState<Currency>(s.currency);
  const [category, setCategory] = useState('');
  const accounts = s.accounts.filter((a) => !['Loan', 'Other liability', 'Investment', 'EPF'].includes(a.type));
  const last = s.transactions.findLast(
    (t) => ['Expense', 'Card purchase'].includes(t.type) && accounts.some((a) => a.id === t.from)
  );
  const [account, pay] = useState(last?.from ?? accounts.find((a) => a.type === 'Cash')?.id ?? '');
  const back = () => show('');
  useSheetBack(panel ? back : undefined);
  const task = kind === 'Task',
    habit = kind === 'Habit',
    expense = kind === 'Expense';
  const hint = task && !keep ? suggestion(text, today) : undefined;
  const auto = hint && !hint.ambiguous && !accepted;
  const day = auto ? hint.day : date;
  const time = auto ? hint.time : clock;
  const title = hint && (auto || accepted) ? hint.title : text;
  const candidates = (kind === 'Activity' && validDay(day) ? entries(s.daily?.plans ?? [], day) : [])
    .filter(({ a }) => a.logs[day] !== -1 && !done(a, day))
    .sort(
      (x, y) =>
        Number(y.a.title.toLowerCase() === text.toLowerCase()) - Number(x.a.title.toLowerCase() === text.toLowerCase())
    );
  const match = candidates.find((r) => r.a.id === link);
  const valid = validDay(day) && (!time || timeSchema.safeParse(time).success);
  function save() {
    let feedback = expense
      ? 'Expense saved'
      : habit
        ? 'Habit added'
        : task
          ? 'Task added · ' + dateText(day)
          : 'Activity logged';
    void submit(
      async () => {
        if (!valid || !title.trim()) throw Error('Check the name and date.');
        if (!task && !habit && day > today) throw Error('Choose today or an earlier date.');
        if (habit && action.reminder !== undefined && !timeSchema.safeParse(action.reminder).success)
          throw Error('Choose a reminder time.');
        if (habit && action.reminder && inQuietHours(action.reminder, s.quietStart, s.quietEnd))
          throw Error('Choose a time outside quiet hours (' + s.quietStart + ' – ' + s.quietEnd + ').');
        const wants = (habit && !!action.reminder) || (task && !!time && alert === true);
        const permission = wants && Platform.OS !== 'web' && (await requestReminderPermission());
        if (wants && !permission) feedback = (task ? 'Task' : 'Habit') + ' saved. Notifications are off.';
        await useStore.getState().save((state) => {
          if (task)
            return {
              ...state,
              reminderPermission: state.reminderPermission || permission,
              tasks: [
                ...state.tasks,
                {
                  ...draft(state, day, title),
                  minutes: 0,
                  time,
                  priority,
                  repeat: pattern,
                  alert: time ? alert : undefined,
                },
              ],
            };
          if (habit) {
            const item = { ...action, title, reminder: action.reminder };
            return {
              ...updatePlan(state, { ...newPlan(today, item), title }),
              reminderPermission: state.reminderPermission || permission,
            };
          }
          if (expense) return spend(state, day, text, currency, account, category);
          return activity(state, day, time, title, minutes, note, match);
        });
      },
      () => {
        close();
        notify(feedback);
      }
    );
  }
  if (panel === 'Repeat')
    return (
      <>
        <Frequency a={repeatDraft} set={repeat} />
        <Footer
          label="Apply"
          back={back}
          disabled={!repeatDraft.days.length}
          run={() => {
            edit(repeatDraft);
            back();
          }}
        />
      </>
    );
  const label = expense
    ? 'How much did you spend?'
    : habit
      ? 'What do you want to repeat?'
      : task
        ? 'What’s on your mind?'
        : 'What did you do?';
  return (
    <>
      <Switcher
        options={['Task', 'Habit', 'Activity', 'Expense', 'Study'] as const}
        value={kind}
        select={(v) => {
          if (v === 'Study') return actions.study();
          if (kind === v) return;
          if (expense || v === 'Expense') type('');
          setDate(today);
          setClock(v === 'Activity' ? localClock(s.profile.zone, new Date()) : '');
          accept(false);
          ignore(false);
          fail('');
          choose(v);
          back();
        }}
      />
      {expense ? (
        <AmountField large autoFocus currency={currency} label={label} value={text} onChangeText={type} />
      ) : (
        <Field
          returnKeyType="done"
          onSubmitEditing={() => {
            if (text.trim() && valid && (!habit || action.days.length)) save();
          }}
          key={kind}
          autoFocus
          accessibilityLabel={label}
          label={task ? 'Task name' : habit ? 'Habit name' : 'Activity'}
          value={text}
          maxLength={120}
          placeholder={task ? 'Call Mum' : habit ? 'Stretch' : 'Cycling'}
          onChangeText={(v) => {
            type(v);
            if (accepted && hint) {
              accept(false);
              setDate(today);
              setClock('');
            }
            ignore(false);
          }}
        />
      )}
      {task && Platform.OS === 'android' && Number(Platform.Version) >= 31 && NativeModules.WealthDevice && !text && (
        <Button
          label={listening ? 'Listening…' : 'Speak a task'}
          mode="text"
          icon="mic-outline"
          disabled={listening}
          onPress={dictate}
        />
      )}
      {task && hint?.ambiguous && !accepted ? (
        <Card>
          <Txt>
            {displayTime(hint.ambiguous[0])} or {displayTime(hint.ambiguous[1])}?
          </Txt>
          <View style={styles.wrap}>
            {hint.ambiguous.map((t) => (
              <Button
                key={t}
                label={displayTime(t)}
                onPress={() => {
                  accept(true);
                  setDate(hint.day);
                  setClock(t);
                }}
              />
            ))}
          </View>
          <Button label="Keep as typed" mode="text" onPress={() => ignore(true)} />
        </Card>
      ) : habit ? (
        <>
          <Choice
            title="Repeat"
            value={schedule(action)}
            icon="repeat-outline"
            open={() => {
              repeat(action);
              show('Repeat');
            }}
          />
          <Choice
            title="Reminder"
            value={action.reminder || 'Off'}
            icon="notifications-outline"
            open={() => edit({ ...action, reminder: action.reminder !== undefined ? undefined : '08:30' })}
          />
          {action.reminder !== undefined && (
            <PickerField
              label="Reminder time"
              kind="time"
              value={action.reminder}
              onChangeText={(reminder) => edit({ ...action, reminder })}
            />
          )}
          <Hint>It starts today. You can change the days or add more actions later in Plans.</Hint>
        </>
      ) : (
        <>
          {expense && (
            <>
              {!hasMoney(s) && (
                <Selection
                  label="Currency"
                  options={currencies}
                  value={currency}
                  select={(v) => setCurrency(v as Currency)}
                />
              )}
              <Choice
                title="Paid from"
                icon="wallet-outline"
                value={accounts.find((a) => a.id === account)?.name || 'Cash'}
                open={() => show(panel === 'pay' ? '' : 'pay')}
              />
              {panel === 'pay' && (
                <>
                  {!accounts.some((a) => a.type === 'Cash') && (
                    <Button
                      label="Cash"
                      mode="secondary"
                      onPress={() => {
                        pay('');
                        back();
                      }}
                    />
                  )}
                  {accounts.map((a, i) => (
                    <Button
                      key={a.id}
                      label={a.name + ' · ' + (i + 1)}
                      mode="secondary"
                      onPress={() => {
                        pay(a.id);
                        back();
                      }}
                    />
                  ))}
                </>
              )}
              <CategoryField value={category} select={setCategory} />
            </>
          )}
          <DateTime
            date={day}
            time={expense ? undefined : time}
            pick={(d, t) => {
              accept(true);
              setDate(d);
              setClock(t);
            }}
          />
          {task && !!time && (
            <>
              <View style={styles.between}>
                <Txt>Remind me</Txt>
                <Switch
                  accessibilityLabel="Remind me"
                  value={alert ?? !!(s.reminderPermission && s.prefs?.alerts)}
                  onValueChange={remind}
                />
              </View>
              {(alert ?? (s.reminderPermission && s.prefs?.alerts)) && inQuietHours(time, s.quietStart, s.quietEnd) && (
                <Hint>This time is in quiet hours. The start alert will be silent.</Hint>
              )}
            </>
          )}
          {task && (
            <>
              <Selection
                label="Repeat"
                icon="repeat-outline"
                value={pattern}
                options={['Once', 'Daily', 'Weekdays', 'Weekly', 'Monthly']}
                select={(v) => setPattern(v as Task['repeat'])}
              />
              <Selection
                label="Priority"
                icon="flag-outline"
                value={priority}
                options={['High', 'Medium', 'Low']}
                select={(v) => setPriority(v as Task['priority'])}
              />
            </>
          )}
          {hint && (
            <>
              <Hint>
                Save “{title}” on {dateText(day)}
                {time ? ' at ' + displayTime(time) : ''}.
              </Hint>
              <Button
                label="Keep as typed"
                mode="text"
                onPress={() => {
                  ignore(true);
                  accept(false);
                  setDate(today);
                  setClock('');
                }}
              />
            </>
          )}
          {kind === 'Activity' && (
            <>
              <Field label="Minutes (optional)" keyboardType="number-pad" value={minutes} onChangeText={setMinutes} />
              {!!candidates.length && (
                <>
                  <Choice
                    title="Link to a plan"
                    value={match?.a.title ?? 'None'}
                    open={() => show(panel === 'link' ? '' : 'link')}
                  />
                  {panel === 'link' && (
                    <Card>
                      {candidates.map((r) => (
                        <Choice
                          key={r.a.id}
                          title={r.a.title}
                          value={r.p.title}
                          open={() => {
                            setLink(r.a.id);
                            back();
                          }}
                        />
                      ))}
                      <Button
                        label="None"
                        mode="text"
                        onPress={() => {
                          setLink('');
                          back();
                        }}
                      />
                    </Card>
                  )}
                  {match && <Hint>Logging this will also update {match.a.title} once.</Hint>}
                </>
              )}
              {panel === 'note' ? (
                <Field label="Note" value={note} onChangeText={setNote} />
              ) : (
                <Button label="Add a note" icon="add" mode="text" onPress={() => show('note')} />
              )}
            </>
          )}
        </>
      )}
      {error}
      <Button
        label={expense ? 'Save expense' : task ? 'Add task' : habit ? 'Add habit' : 'Log activity'}
        disabled={!text.trim() || !valid || (habit && !action.days.length)}
        onPress={save}
      />
    </>
  );
}

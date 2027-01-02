import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { amountMinor, labelDate, type BusinessProfile, type RecordItem } from '../domain';
import { useData } from '../store';
import { Hint, useToday } from '../daily/shared';
import { Choices, Group } from '../fitness/controls';
import { Page } from '../history';
import { Card, Button, Icon, IconButton, Row, Screen, Sheet, Txt, fonts, styles, useTheme } from '../ui';
import { Storefront, Waves } from './art';
import { books, profiles, type Book } from './model';
import { EntryForm, MonthPicker, ProfileForm, type Entry } from './forms';
import { Badge, Chart, Figure, MonthNav, Summary, useMoney } from './visuals';

type ViewName = 'all' | 'profile' | 'history' | 'chart';
type Dialog = 'switch' | 'month' | 'edit' | 'new' | Entry;

function Welcome({ create }: { create: () => void }) {
  const { c, dark } = useTheme();
  return (
    <>
      <Card style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
        <View style={{ backgroundColor: dark ? '#143c36' : '#e3f2e9' }}>
          <Storefront />
        </View>
        <View style={{ padding: 17, gap: 13 }}>
          <Txt variant="heading" style={{ fontSize: 23, lineHeight: 30, textAlign: 'center' }}>
            What’s your business?
          </Txt>
          <Txt color={c.sub} style={{ textAlign: 'center', paddingHorizontal: 12 }}>
            Give it a name and tell us what you do. You can start before your first sale.
          </Txt>
          <Button label="Add my first business" icon="add" onPress={create} />
        </View>
      </Card>
      <Card style={{ paddingVertical: 6 }}>
        <Row
          icon="storefront-outline"
          title="Have more than one?"
          body="Each business has its own details, income and expenses."
        />
      </Card>
    </>
  );
}
function OverviewCard({ book: { profile, values }, open }: { book: Book; open: () => void }) {
  const { c } = useTheme();
  const item = (label: string, value: number, highlight = false) => (
    <View style={{ flexGrow: 1, flexBasis: 75 }}>
      <Txt variant="small" color={c.sub}>
        {label}
      </Txt>
      <Figure small ink={highlight ? c.gold : c.text} value={value} />
    </View>
  );
  return (
    <Card label={profile.title} onPress={open} style={{ gap: 14, padding: 17 }}>
      <View style={styles.between}>
        <Badge profile={profile} />
        <View style={{ flex: 1 }}>
          <Txt variant="heading">{profile.title}</Txt>
          {!!profile.about && (
            <Txt variant="small" color={c.sub} lines={2}>
              {profile.about}
            </Txt>
          )}
        </View>
        <Icon name="chevron-forward" size={18} color={c.sub} />
      </View>
      <View style={[styles.wrap, { borderTopWidth: 1, borderColor: c.line, paddingTop: 11 }]}>
        {item('Income', values.income)}
        {item('Expenses', values.expenses)}
        {item('Profit', values.profit, true)}
      </View>
    </Card>
  );
}

function TransactionList({
  rows,
  edit,
  full = false,
}: {
  rows: RecordItem[];
  edit: (r: RecordItem) => void;
  full?: boolean;
}) {
  const { c } = useTheme();
  const { currency } = useData('currency');
  const today = useToday(),
    money = useMoney();
  const [filter, choose] = useState('All');
  const visible = full
    ? rows.filter((r) => filter === 'All' || r.fields.Type === (filter === 'Income' ? 'Revenue' : 'Expense'))
    : rows.slice(0, 3);
  return (
    <>
      {full && <Choices items={['All', 'Income', 'Expenses']} value={filter} select={choose} />}
      {visible.length ? (
        <Card style={{ gap: 0, paddingVertical: 2 }}>
          <Page
            key={filter}
            rows={visible}
            render={(r) => {
              const incoming = r.fields.Type === 'Revenue',
                tone = incoming ? c.gold : c.amber;
              const amount = (incoming ? '+' : '−') + money(amountMinor(r.fields.Amount || '0', currency));
              return (
                <Pressable
                  key={r.id}
                  accessibilityRole="button"
                  accessibilityLabel={r.title}
                  accessibilityHint={amount + ' · Edit transaction'}
                  onPress={() => edit(r)}
                  style={[
                    styles.between,
                    {
                      minHeight: 58,
                      paddingVertical: 7,
                      borderBottomWidth: r === visible[visible.length - 1] ? 0 : 1,
                      borderBottomColor: c.line,
                    },
                  ]}
                >
                  <View style={[styles.tileIcon, { backgroundColor: tone + '19' }]}>
                    <View style={{ transform: [{ rotate: incoming ? '225deg' : '45deg' }] }}>
                      <Icon name="arrow-up-outline" color={tone} size={19} />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt lines={2} style={{ fontFamily: fonts.bold, fontSize: 14 }}>
                      {r.title}
                    </Txt>
                    <Txt variant="small" color={c.sub}>
                      {r.day === today ? 'Today, ' : ''}
                      {labelDate(r.day)}
                    </Txt>
                  </View>
                  <Txt style={{ fontFamily: fonts.heavy, maxWidth: '48%', textAlign: 'right' }} color={tone}>
                    {amount}
                  </Txt>
                </Pressable>
              );
            }}
          />
        </Card>
      ) : (
        <Hint>{filter === 'All' ? 'No transactions this month.' : 'No matching transactions.'}</Hint>
      )}
      {full && !!visible.length && (
        <Txt variant="small" color={c.sub}>
          Tap a transaction to edit the amount, date or note.
        </Txt>
      )}
    </>
  );
}

function Outline({
  onPress,
  label = 'Add another business',
  icon = 'add',
}: {
  onPress: () => void;
  label?: string;
  icon?: 'add' | 'receipt-outline';
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.button, { backgroundColor: c.panel, borderColor: c.line }]}
    >
      <Icon name={icon} color={c.gold} size={19} />
      <Txt color={c.gold} style={{ flexShrink: 1, fontFamily: fonts.heavy }}>
        {label}
      </Txt>
    </Pressable>
  );
}
function Switcher({
  items,
  selected,
  pick,
  create,
  all,
  close,
}: {
  items: BusinessProfile[];
  selected: BusinessProfile;
  pick: (p: BusinessProfile) => void;
  create: () => void;
  all: () => void;
  close: () => void;
}) {
  const { c } = useTheme();
  return (
    <Sheet title="Switch business" close={close}>
      {items.map((p) => (
        <Card
          key={p.id}
          label={p.title}
          onPress={() => pick(p)}
          style={p.id === selected.id ? { borderColor: c.gold, backgroundColor: c.tint } : {}}
        >
          <View style={styles.between}>
            <Badge profile={p} size={43} />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontFamily: fonts.heavy }}>{p.title}</Txt>
              {!!p.about && (
                <Txt variant="small" color={c.sub} lines={2}>
                  {p.about}
                </Txt>
              )}
            </View>
            <Icon name={p.id === selected.id ? 'checkmark-circle-outline' : 'chevron-forward'} color={c.gold} />
          </View>
        </Card>
      ))}
      <Outline onPress={create} />
      <Button label="View all businesses" mode="text" onPress={all} />
    </Sheet>
  );
}

export function Business({ picker }: { picker: ReactNode }) {
  const { active, records, businesses, currency } = useData('active', 'records', 'businesses', 'currency');
  const { c } = useTheme(),
    today = useToday(),
    money = useMoney();
  const [picked, setMonth] = useState<string>();
  const month = picked ?? today.slice(0, 7);
  const items = useMemo(() => profiles(businesses ?? [], records, active), [businesses, records, active]);
  const { byId, all, months } = useMemo(
    () => books(items, records, month, currency),
    [items, records, month, currency]
  );
  const [selected, select] = useState<string>();
  const [view, show] = useState<ViewName>('all');
  const [dialog, open] = useState<Dialog>();
  const close = () => open(undefined);
  const book = selected !== undefined ? byId.get(selected) : undefined;
  const p = book?.profile;
  const home = view === 'all' || !p;
  const create = () => open('new');
  const choose = () => open('month');
  const change = () => open('switch');
  const edit = (r: RecordItem) => open({ kind: r.fields.Type === 'Revenue' ? 'Revenue' : 'Expense', existing: r });
  const visit = (id: string, income = false) => {
    select(id);
    show('profile');
    open(income ? { kind: 'Revenue' } : undefined);
  };
  const back = useCallback(() => show(view === 'profile' ? 'all' : 'profile'), [view]);
  useFocusEffect(
    useCallback(() => {
      if (home) return;
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => listener.remove();
    }, [home, back])
  );
  const start = book && !book.hasActivity && !book.profile.earning;
  const chart = book && book.hasIncome;
  const history = (month: string) => {
    setMonth(month);
    show('history');
  };
  const arrow = (
    <IconButton name="chevron-back" label={view === 'profile' ? 'All businesses' : 'Back to business'} onPress={back} />
  );
  const add = <Outline onPress={create} />;
  function dashboard(b: Book) {
    const profile = b.profile;
    return (
      <>
        <View style={styles.between}>
          {arrow}
          <Pressable
            style={[styles.between, { flex: 1, gap: 7, justifyContent: 'flex-start' }]}
            accessibilityRole="button"
            accessibilityLabel="Switch business"
            onPress={change}
          >
            <Badge profile={profile} size={42} />
            <Txt variant="heading" style={{ flexShrink: 1, fontSize: 21, lineHeight: 27 }}>
              {profile.title}
            </Txt>
            <Icon name="chevron-down" size={17} />
          </Pressable>
          <IconButton name="create-outline" label="Edit business" onPress={() => open('edit')} />
        </View>
        {!!profile.about && (
          <Txt color={c.sub} style={{ fontSize: 14, marginTop: -6 }}>
            {profile.about}
          </Txt>
        )}
        {start ? (
          <View style={{ padding: 21, borderRadius: 22, overflow: 'hidden', backgroundColor: '#0c5346', gap: 6 }}>
            <Waves />
            <Txt variant="label" color="#c7ecdf">
              JUST STARTING
            </Txt>
            <Txt variant="heading" color="white">
              Ready for your first sale
            </Txt>
            <Txt variant="small" color="#d4ede4">
              Record income or expenses at any time.
            </Txt>
          </View>
        ) : (
          <Summary values={b.values} month={month} choose={choose} />
        )}
        <View style={styles.between}>
          <View style={{ flex: 1 }}>
            <Button label="Income" icon="add" onPress={() => open({ kind: 'Revenue' })} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Expense"
            onPress={() => open({ kind: 'Expense' })}
            style={[styles.button, { flex: 1, backgroundColor: c.panel, borderColor: c.line, paddingHorizontal: 0 }]}
          >
            <Icon name="remove" color={c.amber} size={20} />
            <Txt style={{ fontFamily: fonts.heavy, flexShrink: 1 }}>Expense</Txt>
          </Pressable>
        </View>
        {start ? (
          <>
            <Card style={{ alignItems: 'center', padding: 22 }}>
              <View style={[styles.tileIcon, { backgroundColor: c.tint, width: 54, height: 54 }]}>
                <Icon name="receipt-outline" size={26} color={c.gold} />
              </View>
              <Txt variant="heading">No transactions yet</Txt>
              <Txt color={c.sub} style={{ textAlign: 'center' }}>
                Paid for supplies already? Tap Expense to record a cost before your first sale.
              </Txt>
            </Card>
            {add}
          </>
        ) : (
          <>
            {chart && <Chart values={b.bars} months={months} expand={() => show('chart')} select={history} />}
            <Group
              title="Recent transactions"
              aside={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="View all"
                  hitSlop={10}
                  onPress={() => show('history')}
                >
                  <Txt variant="small" style={{ fontFamily: fonts.heavy }} color={c.gold}>
                    View all
                  </Txt>
                </Pressable>
              }
            >
              <TransactionList rows={b.rows} edit={edit} />
            </Group>
          </>
        )}
      </>
    );
  }
  return (
    <Screen
      key={view + (selected ?? '')}
      title={home ? (items.length ? 'My businesses' : 'Business') : ''}
      action={picker}
    >
      {home ? (
        !items.length ? (
          <Welcome create={create} />
        ) : (
          <>
            <Summary values={all} all month={month} choose={choose} />
            <Group title="Businesses">
              {Array.from(byId.values(), (b) => (
                <OverviewCard key={b.profile.id} book={b} open={() => visit(b.profile.id)} />
              ))}
            </Group>
            {add}
          </>
        )
      ) : (
        book &&
        p &&
        (view === 'profile' ? (
          dashboard(book)
        ) : (
          <>
            <View style={styles.between}>
              {arrow}
              <Txt variant="title" style={{ flex: 1, fontSize: 24 }}>
                {view === 'history' ? 'Transactions' : 'Monthly income'}
              </Txt>
            </View>
            <Card label="Switch business" onPress={change}>
              <View style={styles.between}>
                <Badge profile={p} />
                <View style={{ flex: 1 }}>
                  {view === 'chart' && (
                    <Txt variant="label" color={c.sub}>
                      BUSINESS
                    </Txt>
                  )}
                  <Txt variant="heading">{p.title}</Txt>
                </View>
                <Txt variant="small" color={c.gold}>
                  Switch
                </Txt>
                <Icon name="chevron-down" color={c.gold} size={17} />
              </View>
            </Card>
            {view === 'history' ? (
              <>
                <MonthNav month={month} choose={choose} set={setMonth} />
                <TransactionList key={month} rows={book.rows} edit={edit} full />
              </>
            ) : (
              chart && (
                <>
                  <Chart months={months} values={book.bars} select={history} />
                  <Hint>{comparison(book.bars, months, money)} Expenses are shown separately on your dashboard.</Hint>
                  <Outline
                    label={'View ' + labelDate(month + '-01', { month: 'long' }) + ' transactions'}
                    icon="receipt-outline"
                    onPress={() => history(month)}
                  />
                </>
              )
            )}
          </>
        ))
      )}
      {dialog === 'month' && (
        <MonthPicker
          month={month}
          select={(m) => {
            setMonth(m);
            close();
          }}
          close={close}
        />
      )}
      {dialog === 'switch' && p && (
        <Switcher
          items={items}
          selected={p}
          pick={(item) => visit(item.id)}
          create={create}
          close={close}
          all={() => {
            show('all');
            close();
          }}
        />
      )}
      {(dialog === 'new' || dialog === 'edit') && (
        <ProfileForm old={dialog === 'edit' ? p : undefined} first={!items.length} close={close} done={visit} />
      )}
      {typeof dialog === 'object' && p && (
        <EntryForm
          {...dialog}
          profile={p}
          close={close}
          done={(m) => {
            setMonth(m);
            close();
          }}
        />
      )}
    </Screen>
  );
}

function comparison(values: number[], months: string[], money: (n: number) => string) {
  const d = values[5] - values[4];
  const label = (i: number) => labelDate(months[i] + '-01', { month: 'long' });
  return !d
    ? 'Income was the same in both months.'
    : 'You received ' +
        money(Math.abs(d)) +
        (d > 0 ? ' more' : ' less') +
        ' in ' +
        label(5) +
        ' than in ' +
        label(4) +
        '.';
}

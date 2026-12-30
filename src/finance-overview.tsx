import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Panel } from './daily/visuals';
import { useActions } from './actions';
import { useDialog } from './forms';
import { Emerald } from './dashboard';
import { formatMoney, isExpense, labelDate, type Currency, type Tx } from './domain';
import { Icon, Row, Txt, fonts, styles, useTheme, type IconName } from './ui';

export function MoneyHero({
  value,
  income,
  spent,
  available,
  commitments,
  period,
  month,
  accounts,
  provisional,
  history,
  details,
  open,
}: {
  value: string;
  income: string;
  spent: string;
  available: string;
  commitments: string;
  period: string;
  month: string;
  accounts: number;
  provisional: boolean;
  history: number[];
  details: () => void;
  open: () => void;
}) {
  const { show } = useDialog();
  const actions = useActions();
  const delta = history[0] > 0 ? (history[29] / history[0] - 1) * 100 : null;
  return (
    <Panel>
      <Pressable accessibilityRole="button" accessibilityLabel="Safe to spend" onPress={details} style={{ gap: 5 }}>
        <Txt variant="small" color="#DCF4E8">
          Safe to spend · {period} ⓘ
        </Txt>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ color: 'white', fontFamily: fonts.heavy, fontSize: 34, letterSpacing: -1 }}
        >
          {available}
        </Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        {[
          ['In · ' + month, income],
          ['Out · ' + month, spent],
          ['Committed', commitments],
        ].map(([label, amount], i) => (
          <Pressable
            key={label}
            disabled={i !== 2}
            accessibilityRole={i === 2 ? 'button' : undefined}
            accessibilityLabel={i === 2 ? 'Upcoming payments' : undefined}
            onPress={open}
            style={{ flex: 1, minHeight: 45 }}
          >
            <Txt variant="small" color="#D1E7DE">
              {label}
              {i === 2 ? ' ›' : ''}
            </Txt>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ color: 'white', fontFamily: fonts.heavy, fontSize: 16 }}
            >
              {amount}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accounts ? 'Net worth history' : 'Add your first account'}
        onPress={() =>
          accounts
            ? show(
                'Net worth',
                <>
                  <Emerald values={history}>
                    <Txt variant="metric" color="#FFFFFF">
                      {value}
                    </Txt>
                    <Txt color="#D7F1CA">Last 30 days</Txt>
                  </Emerald>
                  <Txt variant="small">
                    Assets less debts. The chart includes opening balances throughout the period.
                  </Txt>
                </>
              )
            : actions.account()
        }
        style={[styles.between, { borderTopWidth: 1, borderColor: '#FFFFFF35', paddingTop: 10, minHeight: 44 }]}
      >
        <View style={{ flex: 1 }}>
          <Txt color="white">{accounts ? 'Net worth' : 'Add your first account'}</Txt>
          {!!accounts && (
            <Txt variant="small" color="#D1E7DE">
              {provisional
                ? 'Estimated balances'
                : delta === null
                  ? 'Assets less debts'
                  : (delta >= 0 ? '+' : '') + delta.toFixed(1) + '% in 30 days'}
            </Txt>
          )}
        </View>
        {!!accounts && (
          <Txt color="white" style={{ fontFamily: fonts.heavy, flexShrink: 1 }}>
            {value}
          </Txt>
        )}
        <Icon name="chevron-forward" color="white" size={16} />
      </Pressable>
    </Panel>
  );
}
export function Shortcuts({ accounts }: { accounts: () => void }) {
  const actions = useActions();
  const { dark } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const items = [
    ['Expense', 'arrow-up-outline', '#FCE5DA', '#A33B22', () => actions.transaction('Expense')],
    ['Income', 'arrow-down-outline', '#D9F1DF', '#126339', () => actions.transaction('Income')],
    ['Transfer', 'swap-horizontal-outline', '#E3EBFF', '#305099', () => actions.transaction('Transfer')],
    ['Accounts', 'wallet-outline', '#EFE6FD', '#654393', accounts],
  ] as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 }}>
      {items.map(([label, icon, bg, fg, tap]) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={tap}
          style={({ pressed }) => ({
            alignItems: 'center',
            width: width / fontScale < 305 ? '50%' : '25%',
            gap: 6,
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 18,
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: dark ? fg : bg,
            }}
          >
            <Icon name={icon} color={dark ? bg : fg} size={23} />
          </View>
          <Txt variant="small" style={{ fontFamily: fonts.heavy }}>
            {label}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}
export function TransactionRow({
  tx,
  currency,
  open,
  full = false,
}: {
  tx: Tx;
  currency: Currency;
  open: () => void;
  full?: boolean;
}) {
  const { c } = useTheme();
  const incoming = tx.type === 'Income' || tx.type === 'Value gain';
  const outgoing = isExpense(tx.type) || tx.type === 'Value loss';
  const icons: Record<string, IconName> = {
    Food: 'restaurant-outline',
    Lunch: 'restaurant-outline',
    Travel: 'train-outline',
    Shopping: 'bag-outline',
    Rent: 'home-outline',
    Groceries: 'cart-outline',
  };
  const category = tx.split?.map((x) => x.category).join(', ') ?? tx.category;
  const body = [
    labelDate(tx.day),
    tx.refundOf ? 'Refund' : full ? tx.type : '',
    category !== tx.title ? category : '',
    tx.match ? 'Matched' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Row
      title={tx.title}
      body={body}
      icon={
        incoming ? 'arrow-down-outline' : outgoing ? (icons[category] ?? 'receipt-outline') : 'swap-horizontal-outline'
      }
      color={incoming ? c.good : c.gold}
      onPress={open}
      end={
        <Txt
          variant="small"
          style={{ fontFamily: fonts.heavy, maxWidth: '44%', textAlign: 'right' }}
          color={incoming ? c.good : c.text}
        >
          {incoming ? '+' : outgoing ? '−' : ''}
          {formatMoney(tx.amount, currency)}
        </Txt>
      }
    />
  );
}
export function FlowSummary({ income, expenses, currency }: { income: number; expenses: number; currency: Currency }) {
  const { c } = useTheme();
  return (
    <View style={styles.between}>
      {(
        [
          ['Income', income, c.good, 'arrow-down-outline'],
          ['Expenses', expenses, c.bad, 'arrow-up-outline'],
        ] as const
      ).map(([label, amount, color, icon]) => (
        <View key={label} style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name={icon} size={16} color={color} />
            <Txt variant="small" color={c.sub}>
              {label}
            </Txt>
          </View>
          <Txt style={{ fontFamily: fonts.heavy, fontSize: 18 }}>{formatMoney(amount, currency)}</Txt>
        </View>
      ))}
    </View>
  );
}

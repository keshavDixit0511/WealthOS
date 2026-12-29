import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Circle } from 'react-native-svg';
import { useActions } from './actions';
import { useDialog } from './forms';
import { Emerald } from './dashboard';
import { formatMoney, isExpense, labelDate, type Currency, type Tx } from './domain';
import { Icon, Row, Txt, fonts, styles, useTheme, type IconName } from './ui';

export function MoneyHero({
  value,
  available,
  commitments,
  period,
  accounts,
  provisional,
  history,
  details,
  open,
}: {
  value: string;
  available: string;
  commitments: string;
  period: string;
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
    <LinearGradient
      colors={['#10594C', '#073A36']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 23, overflow: 'hidden' }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0 }}>
        <Svg width={179} height={128} viewBox="0 0 179 128">
          <Circle cx={129} cy={42} r={32} fill="#F5D17A" opacity={0.09} />
          <Circle cx={129} cy={42} r={22} fill="#FFDC8B" />
          <Path d="M0 114 Q45 109 75 73 T126 58 Q155 68 182 26 V128 H0Z" fill="#5AAE89" />
          <Path d="M0 120 C50 102 62 60 100 78 Q144 92 181 44 V128 H0Z" fill="#267F68" />
          <Path d="M0 128 Q71 81 109 93 T182 78 V128Z" fill="#176454" />
          <Path
            d="M68 41 q5 -3 10 2 q1 -6 8 -7 M84 24 q4 -2 7 1 q1 -4 6 -5"
            fill="none"
            stroke="#C8EBC8"
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        </Svg>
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
                  <Txt variant="small">Assets less debts. The chart includes opening balances throughout the period.</Txt>
                </>
              )
            : actions.account()
        }
        style={{ minHeight: 128, justifyContent: 'center', padding: 18, gap: 4 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Txt variant="small" color="#DCF4E8">
            Net worth
          </Txt>
          {!!accounts && <Icon name="chevron-forward" color="#DCF4E8" size={13} />}
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            width: '73%',
            color: '#FFFFFF',
            fontFamily: fonts.heavy,
            fontSize: value.length > 12 ? 21 : value.length > 8 ? 27 : 36,
            letterSpacing: -1,
          }}
        >
          {value}
        </Text>
        <Txt variant="small" color="#CDF7B7">
          {!accounts
            ? 'Add your first account  →'
            : provisional
              ? 'Estimated balances'
              : delta === null
                ? 'Assets less debts'
                : (delta >= 0 ? '+' : '') + delta.toFixed(1) + '% in 30 days'}
        </Txt>
      </Pressable>
      <View
        style={{
          backgroundColor: '#073C35',
          paddingHorizontal: 17,
          paddingVertical: 14,
          gap: 9,
          borderTopWidth: 1,
          borderColor: '#FFFFFF24',
        }}
      >
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Safe to spend"
            onPress={details}
            style={{ flex: 1, gap: 3 }}
          >
            <Txt variant="small" color="#D1E7DE">
              Safe to spend ⓘ
            </Txt>
            <Txt color="#CCF2A7" style={{ fontFamily: fonts.heavy }}>
              {available}
            </Txt>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Upcoming payments"
            onPress={open}
            style={{ flex: 1, gap: 3, borderLeftWidth: 1, borderColor: '#FFFFFF35', paddingLeft: 14 }}
          >
            <Txt variant="small" color="#D1E7DE">
              Committed
            </Txt>
            <Txt color="#FFFFFF" style={{ fontFamily: fonts.heavy }}>
              {commitments}
            </Txt>
          </Pressable>
        </View>
        <Txt variant="small" color="#B6D4C7">
          {period}
        </Txt>
      </View>
    </LinearGradient>
  );
}
export function Shortcuts() {
  const actions = useActions();
  const { dark } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const items = [
    ['Expense', 'arrow-up-outline', '#FCE5DA', '#A33B22', () => actions.transaction('Expense')],
    ['Income', 'arrow-down-outline', '#D9F1DF', '#126339', () => actions.transaction('Income')],
    ['Transfer', 'swap-horizontal-outline', '#E3EBFF', '#305099', () => actions.transaction('Transfer')],
    ['Add bill', 'receipt-outline', '#FBEDC9', '#82540D', () => actions.record('bills')],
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
      icon={incoming ? 'arrow-down-outline' : outgoing ? (icons[category] ?? 'receipt-outline') : 'swap-horizontal-outline'}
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

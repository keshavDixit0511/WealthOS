import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { type BusinessProfile, labelDate, formatMoney } from '../domain';
import { Card, Icon, Txt, fonts, styles, useTheme } from '../ui';
import { useData } from '../store';
import { Waves } from './art';
import { type Totals, shift } from './model';

export const symbols = {
  cake: 'cake-variant-outline',
  camera: 'camera-outline',
  store: 'storefront-outline',
  brush: 'palette-outline',
  book: 'book-open-variant',
  briefcase: 'briefcase-outline',
  food: 'silverware-fork-knife',
  code: 'code-tags',
  flower: 'flower-outline',
} as const;
export function Badge({ profile: p, size = 46 }: { profile: BusinessProfile; size?: number }) {
  const { c } = useTheme(),
    color = c[p.tone];
  return (
    <View
      style={{
        backgroundColor: color + '1B',
        borderRadius: 16,
        height: size,
        width: size,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons name={symbols[p.icon]} size={24} color={color} />
    </View>
  );
}

export function useMoney() {
  const { currency } = useData('currency');
  return (v: number) => formatMoney(v, currency);
}
export function Figure({
  value,
  large = false,
  ink,
  small = false,
}: {
  value: number;
  large?: boolean;
  ink?: string;
  small?: boolean;
}) {
  const money = useMoney();
  const label = money(value);
  const size = large ? 34 : small ? 16 : 18;
  return (
    <Txt
      color={ink}
      style={{
        fontFamily: fonts.heavy,
        fontSize: Math.max(13, size - Math.max(0, label.length - (large ? 14 : 9)) * 2),
        letterSpacing: large ? -1.2 : -0.5,
        lineHeight: large ? 42 : 23,
        fontVariant: ['tabular-nums'],
      }}
    >
      {label}
    </Txt>
  );
}
export const monthText = (m: string) => labelDate(m + '-01', { month: 'long', year: 'numeric' });
export function Summary({
  values: v,
  all = false,
  month,
  choose,
}: {
  values: Totals;
  all?: boolean;
  month: string;
  choose: () => void;
}) {
  const { dark } = useTheme();
  const metric = (label: string, value: number) => (
    <View style={{ flex: 1, gap: 2 }}>
      <Txt color="#D4EDE4" variant="small">
        {label}
      </Txt>
      <Figure value={value} ink="#fff" />
    </View>
  );
  return (
    <View
      style={{
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderRadius: 22,
        overflow: 'hidden',
        backgroundColor: dark ? '#13493F' : '#0C5346',
      }}
    >
      <Waves />
      <View style={[styles.between, { flexWrap: 'wrap', gap: 4 }]}>
        <Txt color="#C7ECDF" variant="label">
          {all ? 'TOTAL INCOME' : 'PROFIT'}
        </Txt>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose month"
          hitSlop={10}
          onPress={choose}
          style={[styles.between, { gap: 5, minHeight: 24 }]}
        >
          <Txt variant="small" color="#fff" style={{ fontFamily: fonts.bold }}>
            {monthText(month)}
          </Txt>
          <Icon color="#fff" name="chevron-down" size={15} />
        </Pressable>
      </View>
      <Figure large ink="#fff" value={all ? v.income : v.profit} />
      <View
        style={{ flexDirection: 'row', borderTopColor: '#ffffff40', borderTopWidth: 1, marginTop: 10, paddingTop: 11 }}
      >
        {all ? metric('Expenses', v.expenses) : metric('Income', v.income)}
        <View style={{ borderLeftWidth: 1, borderColor: '#ffffff40', width: 22 }} />
        {all ? metric('Profit', v.profit) : metric('Expenses', v.expenses)}
      </View>
    </View>
  );
}
export function Chart({
  months,
  values,
  expand,
  select,
}: {
  months: string[];
  values: number[];
  expand?: () => void;
  select: (m: string) => void;
}) {
  const { c } = useTheme();
  const money = useMoney();
  const max = Math.max(1, ...values);
  const [previous, current] = values.slice(-2);
  const delta = current - previous;
  const percent = previous ? Math.round((100 * delta) / previous) : null;
  const change = percent === null ? (current ? 'New' : '—') : (percent > 0 ? '+' : '') + percent + '%';
  const caption = 'vs ' + labelDate(months[4] + '-01', { month: 'short' });
  const bars = (
    <View
      style={{ flexDirection: 'row', alignItems: 'flex-end', flex: expand ? 1 : undefined, marginTop: expand ? 0 : 12 }}
    >
      {values.map((v, i) => {
        const text = labelDate(months[i] + '-01', { month: 'short' });
        const active = i === 5;
        const contents = (
          <>
            {!expand && (
              <Txt
                variant="small"
                style={{ textAlign: 'center', fontSize: money(v).length > 7 ? 10 : 12, fontFamily: fonts.bold }}
                color={active ? c.gold : c.sub}
              >
                {money(v)}
              </Txt>
            )}
            <View
              style={{
                height: v ? Math.max(2, ((expand ? 46 : 152) * v) / max) : 1,
                borderRadius: 5,
                width: '68%',
                backgroundColor: active ? c.gold : c.gold + '60',
              }}
            />
            <Txt
              variant="small"
              color={active ? c.gold : c.sub}
              style={{ fontFamily: fonts.bold, fontSize: expand ? 11 : 12 }}
            >
              {text}
            </Txt>
          </>
        );
        const style = {
          flex: 1,
          alignItems: 'center' as const,
          gap: expand ? 3 : 8,
          minHeight: 44,
          justifyContent: 'flex-end' as const,
        };
        return expand ? (
          <View key={i} style={style}>
            {contents}
          </View>
        ) : (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={monthText(months[i]) + ' · ' + money(v)}
            style={style}
            onPress={() => select(months[i])}
          >
            {contents}
          </Pressable>
        );
      })}
    </View>
  );
  if (expand)
    return (
      <Card onPress={expand} label="Monthly income" style={{ paddingVertical: 12, gap: 6 }}>
        <View style={styles.between}>
          <Txt style={{ fontFamily: fonts.heavy }}>Monthly income</Txt>
          <View style={[styles.between, { gap: 5 }]}>
            <Txt variant="small" color={c.gold} style={{ fontFamily: fonts.heavy }}>
              Expand
            </Txt>
            <Icon name="expand-outline" size={14} color={c.gold} />
          </View>
        </View>
        <View style={styles.between}>
          <View style={{ width: 76 }}>
            <Txt variant="heading" color={c.gold}>
              {change}
            </Txt>
            <Txt variant="small" color={c.sub}>
              {caption}
            </Txt>
          </View>
          {bars}
        </View>
      </Card>
    );
  return (
    <Card style={{ paddingHorizontal: 10 }}>
      <View style={{ paddingHorizontal: 5 }}>
        <Txt variant="label" color={c.sub}>
          {monthText(months[5]).toUpperCase()}
        </Txt>
        <View style={[styles.between, { flexWrap: 'wrap' }]}>
          <Figure large value={current} />
          <Txt
            variant="small"
            color={c.gold}
            style={{ fontFamily: fonts.heavy, backgroundColor: c.tint, padding: 7, borderRadius: 10 }}
          >
            {percent ? <Icon name={percent > 0 ? 'trending-up' : 'trending-down'} size={15} color={c.gold} /> : null}{' '}
            {percent
              ? Math.abs(percent) + '% ' + (percent > 0 ? 'above' : 'below') + ' ' + caption.slice(3)
              : change + ' ' + caption}
          </Txt>
        </View>
      </View>
      {bars}
    </Card>
  );
}
export function MonthNav({ month, choose, set }: { month: string; choose: () => void; set: (month: string) => void }) {
  const { c } = useTheme();
  const move = (i: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={i < 0 ? 'Previous month' : 'Next month'}
      onPress={() => set(shift(month, i))}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={i < 0 ? 'chevron-back' : 'chevron-forward'} size={18} />
    </Pressable>
  );
  return (
    <View style={[styles.between, { borderRadius: 15, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel }]}>
      {move(-1)}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose month"
        onPress={choose}
        hitSlop={7}
        style={[styles.between, { gap: 6, flexShrink: 1 }]}
      >
        <Icon name="calendar-outline" size={17} />
        <Txt style={{ fontFamily: fonts.heavy, flexShrink: 1 }}>{monthText(month)}</Txt>
        <Icon name="chevron-down" size={16} />
      </Pressable>
      {move(1)}
    </View>
  );
}

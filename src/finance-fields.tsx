import { useState } from 'react';
import { Keyboard, Pressable, TextInput, View } from 'react-native';
import { amountMinor, currencies, expenseCategories, type Currency } from './domain';
import { useStore } from './store';
import { Button, Field, Icon, Row, Sheet, Txt, fonts, styles, useTheme, type IconName } from './ui';

export function AmountField({
  label,
  value,
  onChangeText,
  currency,
  large,
  signed,
  autoFocus,
  changeCurrency,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  currency?: Currency;
  large?: boolean;
  signed?: boolean;
  autoFocus?: boolean;
  changeCurrency?: (currency: Currency) => void;
}) {
  const { c } = useTheme();
  const code = useStore((s) => currency ?? s.data.currency);
  const [focus, set] = useState(false);
  let error = '';
  if (value.trim() && !(focus && (value === '-' || /^-?\d+\.$/.test(value)))) {
    try {
      if (amountMinor(value, code) < 0 && !signed) error = 'Enter a positive amount.';
    } catch (e) {
      error =
        e instanceof Error && e.message === 'Enter a smaller amount.'
          ? e.message
          : code === 'JPY'
            ? 'Enter whole yen, for example 1200.'
            : 'Use up to two decimal places, for example 1250.50.';
    }
  }
  return (
    <View style={{ gap: 5 }}>
      <Txt variant="small" color={c.sub}>
        {label}
      </Txt>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          borderRadius: large ? 16 : 11,
          paddingHorizontal: 12,
          backgroundColor: large ? c.tint : c.bg,
          borderWidth: 1,
          borderColor: error ? c.bad : focus ? c.gold : c.line,
        }}
      >
        {changeCurrency ? (
          <Selection label="Currency" inline options={currencies} value={code} select={(v) => changeCurrency(v as Currency)} />
        ) : (
          <Txt variant={large ? 'body' : 'small'} color={c.gold} style={{ fontFamily: fonts.heavy }}>
            {code}
          </Txt>
        )}
        <TextInput
          accessibilityLabel={label}
          value={value}
          selectTextOnFocus={value === '0'}
          autoFocus={autoFocus}
          onFocus={() => set(true)}
          onBlur={() => set(false)}
          keyboardType={code === 'JPY' ? 'number-pad' : 'decimal-pad'}
          placeholder={code === 'JPY' ? '0' : '0.00'}
          placeholderTextColor={c.sub}
          maxLength={25}
          onChangeText={(v) => onChangeText(v.trim().replace(/^(-?)\./, '$10.'))}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: large ? 64 : 48,
            padding: 0,
            color: c.text,
            fontFamily: large ? fonts.heavy : fonts.bold,
            fontSize: large ? 30 : 17,
            fontVariant: ['tabular-nums'],
          }}
        />
        {signed && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change sign"
            onPress={() => onChangeText(value.startsWith('-') ? value.slice(1) : '-' + value)}
            style={{ padding: 10 }}
          >
            <Txt color={c.gold}>+/−</Txt>
          </Pressable>
        )}
      </View>
      {!!error && (
        <Txt variant="small" color={c.bad}>
          {error}
        </Txt>
      )}
    </View>
  );
}

function SelectLine({ label, value, icon, open }: { label: string; value: string; icon?: IconName; open: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      onPress={open}
      style={({ pressed }) => [styles.between, { minHeight: 49, opacity: pressed ? 0.6 : 1 }]}
    >
      {icon && <Icon name={icon} size={19} color={c.gold} />}
      <Txt variant="small" color={c.sub} style={{ flexShrink: 1 }}>
        {label}
      </Txt>
      <Txt variant="small" style={{ flex: 1, textAlign: 'right', fontFamily: fonts.heavy }}>
        {value}
      </Txt>
      <Icon name="chevron-forward" size={15} color={c.sub} />
    </Pressable>
  );
}

export function Selection({
  label,
  value,
  options,
  select,
  icon,
  custom,
  inline,
  add,
}: {
  label: string;
  value: string;
  options: readonly string[];
  select: (v: string) => void;
  icon?: IconName;
  custom?: boolean;
  inline?: boolean;
  add?: () => void;
}) {
  const [open, show] = useState(false);
  const [q, search] = useState('');
  const term = q.trim();
  const filtered = options.filter((o) => o.toLowerCase().includes(term.toLowerCase()));
  function showOptions() {
    Keyboard.dismiss();
    search('');
    show(true);
  }
  function pick(v: string) {
    select(v);
    show(false);
  }
  return (
    <>
      {inline ? (
        <Button label={value} mode="text" icon="chevron-down" onPress={showOptions} />
      ) : (
        <SelectLine label={label} icon={icon} value={value || 'Choose'} open={showOptions} />
      )}
      {open && (
        <Sheet title={label} close={() => show(false)}>
          {(custom || options.length > 6) && (
            <Field label={custom ? 'Search or type your own' : 'Search'} value={q} maxLength={120} onChangeText={search} />
          )}
          {custom && !!term && !filtered.some((o) => o.toLowerCase() === term.toLowerCase()) && (
            <Button label={'Use “' + term + '”'} onPress={() => pick(term)} />
          )}
          {add && (
            <Button
              icon="add"
              label="Add account"
              mode="secondary"
              onPress={() => {
                show(false);
                add();
              }}
            />
          )}
          {custom && !!value && !term && <Button mode="text" label="Clear selection" onPress={() => pick('')} />}
          {filtered.map((o) => (
            <Row key={o} title={o} icon={o === value ? 'checkmark-circle' : 'ellipse-outline'} onPress={() => pick(o)} />
          ))}
          {!custom && !filtered.length && <Txt variant="small">No matching options.</Txt>}
        </Sheet>
      )}
    </>
  );
}
export function CategoryField({
  value,
  select,
  options = expenseCategories,
}: {
  value: string;
  select: (v: string) => void;
  options?: readonly string[];
}) {
  const { c } = useTheme();
  const items = [...new Set([...options, ...(value ? [value] : [])])];
  return (
    <View>
      <Selection label="Category" icon="pricetags-outline" value={value} options={items} select={select} custom />
      <View style={{ flexDirection: 'row', gap: 7, flexWrap: 'wrap' }}>
        {items.slice(0, 3).map((o) => (
          <Pressable
            key={o}
            accessibilityRole="button"
            accessibilityLabel={o}
            accessibilityState={{ selected: o === value }}
            onPress={() => select(o)}
            style={{
              paddingHorizontal: 12,
              minHeight: 42,
              justifyContent: 'center',
              borderRadius: 21,
              maxWidth: '100%',
              backgroundColor: o === value ? c.gold : c.muted,
            }}
          >
            <Txt variant="small" color={o === value ? c.ink : c.text} lines={1}>
              {o}
            </Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

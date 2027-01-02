import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ComponentProps } from 'react';
import { Keyboard, Pressable, TextInput, View } from 'react-native';
import { addDays, amountMinor, formatMoney, validDay, type BusinessProfile, type RecordItem } from '../domain';
import { useData, useStore } from '../store';
import { usePlannerFeedback } from '../planner';
import { Hint, useSubmit, useToday } from '../daily/shared';
import { DateButton, Group } from '../fitness/controls';
import { Dates } from '../pickers';
import { Button, Field, Icon, Sheet, Txt, fonts, styles, useTheme } from '../ui';
import { identity, changeEntry, makeEntry, profileFor, saveProfile, type Kind } from './model';
import { Badge, symbols } from './visuals';

export function MonthPicker({
  month,
  select,
  close,
}: {
  month: string;
  select: (m: string) => void;
  close: () => void;
}) {
  const [text, type] = useState(month);
  return (
    <Sheet title="Choose month" close={close}>
      <Dates value={month} monthOnly pick={select} />
      <Field label="Month (YYYY-MM)" value={text} maxLength={7} onChangeText={type} />
      <Button label="Apply month" disabled={!validDay(text + '-01')} onPress={() => select(text)} />
    </Sheet>
  );
}
function IconField({
  icon,
  ...props
}: ComponentProps<typeof Field> & { icon: ComponentProps<typeof MaterialCommunityIcons>['name'] }) {
  const { c } = useTheme();
  return (
    <View>
      <Field {...props} style={{ paddingLeft: 43 }} />
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 14, bottom: 0, top: 9, justifyContent: 'center' }}
      >
        <MaterialCommunityIcons name={icon} size={19} color={c.text} />
      </View>
    </View>
  );
}
function Context({ profile, editing }: { profile: BusinessProfile; editing?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.between, { backgroundColor: c.bg, padding: 11, borderRadius: 15 }]}>
      <Badge profile={profile} size={41} />
      <View style={{ flex: 1 }}>
        <Txt variant="label" color={c.sub}>
          {editing ? 'EDITING' : 'BUSINESS'}
        </Txt>
        <Txt variant="heading">{profile.title}</Txt>
      </View>
    </View>
  );
}
export function ProfileForm({
  old,
  first,
  close,
  done,
}: {
  old?: BusinessProfile;
  first: boolean;
  close: () => void;
  done: (id: string, income: boolean) => void;
}) {
  const { active, businesses } = useData('active', 'businesses');
  const save = useStore((s) => s.save);
  const { c } = useTheme();
  const { error, submit } = useSubmit();
  const [name, rename] = useState(old?.id ? old.title : '');
  const [about, describe] = useState(old?.id ? old.about : '');
  const [earning, pick] = useState(old?.earning ?? false);
  const offer = !old && earning;
  function commit(income = false) {
    let id = '';
    void submit(
      async () => {
        const profile = profileFor(businesses ?? [], active, name, about, earning, old);
        id = profile.id;
        await save((s) => saveProfile(s, profile, old));
      },
      () => done(id, income)
    );
  }
  const option = (value: boolean, title: string, body: string) => {
    const on = value === earning;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={title}
        accessibilityState={{ checked: on }}
        onPress={() => {
          Keyboard.dismiss();
          pick(value);
        }}
        style={[
          styles.between,
          {
            borderRadius: 16,
            padding: 13,
            backgroundColor: on ? c.tint : c.panel,
            borderWidth: on ? 1.5 : 1,
            borderColor: on ? c.gold : c.line,
          },
        ]}
      >
        <View style={[styles.tileIcon, { backgroundColor: on ? c.gold + '18' : c.bg }]}>
          <Icon name={value ? 'cash-outline' : 'leaf-outline'} color={on ? c.gold : c.sub} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.heavy }}>{title}</Txt>
          <Txt variant="small" color={c.sub}>
            {body}
          </Txt>
        </View>
        <View
          style={{
            borderRadius: 12,
            borderColor: on ? c.gold : c.sub,
            width: 21,
            height: 21,
            borderWidth: on ? 6 : 1.5,
          }}
        />
      </Pressable>
    );
  };
  return (
    <Sheet
      title={old ? 'Edit business' : first ? 'New business' : 'Add business'}
      close={close}
      footer={
        <>
          {error}
          <Button
            label={old ? 'Save changes' : offer ? 'Save and add income' : 'Save business'}
            icon={offer ? 'arrow-forward' : 'checkmark'}
            onPress={() => commit(offer)}
          />
          {offer && <Button label="Save business only" mode="text" onPress={() => commit()} />}
        </>
      }
    >
      {old && <Context profile={old} editing />}
      <IconField
        icon={symbols[old?.id ? old.icon : identity(name, about).icon]}
        label="Business name"
        value={name}
        onChangeText={rename}
        maxLength={120}
      />
      <Field
        label="What do you do? · Optional"
        value={about}
        onChangeText={describe}
        maxLength={240}
        multiline
        style={{ minHeight: 62 }}
      />
      {old ? (
        <Hint>
          {old.id
            ? 'Only the name and description change. All your income and expenses stay with ' + old.title + '.'
            : 'This name will apply to all earlier ledger records without a business, including invoices and payments.'}
        </Hint>
      ) : (
        <>
          <Group title="Have you earned money yet?">
            {option(false, 'Just starting', 'I haven’t been paid yet.')}
            {option(true, 'Already earning', 'I’ve received at least one payment.')}
          </Group>
          <Txt variant="small" color={c.sub}>
            {earning
              ? 'You can add earlier payments now or later.'
              : 'Record your first sale or cost whenever you’re ready.'}
          </Txt>
        </>
      )}
    </Sheet>
  );
}

export type Entry = { kind: Kind; existing?: RecordItem };
export function EntryForm({
  profile,
  kind,
  existing,
  close,
  done,
}: Entry & { profile: BusinessProfile; close: () => void; done: (month: string) => void }) {
  const { currency } = useData('currency');
  const { c } = useTheme();
  const save = useStore((s) => s.save);
  const { announce } = usePlannerFeedback();
  const { submit, error } = useSubmit();
  const today = useToday();
  const [day, setDay] = useState(existing?.day ?? today);
  const [raw, set] = useState(existing?.fields.Amount ?? '');
  const [note, type] = useState(existing?.fields.Notes ?? '');
  const [focus, focusOn] = useState(false);
  const [confirm, ask] = useState(false);
  const income = kind === 'Revenue';
  const name = income ? 'income' : 'expense';
  const color = income ? c.gold : c.amber;
  const label = income ? 'Amount received' : 'Amount spent';
  const valid = currency === 'JPY' ? /^\d{0,13}$/ : /^\d{0,11}(\.\d{0,2})?$/;
  function change(next: string) {
    const value = next
      .replace(/,/g, '')
      .replace(/^\./, '0.')
      .replace(/^0+(?=\d)/, '');
    if (valid.test(value)) set(value);
  }
  let amount = '';
  try {
    if (raw) amount = formatMoney(amountMinor(raw, currency), currency);
  } catch {}
  const formatted = (income ? '+' : '−') + (amount || formatMoney(0, currency).replace('0', raw || '0'));
  const saveLabel = existing ? 'Save changes' : 'Save ' + (amount ? amount + ' ' : '') + name;
  function commit(remove = false) {
    void submit(
      async () => {
        const next = remove ? undefined : makeEntry(profile, kind, raw, day, note, currency, existing);
        await save((s) => changeEntry(s, existing, next));
        announce({
          title: remove
            ? 'Transaction deleted'
            : existing
              ? 'Transaction updated'
              : amount + ' ' + name + ' saved to ' + profile.title,
          undo: () => save((s) => changeEntry(s, next, existing)),
        });
      },
      () => (remove ? close() : done(day.slice(0, 7)))
    );
  }
  return (
    <Sheet
      title={(existing ? 'Edit ' : 'Add ') + name}
      close={close}
      footer={
        <>
          {error}
          <Button label={saveLabel} icon="checkmark" onPress={() => commit()} />
        </>
      }
    >
      <Context profile={profile} />
      {existing?.parent && <Hint>This payment is linked to an invoice. Changes also update the amount owed.</Hint>}
      <View>
        <Txt variant="small" color={c.sub} style={{ textAlign: 'center' }}>
          {label}
        </Txt>
        <TextInput
          accessibilityLabel={label}
          onFocus={() => focusOn(true)}
          onBlur={() => focusOn(false)}
          onChangeText={change}
          value={focus ? raw : formatted}
          showSoftInputOnFocus={false}
          keyboardType={currency === 'JPY' ? 'number-pad' : 'decimal-pad'}
          selectTextOnFocus
          style={{
            fontFamily: fonts.heavy,
            color,
            fontSize: formatted.length > 11 ? 26 : 42,
            textAlign: 'center',
            padding: 0,
            minHeight: 54,
            letterSpacing: -1,
          }}
        />
      </View>
      <DateButton label={day === addDays(today, -1) ? 'Yesterday' : 'Date'} value={day} set={setDay} />
      <IconField
        icon="notebook-edit-outline"
        label="Note · Optional"
        value={note}
        onChangeText={type}
        maxLength={10000}
      />
      <View style={styles.wrap}>
        {[...'123456789.0', 'Backspace'].map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={k}
            disabled={k === '.' && currency === 'JPY'}
            onPress={() => {
              Keyboard.dismiss();
              change(k === 'Backspace' ? raw.slice(0, -1) : raw + k);
            }}
            style={({ pressed }) => ({
              flexBasis: '30%',
              flexGrow: 1,
              minHeight: 49,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? c.tint : c.bg,
              borderRadius: 14,
              opacity: k === '.' && currency === 'JPY' ? 0.35 : 1,
            })}
          >
            {k === 'Backspace' ? (
              <Icon name="backspace-outline" />
            ) : (
              <Txt variant="heading" style={{ fontSize: 21 }}>
                {k}
              </Txt>
            )}
          </Pressable>
        ))}
      </View>
      {existing && (
        <Button
          mode={confirm ? 'danger' : 'text'}
          label={confirm ? 'Confirm delete' : 'Delete transaction'}
          onPress={() => (confirm ? commit(true) : ask(true))}
        />
      )}
    </Sheet>
  );
}

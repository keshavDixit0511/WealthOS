import { AmountField, CategoryField, Selection } from './finance-fields';
import { PickerField, type PickerKind } from './pickers';
import { Suspense, createContext, useContext, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';
import { z } from 'zod';
import { Button, Segments, Sheet, Txt, styles, useTheme } from './ui';

type Dialog = { title: string; content: ReactNode };
const DialogContext = createContext<{ show: (title: string, content: ReactNode) => void; close: () => void } | null>(null);

export function DialogProvider({ children, locked }: { children: ReactNode; locked: boolean }) {
  const [dialog, set] = useState<Dialog | null>(null);
  const close = () => set(null);
  return (
    <DialogContext.Provider value={{ show: (title, content) => set({ title, content }), close }}>
      {children}
      {!locked && dialog && (
        <Sheet key={dialog.title} title={dialog.title} close={close}>
          <Suspense fallback={<Txt>Loading…</Txt>}>{dialog.content}</Suspense>
        </Sheet>
      )}
    </DialogContext.Provider>
  );
}
export function useDialog() {
  const value = useContext(DialogContext);
  if (!value) throw new Error('Dialog provider is missing.');
  return value;
}

export type FormField = {
  key: string;
  label?: string;
  options?: readonly string[];
  numeric?: boolean;
  money?: boolean;
  signed?: boolean;
  categories?: string[];
  compact?: boolean;
  extra?: boolean;
  multiline?: boolean;
  placeholder?: string;
  picker?: PickerKind;
  secret?: boolean;
};
export const input = (key: string, label?: string, extra?: Partial<FormField>): FormField => ({ key, label, ...extra });
export const moneyInput = (key: string, label: string, signed = false) => input(key, label, { money: true, signed });
export const dateInput = (key = 'day', label = 'Date (YYYY-MM-DD)') => input(key, label, { picker: 'date' });
export const timeInput = (key: string, label: string) => input(key, label, { picker: 'time' });
export function recordInput(key: string, label: string, multiline: boolean) {
  if (['Bedtime', 'Wake time', 'Time'].includes(label)) return timeInput(key, label);
  if (
    [
      'Deadline',
      'Revision date',
      'Next date',
      'Follow-up date',
      'Expiry',
      'Replacement date',
      'Last contact',
      'Next follow-up',
      'Invoice due',
      'Planned window',
    ].includes(label)
  )
    return dateInput(key, label);
  return input(key, label, { multiline });
}
export const choose = (key: string, options: readonly string[], label?: string): FormField => ({ key, options, label });

export function readable(error: unknown) {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    return issue ? (issue.path.length ? String(issue.path[issue.path.length - 1]) + ' · ' : '') + issue.message : error.message;
  }
  return error instanceof Error ? error.message : 'Something went wrong.';
}
export function Form({
  stay,
  fields,
  values = {},
  done,
  remove,
  footer = 'Save',
  children,
  visible,
  summary,
}: {
  stay?: boolean;
  fields: FormField[];
  values?: Record<string, string>;
  done: (values: Record<string, string>) => Promise<void>;
  remove?: () => Promise<void>;
  footer?: string;
  children?: ReactNode;
  summary?: (values: Partial<Record<string, string>>) => ReactNode;
  visible?: (field: FormField, values: Partial<Record<string, string>>) => boolean;
}) {
  const { c } = useTheme();
  const { close } = useDialog();
  const { control, handleSubmit, formState } = useForm<Record<string, string>>({
    defaultValues: Object.fromEntries(fields.map((field) => [field.key, values[field.key] ?? field.options?.[0] ?? ''])),
  });
  const watched = useWatch({ control, disabled: !visible && !summary });
  const [error, setError] = useState('');
  const [expanded, expand] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [removing, setRemoving] = useState(false);
  return (
    <>
      {children}
      {fields
        .filter((field) => (!field.extra || expanded) && (!visible || visible(field, watched)))
        .map((field) => {
          return (
            <Controller
              key={field.key}
              control={control}
              name={field.key}
              defaultValue={values[field.key] ?? field.options?.[0] ?? ''}
              render={({ field: item }) =>
                field.money ? (
                  <AmountField
                    label={field.label ?? field.key}
                    value={item.value ?? ''}
                    signed={field.signed}
                    onChangeText={item.onChange}
                  />
                ) : field.categories ? (
                  <CategoryField value={item.value ?? ''} select={item.onChange} options={field.categories} />
                ) : field.options && field.compact ? (
                  <Selection
                    label={field.label ?? field.key}
                    value={item.value ?? ''}
                    options={field.options}
                    select={item.onChange}
                  />
                ) : field.options ? (
                  <View style={{ gap: 6 }}>
                    <Txt variant="small" color={c.sub}>
                      {field.label ?? field.key}
                    </Txt>
                    <Segments options={field.options} value={item.value ?? ''} select={item.onChange} />
                  </View>
                ) : (
                  <PickerField
                    kind={field.picker}
                    label={field.label ?? field.key}
                    placeholder={field.placeholder}
                    multiline={field.multiline}
                    selectTextOnFocus={field.numeric && item.value === '0'}
                    keyboardType={field.numeric ? 'decimal-pad' : 'default'}
                    secureTextEntry={field.secret}
                    value={item.value ?? ''}
                    onBlur={item.onBlur}
                    onChangeText={item.onChange}
                  />
                )
              }
            />
          );
        })}
      {summary?.(watched)}
      {fields.some((f) => f.extra) && (
        <Button
          label={expanded ? 'Fewer details' : 'More details'}
          mode="text"
          icon={expanded ? 'chevron-up' : 'chevron-down'}
          onPress={() => expand(!expanded)}
        />
      )}
      {!!error && (
        <Txt variant="small" color={c.bad} style={{ paddingVertical: 4 }}>
          {error}
        </Txt>
      )}
      <Button
        label={formState.isSubmitting ? 'Saving…' : footer}
        icon="checkmark"
        disabled={formState.isSubmitting || removing}
        onPress={() =>
          void handleSubmit(async (fields) => {
            try {
              setError('');
              await done(fields);
              if (!stay) close();
            } catch (error) {
              setError(readable(error));
            }
          })()
        }
      />
      {remove && (
        <Button
          disabled={removing || formState.isSubmitting}
          label={confirm ? 'Confirm deletion' : 'Delete record'}
          mode="danger"
          icon="trash-outline"
          onPress={() => {
            if (!confirm) {
              setConfirm(true);
              return;
            }
            setRemoving(true);
            void remove()
              .then(close)
              .catch((error) => setError(readable(error)))
              .finally(() => setRemoving(false));
          }}
        />
      )}
    </>
  );
}
export function Run({
  label,
  run,
  danger = false,
  success = 'Done.',
}: {
  success?: string;
  label: string;
  run: () => Promise<void>;
  danger?: boolean;
}) {
  const { c } = useTheme();
  const [status, set] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <View style={styles.stack}>
      <Button
        mode={danger ? 'danger' : 'secondary'}
        label={busy ? 'Working…' : label}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          set('');
          void run()
            .then(() => set(success))
            .catch((error) => set(readable(error)))
            .finally(() => setBusy(false));
        }}
      />
      {!!status && (
        <Txt color={c.sub} variant="small">
          {status}
        </Txt>
      )}
    </View>
  );
}

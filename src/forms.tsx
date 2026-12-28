import { Calendar } from './dashboard';
import { addDays, clockTime, labelDate, minuteIndex, todayKey, validDay } from './domain';
import { useStore } from './store';
import { Suspense, createContext, useContext, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';
import { z } from 'zod';
import { Button, Field, Segments, Sheet, Txt, styles, useTheme } from './ui';

type Dialog = { title: string; content: ReactNode };
const DialogContext = createContext<{ show: (title: string, content: ReactNode) => void; close: () => void } | null>(
  null,
);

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
  multiline?: boolean;
  placeholder?: string;
  secret?: boolean;
  suggest?: (values: Partial<Record<string, string>>) => string | undefined;
};
export const input = (key: string, label?: string, extra?: Partial<FormField>): FormField => ({ key, label, ...extra });
export const choose = (key: string, options: readonly string[], label?: string): FormField => ({ key, options, label });

export function readable(error: unknown) {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    return issue
      ? (issue.path.length ? String(issue.path[issue.path.length - 1]) + ' · ' : '') + issue.message
      : error.message;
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
}: {
  stay?: boolean;
  fields: FormField[];
  values?: Record<string, string>;
  done: (values: Record<string, string>) => Promise<void>;
  remove?: () => Promise<void>;
  footer?: string;
  children?: ReactNode;
  visible?: (field: FormField, values: Partial<Record<string, string>>) => boolean;
}) {
  const { c } = useTheme();
  const { close } = useDialog();
  const { control, handleSubmit, formState } = useForm<Record<string, string>>({
    defaultValues: Object.fromEntries(
      fields.map((field) => [field.key, values[field.key] ?? field.options?.[0] ?? '']),
    ),
  });
  const watched = useWatch({ control, disabled: !visible });
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [removing, setRemoving] = useState(false);
  return (
    <>
      {children}
      {fields
        .filter((field) => !visible || visible(field, watched))
        .map((field) => {
          const suggestion = field.suggest?.(watched);
          return (
            <Controller
              key={field.key}
              control={control}
              name={field.key}
              defaultValue={values[field.key] ?? field.options?.[0] ?? ''}
              render={({ field: item }) =>
                field.options ? (
                  <View style={{ gap: 6 }}>
                    <Txt variant="small" color={c.sub}>
                      {field.label ?? field.key}
                    </Txt>
                    <Segments options={field.options} value={item.value ?? ''} select={item.onChange} />
                  </View>
                ) : (
                  <>
                    <Field
                      label={field.label ?? field.key}
                      placeholder={field.placeholder}
                      multiline={field.multiline}
                      keyboardType={field.numeric ? 'decimal-pad' : 'default'}
                      secureTextEntry={field.secret}
                      value={item.value ?? ''}
                      onBlur={item.onBlur}
                      onChangeText={item.onChange}
                    />
                    {!field.secret && !field.multiline && !field.numeric && (
                      <Picker field={field} value={item.value ?? ''} update={item.onChange} />
                    )}
                    {!!suggestion && suggestion !== item.value && (
                      <Button
                        label={'Use previous category · ' + suggestion}
                        mode="text"
                        onPress={() => item.onChange(suggestion)}
                      />
                    )}
                  </>
                )
              }
            />
          );
        })}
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
function Picker({ field, value, update }: { field: FormField; value: string; update: (v: string) => void }) {
  const [show, set] = useState(false);
  const [cursor, move] = useState('');
  const label = [field.key, field.placeholder, field.label].join(' ');
  const time = /HH:mm/i.test(label);
  const date = /YYYY-MM-DD|\b(date|deadline|day)\b/i.test(label);
  if (!date && !time) return null;
  const today = todayKey(useStore.getState().data.profile.zone);
  const day = cursor || (validDay(value) ? value : today);
  const pick = (x: string) => {
    set(false);
    move('');
    update(x);
  };
  const first = day.slice(0, 7) + '-01';
  const n = /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? minuteIndex(value) : 540;
  return (
    <>
      <Button
        label={show ? 'Hide picker' : time ? 'Choose time' : 'Choose date'}
        mode="text"
        onPress={() => set(!show)}
      />
      {show &&
        (time ? (
          <View style={styles.wrap}>
            {[-60, -15, 15, 60].map((m) => (
              <Button
                mode="secondary"
                key={m}
                label={clockTime((n + m + 1440) % 1440)}
                onPress={() => update(clockTime((n + m + 1440) % 1440))}
              />
            ))}
          </View>
        ) : (
          <>
            <View style={styles.between}>
              <Button mode="text" label="Previous" onPress={() => move(addDays(first, -1))} />
              <Txt>{labelDate(day, { month: 'short', year: 'numeric' })}</Txt>
              <Button label="Next" mode="text" onPress={() => move(addDays(first, 32).slice(0, 7) + '-01')} />
            </View>
            <Calendar day={day} select={pick} month />
            <View style={styles.wrap}>
              <Button mode="secondary" label="Today" onPress={() => pick(today)} />
              <Button mode="secondary" label="Tomorrow" onPress={() => pick(addDays(today, 1))} />
            </View>
          </>
        ))}
    </>
  );
}

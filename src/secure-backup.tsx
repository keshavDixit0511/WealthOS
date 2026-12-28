import { getRandomBytesAsync } from 'expo-crypto';
import { useState } from 'react';
import { Platform } from 'react-native';
import { archiveLimit, payloadLimit, seal, unseal, unpack } from './vault';
import { readPrivate, writePrivate, deleteAttachment, attachmentUri } from './attachments';
import { verifiedBackup, names, backupSummary } from './safety';
import { todayKey, validateState } from './domain';
import { settings } from './productivity';
import { choose, input, Form, Run, useDialog } from './forms';
import { useStore } from './store';
import { Button, Card, Txt } from './ui';
import { exportFile, importFile } from './files';
const password = input('pass', 'Passphrase · 12 or more characters', { secret: true });
export async function backupDay() {
  await useStore.getState().save((s) => ({ ...s, prefs: { ...settings(s), backupDay: todayKey(s.profile.zone) } }));
}
function Create() {
  return (
    <Form
      fields={[
        password,
        input('repeat', 'Repeat passphrase', { secret: true }),
        ...(Platform.OS === 'web' ? [] : [choose('include', ['Yes', 'No'], 'Include private attachments')]),
      ]}
      footer="Encrypt and export"
      done={async (v) => {
        if (v.pass !== v.repeat) throw Error('Passphrases differ.');
        const s = useStore.getState().data;
        const include = v.include === 'Yes';
        const data = verifiedBackup(s, payloadLimit, include);
        const files: Record<string, string> = {};
        let bytes = include ? payloadLimit - new TextEncoder().encode(data).length - 21 : 0;
        for (const name of include ? names(s) : []) {
          bytes -= name.length + 6;
          files[name] = await readPrivate(name, Math.floor(bytes / 4) * 3);
          bytes -= files[name].length;
        }
        const raw = await seal('{"data":' + data + ',"files":' + JSON.stringify(files) + '}', v.pass, await getRandomBytesAsync(28));
        await exportFile('wealth-os.encrypted', raw, 'application/octet-stream');
        await backupDay();
      }}
    >
      <Txt>
        Save your passphrase separately. We cannot recover it. The entire archive must fit within 64 MB. Encryption can
        take a moment.
      </Txt>
    </Form>
  );
}
function Unlock({ raw }: { raw: string }) {
  const [result, set] = useState<ReturnType<typeof unpack>>();
  const [current] = useState(useStore.getState().data);
  if (result) {
    const { incoming, writes } = result;
    const a = backupSummary(current),
      b = backupSummary(incoming);
    return (
      <Form
        key="confirm"
        fields={[input('confirm', 'Type RESTORE to replace local data')]}
        footer="Restore encrypted backup"
        done={async (v) => {
          if (v.confirm !== 'RESTORE') throw Error('Type RESTORE to continue.');
          const created: string[] = [];
          try {
            for (const [name, base64] of writes) {
              writePrivate(name, base64);
              created.push(name);
            }
            await useStore.getState().save((x) => {
              if (x !== current) throw Error('Workspace changed. Reopen the backup.');
              return incoming;
            }, 'restore');
          } catch (e) {
            created.forEach(deleteAttachment);
            throw e;
          }
        }}
      >
        <Txt>
          Validated · {a.programme} → {b.programme}
        </Txt>
        <Txt>
          Transactions {a.transactions} → {b.transactions} · tasks {a.tasks} → {b.tasks} · records {a.records} →{' '}
          {b.records} · {writes.size} files
        </Txt>
        <Txt>
          Replaces the workspace, clears deleted items and saves a local recovery copy. Device lock stays unchanged. Alerts and widget
          turn off.
        </Txt>
      </Form>
    );
  }
  return (
    <Form
      key="unlock"
      stay
      fields={[password]}
      footer="Unlock and preview"
      done={async (v) => set(unpack(await unseal(raw, v.pass), current))}
    />
  );
}
export default function SecureBackup() {
  const { show } = useDialog(),
    s = useStore((x) => x.data);
  const [report, set] = useState('');
  return (
    <Card>
      <Button label="Create encrypted backup" onPress={() => show('Encrypted backup', <Create />)} />
      <Run
        label="Choose encrypted backup"
        run={async () => {
          const raw = await importFile(archiveLimit);
          if (raw) show('Unlock backup', <Unlock raw={raw} />);
        }}
      />
      <Txt>
        Last export request · {s.prefs?.backupDay ?? 'None'}. Check the file was saved. Weekly nudges use task alerts.
      </Txt>
      <Run
        label="Check workspace health"
        run={async () => {
          const start = Date.now();
          validateState(s);
          const missing = [...names(s)].filter((x) => !attachmentUri(x)).length;
          set(
            s.tasks.length +
              ' tasks · ' +
              s.records.length +
              ' records · ' +
              s.transactions.length +
              ' transactions · ' +
              missing +
              ' missing files · validated in ' +
              (Date.now() - start) +
              ' ms',
          );
        }}
      />
      {!!report && <Txt>{report}</Txt>}
    </Card>
  );
}

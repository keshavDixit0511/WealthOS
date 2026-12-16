import { Image, Platform } from 'react-native';
import { attachmentUri, chooseAttachment, deleteAttachment } from './attachments';
import { Run } from './forms';
import { Txt, useTheme } from './ui';
import { shareAsync } from 'expo-sharing';

export function AttachmentEditor({ name, photoOnly, update }: { name: string; photoOnly: boolean; update: (name: string) => Promise<void> }) {
  const { c } = useTheme();
  const uri = name ? attachmentUri(name) : undefined;
  if (Platform.OS === 'web') return null;
  return <>
    <Txt variant="small" color={c.sub}>{photoOnly ? 'Add a private progress photo' : 'Add a private receipt'} only if you want a copy in this app. Attachments are kept on this device and excluded from JSON backups.</Txt>
    {uri && !name.endsWith('.pdf') && <Image accessibilityLabel={photoOnly ? 'Private progress photo' : 'Receipt'} source={{ uri }} resizeMode="contain" style={{ height: 180, borderRadius: 10, backgroundColor: c.bg }} />}
    {uri && name.endsWith('.pdf') && <Run label="Open receipt PDF" run={() => shareAsync(uri, { mimeType: 'application/pdf' })} />}
    <Run label={name ? 'Replace attachment' : 'Choose and keep on device'} run={async () => {
      const next = await chooseAttachment(photoOnly);
      if (!next) return;
      try { await update(next); } catch (error) { deleteAttachment(next); throw error; }
      if (name) deleteAttachment(name);
    }} />
    {!!name && <Run label="Remove attachment" danger run={async () => { await update(''); deleteAttachment(name); }} />}
  </>;
}

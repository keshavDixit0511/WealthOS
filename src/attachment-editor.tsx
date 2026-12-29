import { Image, Platform } from 'react-native';
import { attachmentUri, chooseAttachment, deleteAttachment } from './attachments';
import { Run } from './forms';
import { Txt, useTheme } from './ui';
import { shareAsync } from 'expo-sharing';

export function AttachmentEditor({ name, photoOnly, update, study }: { study?: boolean; name: string; photoOnly: boolean; update: (name: string) => Promise<void> }) {
  const { c } = useTheme();
  const uri = name ? attachmentUri(name) : undefined;
  if (Platform.OS === 'web') return null;
  return <>
    <Txt variant="small" color={c.sub}>{photoOnly ? 'Add a private progress photo' : study ? 'Add a PDF or image' : 'Add a private receipt'} only if you want a copy in this app. Local snapshots may retain unlinked files. JSON exports exclude attachments.</Txt>
    {uri && !name.endsWith('.pdf') && <Image accessibilityLabel={photoOnly ? 'Private progress photo' : study ? 'Study image' : 'Receipt'} source={{ uri }} resizeMode="contain" style={{ height: 180, borderRadius: 10, backgroundColor: c.bg }} />}
    {uri && name.endsWith('.pdf') && <Run label={study ? "Open PDF" : "Open receipt PDF"} run={() => shareAsync(uri, { mimeType: 'application/pdf' })} />}
    <Run label={name ? 'Replace attachment' : 'Choose and keep on device'} run={async () => {
      const next = await chooseAttachment(photoOnly);
      if (!next) return;
      try { await update(next); } catch (error) { deleteAttachment(next); throw error; }
    }} />
    {!!name && <Run label="Unlink attachment" danger run={() => update('')} />}
  </>;
}

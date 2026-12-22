import { create } from 'zustand';
import { parseBackup, todayKey, validateState, type State } from './domain';
import { freshWorkspace, initialState } from './seed';
import { readData, writeData } from './persistence';

type Store = {
  data: State;
  ready: boolean;
  error: string;
  initialize: () => Promise<void>;
  save: (update: (data: State) => State) => Promise<void>;
};
let pending = Promise.resolve();
let loading: Promise<void> | undefined;
const initial = () => {
  if (process.env.EXPO_PUBLIC_WEALTH_STARTER_TEMPLATE !== '0') return initialState();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return freshWorkspace(todayKey(zone), zone);
};

export const useStore = create<Store>((set, get) => ({
  data: initial(), ready: false, error: '',
  initialize: async () => {
    if (get().ready) return;
    loading ??= (async () => {
      try {
        const raw = await readData();
        let data = raw ? parseBackup(raw) : initial();
        if (raw && !data.profile.design) {
          data = { ...data, profile: { ...data.profile, theme: data.profile.theme === 'Dark' ? 'Light' : data.profile.theme, design: 2 } };
          await writeData(JSON.stringify(data));
        }
        set({ data, ready: true, error: '' });
      } catch (error) {
        set({ error: error instanceof Error ? error.message : 'Unable to open storage.' });
      } finally {
        loading = undefined;
      }
    })();
    await loading;
  },
  save: update => {
    const operation = pending.then(async () => {
      if (!get().ready) throw new Error('Storage is unavailable.');
      const next = validateState(update(get().data));
      await writeData(JSON.stringify(next));
      set({ data: next });
    });
    pending = operation.catch(() => {});
    return operation;
  },
}));

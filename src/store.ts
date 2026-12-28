import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { immutable, validateUpdate, todayKey, validateState, type State } from './domain';
import { freshWorkspace, starterForYear } from './seed';
import { load, persist } from './persistence';
import type { WriteMode } from './rows';

type Store = {
  data: State;
  ready: boolean;
  error: string;
  initialize: () => Promise<void>;
  save: (update: (data: State) => State, mode?: WriteMode) => Promise<void>;
};
let pending = Promise.resolve();
let loading: Promise<void> | undefined;
const initial = () => {
  if (process.env.EXPO_PUBLIC_WEALTH_STARTER_TEMPLATE !== '0')
    return starterForYear(Math.max(2027, Number(todayKey('Asia/Kolkata').slice(0, 4))));
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return freshWorkspace(todayKey(zone), zone);
};

export const useStore = create<Store>((set, get) => ({
  data: initial(),
  ready: false,
  error: '',
  initialize: async () => {
    if (get().ready) return;
    loading ??= (async () => {
      try {
        const saved = await load();
        let data = saved ?? validateState(get().data);
        if (!saved) await persist(data);
        if (saved && !data.profile.design) {
          data = {
            ...data,
            profile: {
              ...data.profile,
              theme: data.profile.theme === 'Dark' ? 'Light' : data.profile.theme,
              design: 2,
            },
          };
          await persist(data);
        }
        set({ data: immutable(data), ready: true, error: '' });
      } catch (error) {
        set({ error: error instanceof Error ? error.message : 'Unable to open storage.' });
      } finally {
        loading = undefined;
      }
    })();
    await loading;
  },
  save: (update, mode) => {
    const operation = pending.then(async () => {
      if (!get().ready) throw new Error('Storage is unavailable.');
      const before = get().data;
      const candidate = update(before);
      const next = !mode || mode === 'save' || mode === 'recover' ? validateUpdate(before, candidate) : immutable(validateState(candidate));
      await persist(next, mode);
      set({ data: next });
    });
    pending = operation.catch(() => {});
    return operation;
  },
}));

export function useData<K extends keyof State>(...fields: K[]): Pick<State, K> {
  return useStore(
    useShallow(({ data }) => Object.fromEntries(fields.map((key) => [key, data[key]])) as Pick<State, K>),
  );
}

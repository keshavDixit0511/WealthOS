import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { FlatList, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageIds } from './persistence';
import { pageSize, type HistoryQuery } from './rows';
import { Button, Txt, styles, useTheme } from './ui';

type Props<T> = {
  query: HistoryQuery;
  rows: T[];
  filter: string;
  header: ReactElement;
  empty: ReactElement;
  render: (row: T) => ReactElement;
};

// Use a single vertical virtualized list. Free-text filters search the immutable
// in-memory snapshot, while ordinary pages fetch just their keys from the index.
export function History<T extends { id: string; day: string }>({
  query,
  rows,
  filter,
  header,
  empty,
  render,
}: Props<T>) {
  const { c } = useTheme();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const list = useRef<FlatList<T>>(null);
  const [cursor, setCursor] = useState({ filter, page: 0 });
  const [result, setResult] = useState<{ rows: T[]; index: number; ids: string[]; error?: string }>();
  const byId = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const index = cursor.filter === filter ? Math.min(last, cursor.page) : 0;
  if (cursor.filter !== filter) setCursor({ filter, page: 0 });
  useEffect(() => {
    if (filter || !focused) return;
    let active = true;
    void pageIds(query, index)
      .then((ids) => {
        if (active) setResult({ rows, index, ids });
      })
      .catch((reason) => {
        if (active) setResult({ rows, index, ids: [], error: String(reason.message) });
      });
    return () => {
      active = false;
    };
  }, [query, index, rows, filter, focused]);
  const change = (page: number) => {
    setCursor({ filter, page });
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };
  const ready = result?.index === index && result.rows === rows ? result : undefined;
  const error = !filter && ready?.error;
  const pageRows = filter
    ? rows.slice(index * pageSize, (index + 1) * pageSize)
    : (ready?.ids ?? []).flatMap((id) => byId.get(id) ?? []);
  return (
    <FlatList
      ref={list}
      style={{ flex: 1, backgroundColor: c.bg, display: focused ? 'flex' : 'none' }}
      contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 155 }}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={10}
      windowSize={4}
      maxToRenderPerBatch={8}
      data={pageRows}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={<View style={[styles.container, { alignSelf: 'center', marginBottom: 12 }]}>{header}</View>}
      renderItem={({ item }) => (
        <View style={[styles.container, { alignSelf: 'center' }]}>
          <View style={{ backgroundColor: c.panel, borderBottomWidth: 1, borderColor: c.line, padding: 8 }}>
            {render(item)}
          </View>
        </View>
      )}
      ListEmptyComponent={
        <View style={[styles.container, { alignSelf: 'center' }]}>
          {error ? <Txt color={c.bad}>{error}</Txt> : rows.length ? <Txt>Loading…</Txt> : empty}
        </View>
      }
      ListFooterComponent={
        last > 0 ? (
          <View style={[styles.container, styles.between, { alignSelf: 'center', marginTop: 15 }]}>
            <Button label="Previous" mode="secondary" disabled={!index} onPress={() => change(index - 1)} />
            <Txt variant="small">
              {index + 1} / {last + 1}
            </Txt>
            <Button label="Next" mode="secondary" disabled={index === last} onPress={() => change(index + 1)} />
          </View>
        ) : undefined
      }
    />
  );
}

// For secondary sections already inside a ScrollView, bound the rendered
// children without nesting a second vertical scroll view.
export function Page<T>({ rows, render }: { rows: T[]; render: (row: T) => ReactElement }) {
  const [page, set] = useState(0);
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const index = Math.min(page, last);
  return (
    <>
      {rows.slice(index * pageSize, (index + 1) * pageSize).map(render)}
      {last > 0 && (
        <View style={styles.between}>
          <Button label="Previous" mode="secondary" disabled={!index} onPress={() => set(index - 1)} />
          <Txt variant="small">
            {index + 1} / {last + 1}
          </Txt>
          <Button label="Next" mode="secondary" disabled={index === last} onPress={() => set(index + 1)} />
        </View>
      )}
    </>
  );
}

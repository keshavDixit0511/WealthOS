import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { accents, themes } from './domain';
import { Toggle } from './daily/alerts';
import { Switcher, useSubmit } from './daily/shared';
import { useStore } from './store';
import { accentColours, Card, Icon, Section, styles, Txt, useTheme } from './ui';

export function Appearance() {
  const { profile, daily } = useStore((s) => s.data);
  const { c, dark } = useTheme();
  const [theme, pick] = useState(profile.theme);
  const [accent, choose] = useState(profile.accent ?? 'Emerald');
  const [compact, density] = useState(!!profile.compact);
  const [large, resize] = useState(!!daily?.layout?.large);
  const [reduce, motion] = useState(!!daily?.layout?.reduce);
  const { submit, error } = useSubmit();
  const active = theme === 'System' ? dark : theme !== 'Light';
  const color = accentColours[accent][active ? 1 : 0];
  return (
    <>
      <Toggle
        title="Use device theme"
        on={theme === 'System'}
        set={(v) => pick(v ? 'System' : dark ? 'Dark' : 'Light')}
      />
      <Section title="Theme" />
      <View style={styles.grid}>
        {themes.slice(1).map((t) => {
          const on = t === theme;
          return (
            <Pressable
              key={t}
              accessibilityLabel={t}
              accessibilityRole="button"
              aria-selected={on}
              onPress={() => pick(t)}
              style={{
                flex: 1,
                padding: 9,
                alignItems: 'center',
                gap: 6,
                borderWidth: 1.5,
                borderRadius: 16,
                borderColor: on ? c.gold : c.line,
                backgroundColor: on ? c.tint : c.panel,
              }}
            >
              <View
                style={{
                  backgroundColor: t === 'OLED' ? '#000000' : t === 'Dark' ? '#101616' : '#F4F6F4',
                  width: '100%',
                  padding: 7,
                  borderRadius: 9,
                  gap: 4,
                }}
              >
                <View
                  style={{ height: 11, borderRadius: 4, backgroundColor: accentColours[accent][t === 'Light' ? 0 : 1] }}
                />
                {[1, 0.65].map((f) => (
                  <View
                    key={f}
                    style={{
                      height: 7,
                      width: f === 1 ? '100%' : '65%',
                      backgroundColor: t === 'Light' ? '#cfddd8' : '#354543',
                      borderRadius: 4,
                    }}
                  />
                ))}
              </View>
              <Txt variant="small" color={on ? c.gold : c.text}>
                {t}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      <Section title="Accent colour" />
      <Card style={{ ...styles.wrap, justifyContent: 'space-evenly', paddingHorizontal: 5 }}>
        {accents.map((a) => (
          <Pressable
            key={a}
            accessibilityLabel={a}
            accessibilityRole="button"
            aria-selected={a === accent}
            onPress={() => choose(a)}
            style={{ alignItems: 'center', gap: 5, minWidth: 48 }}
          >
            <View
              style={{
                height: 35,
                width: 35,
                borderRadius: 20,
                backgroundColor: accentColours[a][active ? 1 : 0],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {a === accent && <Icon name="checkmark" color={active ? '#101616' : '#FFFFFF'} />}
            </View>
            <Txt variant="small" style={{ fontSize: 12 }}>
              {a === 'Monochrome' ? 'Mono' : a}
            </Txt>
          </Pressable>
        ))}
      </Card>
      <Section title="Display density" />
      <Switcher
        options={['Comfortable', 'Compact']}
        value={compact ? 'Compact' : 'Comfortable'}
        select={(v) => density(v === 'Compact')}
      />
      <Card style={{ gap: 2 }}>
        <Toggle title="Larger text" on={large} set={resize} />
        <Toggle title="Reduce motion" on={reduce} set={motion} />
      </Card>
      {error}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Save appearance"
        style={[styles.button, { backgroundColor: color, borderColor: color }]}
        onPress={() =>
          submit(() =>
            useStore.getState().save((s) => ({
              ...s,
              profile: { ...s.profile, theme, accent, compact },
              daily: {
                plans: [],
                ...s.daily,
                layout: {
                  ...(s.daily?.layout ?? { order: ['My plans', 'Tasks', 'Activities'], hidden: [], pin: 'None' }),
                  large,
                  reduce,
                },
              },
            }))
          )
        }
      >
        <Icon name="checkmark" color={active ? '#101616' : '#fff'} />
        <Txt color={active ? '#101616' : '#fff'}>Save appearance</Txt>
      </Pressable>
    </>
  );
}

import { useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { fontSize, palette, spacing, touchTarget } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n';
import { markOnboardingSeen } from '@/state/auth';
import { Button, Lead, Logo, Small, StepDots, Title, Tricolor } from '@/ui';
import { Text } from '@/ui/text';
import { useReducedMotion } from '@/ui/motion';
import { VisualDecide, VisualDirect, VisualPurpose } from '@/features/onboarding/Visuals';

const SLIDES: Array<{ title: Key; text: Key; note?: Key; Art: ComponentType }> = [
  { title: 'slide1Title', text: 'slide1Text', Art: VisualPurpose },
  { title: 'slide2Title', text: 'slide2Text', Art: VisualDecide },
  { title: 'slide3Title', text: 'slide3Text', note: 'slide3Note', Art: VisualDirect },   // T9i : reçus horodatés
];

/** F1-02 à F1-04 — Présentation en trois pages : logo et « Passer », illustration sur fond ciel, points, titre, texte. */
export default function Slides() {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<(typeof SLIDES)[number]>>(null);
  const [index, setIndex] = useState(0);
  const reducedMotion = useReducedMotion();   // finition : page suivante sans défilement animé si le mouvement est réduit
  const last = index === SLIDES.length - 1;

  async function finish() {
    await markOnboardingSeen();
    router.replace('/login');
  }
  function next() {
    if (last) { void finish(); return; }
    list.current?.scrollToOffset({ offset: (index + 1) * width, animated: !reducedMotion });
    setIndex(index + 1);
  }
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.max(0, Math.min(SLIDES.length - 1, Math.round(e.nativeEvent.contentOffset.x / width))));
  };

  return (
    <SafeAreaView style={st.screen}>
      <View style={st.top}>
        <Logo variant="full" size={38} />
        <Pressable accessibilityRole="button" onPress={() => void finish()} style={st.skip}><Text style={st.skipText}>{t('skip')}</Text></Pressable>
      </View>
      <FlatList
        ref={list}
        data={SLIDES}
        keyExtractor={(s) => s.title}
        horizontal
        style={{ flex: 1 }}
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        onScrollEndDrag={onScrollEnd}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item: { title, text, note, Art } }) => (
          <View style={[st.page, { width }]}>
            <View style={st.visual}>
              <Art />
              <View style={st.stripe}><Tricolor height={5} /></View>
            </View>
            <StepDots count={SLIDES.length} index={index} accessibilityLabel={t('pageOf', { n: index + 1, total: SLIDES.length })} />
            <Title>{t(title)}</Title>
            <View style={{ gap: spacing.sm }}>
              <Lead>{t(text)}</Lead>
              {note ? <Small>{t(note)}</Small> : null}
            </View>
          </View>
        )}
      />
      <View style={st.bottom}>
        <Button label={last ? t('slidesLast') : t('continue')} onPress={next} />
      </View>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.card },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  skip: { minHeight: touchTarget, minWidth: touchTarget, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 6 },
  skipText: { fontSize: fontSize.body, fontWeight: '600', color: palette.muted },
  page: { paddingHorizontal: spacing.xxl, paddingTop: spacing.xl, gap: 22 },
  visual: {
    height: 340, borderRadius: 28, backgroundColor: palette.sky, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
  },
  stripe: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bottom: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: 34 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { WITNESS_CONSENT_TEXT, WITNESS_CONSENT_VERSION, witnessAcceptError } from '@diaspay/domain';
import type { WitnessView } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { invalidateAll, useEnrolmentQuery, useWitnessQuery } from '@/state/queries';
import { initialsOf } from '@/features/request/model';
import { invitationStage, witnessVerified } from '@/features/witness/model';
import { QueryGate } from '@/ui/states';
import { Avatar, Banner, Button, Field, Icon, Row, Screen, TopBar } from '@/ui';
import { Checkbox } from '@/ui/Checkbox';
import { Text } from '@/ui/text';

/**
 * F10-02 (lot F, T4) — Invitation reçue, côté témoin : le payeur qui l’invite (identité vérifiée), la demande (type et
 * montant), ce qu’il doit confirmer. Deux cases exclusives : aucun lien d’intérêt, ou lien déclaré avec une précision
 * facultative (décision B, P6) ; le consentement « pas une certification » (WITNESS_DECLARATION, version temoin-2026-11-22).
 * Identité vérifiée (N1) exigée dès l’acceptation (décision E). « Accepter et déclarer » ou « Refuser ». Après acceptation :
 * les pièces non sensibles de la demande, chaque ouverture journalisée (W-07). Critères W-02, W-03, W-05, W-07.
 */
export default function WitnessInvitation() {
  const { witnessId } = useLocalSearchParams<{ witnessId: string }>();
  const { t } = useI18n();
  const q = useWitnessQuery(witnessId);
  const w = q.data;
  if (w) return <Invitation w={w} />;
  return (
    <Screen>
      <TopBar title={t('witnessInvitationTitle')} />
      <QueryGate query={q} rows={4}>{null}</QueryGate>
    </Screen>
  );
}

function Invitation({ w }: { w: WitnessView }) {
  const { t, locale, money, errorText } = useI18n();
  const level = useEnrolmentQuery().data?.level;
  const [link, setLink] = useState<boolean | null>(null);
  const [detail, setDetail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stage = invitationStage(w);
  const verifiedPayer = witnessVerified(w.payer.level);
  const missing = witnessAcceptError(level, { hasLink: link, linkDetail: link ? detail : undefined, notCertification: agreed });
  const needsIdentity = stage === 'ANSWER' && missing === 'ENROLMENT_REQUIRED';

  async function accept() {
    if (busy || missing || link === null) return;
    setBusy(true); setError(null);
    try {
      await api.acceptWitness(w.id, { hasLink: link, ...(link && detail.trim() ? { linkDetail: detail.trim() } : {}), notCertification: agreed,
        consentVersion: WITNESS_CONSENT_VERSION, locale: locale === 'en' ? 'en' : 'fr' });
      invalidateAll();
      router.replace(`/witness/declare/${w.id}`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function decline() {
    if (busy) return;
    setBusy(true); setError(null);
    try { await api.declineWitness(w.id); invalidateAll(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  const footer = stage === 'ANSWER' ? (
    needsIdentity ? <Button label={t('verifyIdentity')} onPress={() => router.push('/levels')} /> : (
      <View style={{ gap: spacing.sm }}>
        <Button label={busy ? t('loading') : t('witnessAcceptDeclare')} onPress={() => void accept()} disabled={busy || !!missing} />
        <Button tone="text" label={t('witnessDecline')} onPress={() => void decline()} disabled={busy} />
      </View>
    )
  ) : stage === 'DECLARE' ? <Button label={t('witnessDeclare')} onPress={() => router.push(`/witness/declare/${w.id}`)} />
    : <Button tone="secondary" label={t('backHome')} onPress={() => router.replace('/home')} />;

  return (
    <Screen footer={footer}>
      <TopBar title={t('witnessInvitationTitle')} />
      <View style={st.who}>
        <Avatar initials={initialsOf(w.payer.name)} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.name}>{w.payer.name ?? t('actorCap_PAYER')}</Text>
          <Text style={st.sub}>{t('witnessAsksYou')}</Text>
          {verifiedPayer ? (
            <View style={st.verified}>
              <Icon name="shield" size={16} color={palette.green} />
              <Text style={st.verifiedText}>{t('identityVerified')}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={st.rule} />
      <Row label={t('witnessRequest')} value={`${verticalLabel(w.request.vertical, locale)}, ${money({ amountMinor: w.request.amountMinor, currency: w.request.currency })}`} />
      <Row label={t('witnessToConfirm')} value={w.subject} />
      {w.request.requesterName ? <Row label={t('actorCap_REQUESTER')} value={w.request.requesterName} /> : null}
      {w.request.providerName ? <Row label={t('witnessProvider')} value={w.request.providerName} /> : null}

      {stage === 'ANSWER' ? (
        needsIdentity ? <Banner tone="pending" text={t('witnessIdentityRequired')} /> : (
          <View style={{ gap: spacing.md }}>
            <Checkbox checked={link === false} onChange={(on) => setLink(on ? false : null)} label={t('witnessNoLinkBox')} />
            <Checkbox checked={link === true} onChange={(on) => setLink(on ? true : null)} label={t('witnessLinkBox')}>
              {link === true ? (
                <Field label={t('witnessLinkDetail')} value={detail} onChangeText={setDetail} placeholder={t('witnessLinkPlaceholder')} maxLength={2000} />
              ) : null}
            </Checkbox>
            <Checkbox checked={agreed} onChange={setAgreed} label={WITNESS_CONSENT_TEXT[locale === 'en' ? 'en' : 'fr']} />
          </View>
        )
      ) : (
        <View style={{ gap: spacing.md }}>
          <Banner tone={stage === 'CLOSED' || w.status === 'DECLINED' ? 'pending' : 'active'}
            text={stage === 'CLOSED' ? t('witnessClosed') : t(`witnessMy_${w.status}` as Key)} />
          {w.statement ? <Text style={st.quote}>« {w.statement} »</Text> : null}
          {w.declaredAt ? <Text style={st.sub}>{t('witnessNotCertification')}</Text> : null}
        </View>
      )}

      {w.documents && w.documents.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={st.h3} accessibilityRole="header">{t('witnessUsefulDocs')}</Text>
          {w.documents.map((d) => (
            <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/document/[id]', params: { id: d.id } })}
              style={({ pressed }) => [st.doc, pressed ? { opacity: 0.85 } : null]}>
              <Icon name="doc" size={22} color={palette.green} />
              <Text style={st.docText}>{t(`doc_${d.kind}` as Key) ?? d.name}</Text>
              <Icon name="chevron" size={18} color={palette.muted} />
            </Pressable>
          ))}
          <Text style={st.sub}>{t('docLogged')}</Text>
        </View>
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { fontSize: fontSize.body + 4, fontWeight: '700', color: palette.ink },
  sub: { fontSize: fontSize.body, color: palette.muted, lineHeight: 21 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontSize: fontSize.body, fontWeight: '700', color: palette.green },
  rule: { height: 1, backgroundColor: palette.line },
  quote: { fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
  h3: { fontSize: fontSize.body + 2, fontWeight: '700', color: palette.ink },
  doc: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: palette.line },
  docText: { flex: 1, fontSize: fontSize.body, color: palette.ink },
});

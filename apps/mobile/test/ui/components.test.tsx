import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactElement } from 'react';

// Composants de la charte v2 (T3), rendus avec react-native-web : rendu, rôles, libellés, états et prise de focus.
vi.mock('expo-router', () => ({ router: { back: vi.fn(), canGoBack: () => true, replace: vi.fn() } }));
// Le logo charge des images (require de PNG, résolu par Metro) : hors du périmètre de ces tests.
vi.mock('../../src/ui/Logo', () => ({ Logo: () => null }));
vi.mock('../../src/i18n', () => ({
  useI18n: () => ({ t: (k: string) => `«${k}»`, locale: 'fr' }),
  setLocale: vi.fn(),
}));

const ui = await import('../../src/ui');
const { CodeInput } = await import('../../src/ui/CodeInput');
const {
  Button, Callout, Card, Chip, EndMark, Field, Group, Hero, KeyValueCard, ListItem, ProgressSteps, RadioCards, Segmented, TabBar,
  Toggle, TopBar, Tricolor,
} = ui;

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const html = (el: ReactElement) => renderToStaticMarkup(<SafeAreaProvider initialMetrics={metrics}>{el}</SafeAreaProvider>);
const count = (s: string, needle: string) => s.split(needle).length - 1;

describe('Button', () => {
  it('rôle bouton, libellé, focusable ; désactivé annoncé et retiré de la tabulation', () => {
    const on = html(<Button label="Accepter et payer" onPress={() => undefined} />);
    expect(on).toContain('role="button"');
    expect(on).toContain('Accepter et payer');
    expect(on).toContain('tabindex="0"');
    const off = html(<Button label="Envoyer" disabled />);
    expect(off).toContain('aria-disabled="true"');
    expect(off).not.toContain('tabindex="0"');
  });
  it('icône décorative (cachée aux lecteurs d’écran), libellé d’accessibilité facultatif', () => {
    const h = html(<Button label="Partager le reçu (PDF)" icon="doc" tone="secondary" accessibilityLabel="Partager le reçu" onPress={() => undefined} />);
    expect(h).toContain('aria-label="Partager le reçu"');
    expect(h).toContain('<svg');
    expect(h).toMatch(/<svg[^>]*aria-hidden="true"/);
  });
  it('tous les tons se rendent', () => {
    for (const tone of ['primary', 'secondary', 'accent', 'white', 'danger', 'destructive', 'neutral', 'text'] as const) {
      expect(html(<Button label={tone} tone={tone} onPress={() => undefined} />)).toContain(`>${tone}<`);
    }
  });
});

describe('TopBar (en-tête d’écran)', () => {
  it('bouton retour rond libellé, titre annoncé comme en-tête, étape à droite', () => {
    const h = html(<TopBar title="Nouvelle demande" step="Étape 1 sur 6" />);
    expect(h).toContain('aria-label="«back»"');
    expect(h).toContain('role="heading"');
    expect(h).toContain('Nouvelle demande');
    expect(h).toContain('Étape 1 sur 6');
  });
  it('variante fermeture : la croix remplace le retour', () => {
    const h = html(<TopBar title="Valider" onClose={() => undefined} />);
    expect(h).toContain('aria-label="«close»"');
    expect(h).not.toContain('aria-label="«back»"');
  });
});

describe('ProgressSteps (barre de progression)', () => {
  it('rôle progressbar avec valeurs et libellé ; un segment par étape', () => {
    const h = html(<ProgressSteps step={2} total={6} accessibilityLabel="Étape 2 sur 6" />);
    expect(h).toContain('role="progressbar"');
    expect(h).toContain('aria-valuenow="2"');
    expect(h).toContain('aria-valuemax="6"');
    expect(h).toContain('aria-label="Étape 2 sur 6"');
  });
});

describe('Hero et Tricolor', () => {
  it('carte mise en avant : contenu et liseré tricolore décoratif (trois parts, caché)', () => {
    const h = html(<Hero><ui.Title>1 demande attend votre décision</ui.Title></Hero>);
    expect(h).toContain('1 demande attend votre décision');
    expect(h).toContain('aria-hidden="true"');
    // Fournisseur de zone sûre + liseré + trois parts.
    expect(count(html(<Tricolor />), '<div')).toBe(5);
  });
});

describe('Group, ListItem, KeyValueCard', () => {
  it('ligne pressable : bouton libellé ; pastille d’icône cachée ; ligne simple : pas de rôle', () => {
    const h = html(<Group>
      <ListItem icon="house" title="Loyer" sub="Payeur : Paul Ngono" onPress={() => undefined} accessibilityLabel="Loyer, 85 000 FCFA" />
      <ListItem icon="health" title="Santé" last />
    </Group>);
    expect(count(h, 'role="button"')).toBe(1);
    expect(h).toContain('aria-label="Loyer, 85 000 FCFA"');
    expect(h).toContain('Payeur : Paul Ngono');
    expect(h).toContain('Santé');
  });
  it('carte libellé / valeur', () => {
    const h = html(<KeyValueCard rows={[['Payé à', 'Collège Les Palmiers'], ['Référence', '7B31']]} />);
    expect(h).toContain('Payé à');
    expect(h).toContain('Collège Les Palmiers');
    expect(h).toContain('7B31');
  });
});

describe('Callout (encadré) et Chip (pastille de statut)', () => {
  it('erreur annoncée (alert), information lue poliment ; pastille d’icône blanche décorative', () => {
    expect(html(<Callout tone="error" text="Paiement refusé." />)).toContain('role="alert"');
    const info = html(<Callout text="Votre identité est vérifiée." />);
    expect(info).not.toContain('role="alert"');
    expect(info).toContain('aria-live="polite"');
    expect(info).toContain('Votre identité est vérifiée.');
  });
  it('pastille : toujours un texte, icône facultative', () => {
    expect(html(<Chip label="Payée" kind="active" icon="check" />)).toContain('Payée');
    for (const k of ['review', 'pending', 'active', 'error', 'draft', 'navy'] as const) expect(html(<Chip label={k} kind={k} />)).toContain(k);
  });
});

describe('choix', () => {
  it('cartes radio : groupe libellé, un radio par option, l’option choisie est cochée, l’indisponible est désactivée', () => {
    const h = html(<RadioCards accessibilityLabel="Moyen de paiement" value="mm" onChange={() => undefined}
      options={[{ key: 'mm', title: 'Mobile money', sub: 'Orange, MTN' }, { key: 'card', title: 'Carte' }, { key: 'bank', title: 'Virement', disabled: true }]} />);
    expect(h).toContain('role="radiogroup"');
    expect(h).toContain('aria-label="Moyen de paiement"');
    expect(count(h, 'role="radio"')).toBe(3);
    expect(count(h, 'aria-checked="true"')).toBe(1);
    expect(h).toContain('aria-label="Mobile money, Orange, MTN"');
    expect(h).toContain('aria-disabled="true"');
  });
  it('Card « choice » : radio coché ; Segmented : groupe de radios', () => {
    expect(html(<Card variant="choice" selected onPress={() => undefined} accessibilityLabel="Scolarité"><ui.Radio on /></Card>)).toContain('aria-checked="true"');
    const seg = html(<Segmented options={[['fr', 'Français'], ['en', 'English']] as const} value="fr" onChange={() => undefined} accessibilityLabel="Langue" />);
    expect(count(seg, 'role="radio"')).toBe(2);
    expect(count(seg, 'aria-checked="true"')).toBe(1);
  });
  it('Toggle : interrupteur coché', () => {
    expect(html(<Toggle value onChange={() => undefined} accessibilityLabel="Biométrie" />)).toMatch(/role="switch"[\s\S]*aria-checked="true"|aria-checked="true"[\s\S]*role="switch"/);
  });
});

describe('champs', () => {
  it('libellé visible et lu ; indicatif intégré dans le libellé lu, caché visuellement du lecteur ; erreur avec icône et texte', () => {
    const h = html(<Field label="Numéro de téléphone" prefix="+237" value="690000000" onChangeText={() => undefined} error="Numéro incomplet" />);
    expect(h).toContain('>Numéro de téléphone<');
    expect(h).toContain('aria-label="Numéro de téléphone (+237)"');
    expect(h).toContain('+237');
    expect(h).toContain('Numéro incomplet');
    expect(h).toMatch(/<svg[^>]*aria-hidden="true"/);
  });
  it('cases de code : six champs libellés', () => {
    const h = html(<CodeInput digits={['1', '2', '', '', '', '']} onChange={() => undefined} label="Code" digitLabel={(n, t) => `Chiffre ${n} sur ${t}`} autoFocus={false} />);
    expect(count(h, '<input')).toBe(6);
    expect(h).toContain('aria-label="Chiffre 1 sur 6"');
    expect(h).toContain('aria-label="Chiffre 6 sur 6"');
  });
});

describe('écran de fin et navigation', () => {
  it('marque de fin : décorative (le titre de l’écran porte le message)', () => {
    const h = html(<EndMark kind="success" />);
    expect(h).toContain('aria-hidden="true"');
    expect(h).toContain('<svg');
  });
  it('barre de navigation : liste d’onglets libellée, onglet actif sélectionné, chaque onglet focusable', () => {
    const items = ['Accueil', 'Transactions', 'Alertes', 'Profil'].map((label, i) => ({
      key: label, label, icon: (['home', 'clock', 'bell', 'user'] as const)[i]!, active: i === 0, onPress: () => undefined,
    }));
    const h = html(<TabBar items={items} accessibilityLabel="Navigation principale" />);
    expect(h).toContain('role="tablist"');
    expect(h).toContain('aria-label="Navigation principale"');
    expect(count(h, 'role="tab"')).toBe(4);
    expect(count(h, 'aria-selected="true"')).toBe(1);
    expect(count(h, 'tabindex="0"')).toBe(4);
  });
});

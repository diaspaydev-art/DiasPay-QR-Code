import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import dashboard as D
from ui import ic, tricolor, NAVY, BLUE, GREEN, YEL, RED, RED_T, TXT, TXT2, BORDER, BG, SKY, LOGO_INV, FIELD
OUT = pathlib.Path(sys.argv[1])
shell, panel, chipx = D.shell, D.panel, D.chipx
GOODBG, WARNBG, REDBG, GREYBG = '#E3F3E6', '#FFF4C2', '#FCE6E6', '#EDF0F6'

def table(cols, rows, sel=0, widths=None, href=None):
    gt = widths or ' '.join('minmax(0, 1fr)' for _ in cols)
    head = ''.join(f'<span style="font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: {TXT2}">{c}</span>' for c in cols)
    body = ''
    for i, r in enumerate(rows):
        on = i == sel
        cells = ''.join(f'<span style="font-size: 14px; min-width: 0; {"font-weight: 700; " if j == 0 else ""}">{c}</span>' for j, c in enumerate(r))
        cur = ' aria-current="true"' if on else ''
        body += f'<a href="{href or "#"}"{cur} class="row" style="display: grid; grid-template-columns: {gt}; gap: 12px; align-items: center; padding: 14px 16px; border-radius: 14px; background: {SKY if on else "transparent"}; {"outline: 1.5px solid #B9C9F2; " if on else ""}text-decoration: none; color: {TXT}">{cells}</a>'
    return f'<div style="display: flex; flex-direction: column; gap: 4px"><div style="display: grid; grid-template-columns: {gt}; gap: 12px; padding: 0 16px 8px; border-bottom: 1px solid {BORDER}">{head}</div>{body}</div>'

def tabs(opts, active):
    return '<div role="tablist" style="display: flex; gap: 4px; padding: 4px; border-radius: 22px; background: #FFFFFF; border: 1px solid ' + BORDER + '">' + ''.join(f'<button type="button" role="tab" aria-selected="{"true" if o==active else "false"}" style="height: 34px; padding: 0 14px; border: none; border-radius: 17px; background: {NAVY if o==active else "transparent"}; color: {"#FFFFFF" if o==active else NAVY}; font-family: Inter, sans-serif; font-size: 13px; font-weight: 600; white-space: nowrap">{o}</button>' for o in opts) + '</div>'

def kv(rows):
    return '<div style="display: flex; flex-direction: column">' + ''.join(f'<div style="display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; {"border-bottom: 1px solid #EDF0F6; " if i < len(rows)-1 else ""}"><span style="font-size: 13px; color: {TXT2}; flex-shrink: 0">{k}</span><span style="font-size: 14px; font-weight: 600; text-align: right">{v}</span></div>' for i, (k, v) in enumerate(rows)) + '</div>'

def bbtn(t, kind='primary', icon=None, href='#'):
    st = {'primary': f'background: {NAVY}; color: #FFFFFF; border: none', 'secondary': f'background: #FFFFFF; color: {NAVY}; border: 1.5px solid {NAVY}', 'danger': f'background: #FFFFFF; color: {RED_T}; border: 1.5px solid {RED_T}', 'dangerfill': f'background: {RED_T}; color: #FFFFFF; border: none'}[kind]
    col = '#FFFFFF' if kind in ('primary', 'dangerfill') else (RED_T if kind == 'danger' else NAVY)
    i = ic(icon, col, 18) if icon else ''
    return f'<a href="{href}" class="btn" style="flex-grow: 1; display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 46px; padding: 0 18px; border-radius: 23px; box-sizing: border-box; {st}; font-size: 14px; font-weight: 600; text-decoration: none; white-space: nowrap">{i}{t}</a>'

def note(t, icon='lock', tone='blue'):
    bg, fg = {'blue': (SKY, NAVY), 'yellow': (WARNBG, NAVY), 'red': (REDBG, RED_T), 'green': (GOODBG, '#035A16')}[tone]
    return f'<div style="display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 12px; background: {bg}">{ic(icon, fg, 18)}<p style="margin: 0; font-size: 13px; line-height: 18px; color: {fg}">{t}</p></div>'

def head_detail(title, sub, chipx_=''):
    return f'<div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px"><div><p style="margin: 0; font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: {TXT2}">Dossier sélectionné</p><h2 style="margin: 4px 0 0; font-family: Poppins, Inter, sans-serif; font-size: 20px; font-weight: 700; color: {NAVY}">{title}</h2><p style="margin: 2px 0 0; font-size: 13px; color: {TXT2}">{sub}</p></div>{chipx_}</div>'

def stats(items):
    return '<div class="g4" style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px">' + ''.join(f'<div style="background: #FFFFFF; border: 1px solid {BORDER}; border-radius: 18px; padding: 14px 18px; display: flex; align-items: center; gap: 14px"><div style="width: 42px; height: 42px; border-radius: 13px; background: {bg}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{ic(icn, fg, 20)}</div><div><p style="margin: 0; font-size: 24px; line-height: 28px; font-weight: 700; font-variant-numeric: tabular-nums">{v}</p><p style="margin: 0; font-size: 13px; color: {TXT2}">{l}</p></div></div>' for v, l, icn, bg, fg in items) + '</div>'

def split(left, right):
    return f'<div class="g2" style="display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 16px; align-items: start"><div style="display: flex; flex-direction: column; gap: 16px; min-width: 0">{left}</div><div style="display: flex; flex-direction: column; gap: 16px; min-width: 0">{right}</div></div>'

def side_panel(inner):
    return f'<section style="background: #FFFFFF; border: 1px solid {BORDER}; border-radius: 20px; padding: 20px; display: flex; flex-direction: column; gap: 16px; min-width: 0">{inner}</section>'

def piece(name, sub):
    return f'<a href="#" class="row" style="display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 12px; border: 1px solid {BORDER}; text-decoration: none; color: {TXT}"><div style="width: 36px; height: 36px; border-radius: 10px; background: {SKY}; display: flex; align-items: center; justify-content: center">{ic("doc", NAVY, 18)}</div><div style="flex-grow: 1"><p style="margin: 0; font-size: 14px; font-weight: 600">{name}</p><p style="margin: 1px 0 0; font-size: 12px; color: {TXT2}">{sub}</p></div>{ic("eye", TXT2, 18)}</a>'

def timeline(steps):
    out = ''
    for i, (t, s, st) in enumerate(steps):
        last = i == len(steps) - 1
        dot = {'done': f'<div style="width: 20px; height: 20px; border-radius: 10px; background: {NAVY}; display: flex; align-items: center; justify-content: center">{ic("check", "#FFFFFF", 12, 2.6)}</div>',
               'now': f'<div class="pulse" style="width: 20px; height: 20px; box-sizing: border-box; border-radius: 10px; border: 3px solid {NAVY}; background: #FFFFFF"></div>',
               'todo': f'<div style="width: 20px; height: 20px; box-sizing: border-box; border-radius: 10px; border: 2px solid {FIELD}"></div>'}[st]
        line = '' if last else f'<div style="width: 2px; flex-grow: 1; min-height: 14px; background: {NAVY if st == "done" else BORDER}"></div>'
        out += f'<li style="display: flex; gap: 12px"><div style="display: flex; flex-direction: column; align-items: center; gap: 3px">{dot}{line}</div><div style="flex-grow: 1; display: flex; justify-content: space-between; gap: 8px; padding-bottom: {0 if last else 10}px"><span style="font-size: 14px; font-weight: {600 if st != "todo" else 500}; color: {TXT if st != "todo" else TXT2}">{t}</span><span style="font-size: 13px; color: {TXT2}">{s}</span></div></li>'
    return f'<ol style="margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column">{out}</ol>'

def radios(name, opts, sel):
    return '<div role="radiogroup" style="display: flex; flex-direction: column; gap: 6px">' + ''.join(f'<label style="display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; border: {"2px solid "+NAVY if i==sel else "1px solid "+BORDER}; background: {SKY if i==sel else "#FFFFFF"}; font-size: 14px; font-weight: 600"><input type="radio" name="{name}"{" checked" if i==sel else ""} style="width: 18px; height: 18px; margin: 0; accent-color: {NAVY}">{o}</label>' for i, o in enumerate(opts)) + '</div>'

def textarea(label, fid, ph):
    return f'<div style="display: flex; flex-direction: column; gap: 6px"><label for="{fid}" style="font-size: 13px; font-weight: 600">{label}</label><textarea id="{fid}" placeholder="{ph}" style="height: 84px; box-sizing: border-box; border: 1px solid {FIELD}; border-radius: 14px; padding: 12px 14px; font-family: Inter, sans-serif; font-size: 14px; resize: none"></textarea></div>'

def lvl(t): return chipx(t, NAVY, '#FFFFFF')
def since(t, warn=False): return f'<span style="display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: {RED_T if warn else TXT2}; font-weight: {700 if warn else 400}">{ic("clock", RED_T if warn else TXT2, 14)}{t}</span>'

S = {}
# ---------- W-01 connexion ----------
S['W-01-Connexion'] = f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Bureau : connexion</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Poppins:ital,wght@0,600;0,700;1,700&amp;display=swap">
<style>
body{{margin:0}}
a:focus-visible,input:focus-visible{{outline:3px solid #8FB0F0;outline-offset:2px}}
@media (max-width: 900px){{.brand{{display:none!important}}}}
</style>
</helmet>
<div style="min-height: 900px; display: flex; font-family: Inter, system-ui, sans-serif; color: {TXT}; background: {BG}">
<div class="brand" style="flex: 1 1 50%; background: {NAVY}; position: relative; display: flex; flex-direction: column; justify-content: space-between; padding: 56px 64px; box-sizing: border-box; overflow: hidden">
<img src="{LOGO_INV}" alt="DiasPayQR" style="display: block; width: 240px; height: auto">
<div style="display: flex; flex-direction: column; gap: 18px; max-width: 460px">
<p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 40px; line-height: 48px; font-weight: 700; color: #FFFFFF">Bureau de contrôle</p>
<p style="margin: 0; font-size: 17px; line-height: 26px; color: #C9D4F5">Enrôlement des institutions, médiation des litiges, signalements et journal d’audit. Le payeur décide de chaque paiement : le bureau ne valide pas les demandes une à une.</p>
</div>
<p style="margin: 0; font-size: 13px; color: #8FA1D9">Une solution de <span style="font-weight: 700; color: #FFFFFF">COFIDIAS</span></p>
<div style="position: absolute; left: 0; right: 0; bottom: 0">{tricolor(6)}</div>
</div>
<div style="flex: 1 1 50%; display: flex; align-items: center; justify-content: center; padding: 40px 24px">
<form style="width: 100%; max-width: 420px; background: #FFFFFF; border: 1px solid {BORDER}; border-radius: 24px; padding: 32px; display: flex; flex-direction: column; gap: 18px; box-shadow: 0 12px 32px rgba(11,26,99,.06)">
<div><h1 style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 26px; line-height: 32px; font-weight: 700; color: {NAVY}">Connexion agent</h1><p style="margin: 4px 0 0; font-size: 14px; color: {TXT2}">Accès réservé au personnel habilité.</p></div>
<div style="display: flex; flex-direction: column; gap: 6px"><label for="em" style="font-size: 14px; font-weight: 600">E-mail professionnel</label><input id="em" type="email" value="m.tchoua@cofidias.example" style="height: 50px; box-sizing: border-box; border: 1px solid {FIELD}; border-radius: 14px; padding: 0 14px; font-family: Inter, sans-serif; font-size: 15px"></div>
<div style="display: flex; flex-direction: column; gap: 6px"><label for="pw" style="font-size: 14px; font-weight: 600">Mot de passe</label><input id="pw" type="password" value="motdepasse" style="height: 50px; box-sizing: border-box; border: 1px solid {FIELD}; border-radius: 14px; padding: 0 14px; font-family: Inter, sans-serif; font-size: 15px"></div>
<div style="display: flex; flex-direction: column; gap: 6px"><label for="otp" style="font-size: 14px; font-weight: 600">Code de l’application d’authentification</label><input id="otp" inputmode="numeric" placeholder="6 chiffres" style="height: 50px; box-sizing: border-box; border: 1px solid {FIELD}; border-radius: 14px; padding: 0 14px; font-family: Inter, sans-serif; font-size: 18px; letter-spacing: .3em"></div>
<a href="W-00-Tableau-de-bord.dc.html" style="display: flex; align-items: center; justify-content: center; gap: 8px; height: 52px; border-radius: 26px; background: {NAVY}; color: #FFFFFF; font-size: 16px; font-weight: 600; text-decoration: none">{ic('lock', '#FFFFFF', 18)}Se connecter</a>
<div style="display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 12px; background: {SKY}">{ic('shieldok', NAVY, 18)}<p style="margin: 0; font-size: 13px; line-height: 18px; color: {NAVY}">Second facteur obligatoire. Un agent ne traite jamais un dossier dont il est partie.</p></div>
</form>
</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1440,"height":900}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''

# ---------- W-02 revue de risque ----------
rows = [['OP-2611', 'Awa Ndongo ' + lvl('N1'), '450 000 FCFA', 'Scolarité', 'Montant élevé pour le niveau', since('2 h')],
        ['OP-2604', 'Jean Kamga ' + lvl('N1'), '1 200 000 FCFA', 'Santé', chipx('Pièce réutilisée ailleurs', REDBG, RED_T, 'warn'), since('5 h')],
        ['OP-2598', 'Pharmacie du Littoral ' + lvl('N2'), '25 000 FCFA', 'Commerce', 'Premier paiement du commerçant', since('1 j', True)]]
W = '90px minmax(0, 1.4fr) 120px 90px minmax(0, 1.5fr) 60px'
main = stats([('3', 'Dossiers en revue', 'shieldok', SKY, NAVY), ('1', 'Au-delà de 24 h', 'clock', WARNBG, NAVY), ('1', 'Pièce réutilisée', 'warn', REDBG, RED_T), ('à fixer', 'Délai cible', 'cal', GREYBG, TXT2)]) + split(
    panel('File de revue', f'<div style="display: flex">{tabs(["Toutes", "Montant élevé", "Pièce réutilisée", "Premier paiement"], "Toutes")}</div>' + table(['Dossier', 'Initiateur', 'Montant', 'Type', 'Motif de revue', 'Depuis'], rows, 0, W), sub='Opérations soumises à une revue de risque (facultative, selon le type de besoin)'),
    side_panel(head_detail('OP-2611, Awa Ndongo', 'Scolarité · 450 000 FCFA · 3 échéances', chipx('Montant élevé', WARNBG, NAVY)) + kv([('Payeur', 'Samuel Etoga ' + lvl('N1')), ('Établissement', 'Collège Les Palmiers ' + lvl('N3')), ('Initiateur', 'Awa Ndongo, identité vérifiée')]) +
      f'<div style="display: flex; flex-direction: column; gap: 8px"><p style="margin: 0; font-size: 13px; font-weight: 700">Pièces</p>{piece("Attestation d’inscription", "Empreinte unique · déposée le 20 nov.")}</div>' +
      f'<label style="display: flex; gap: 10px; align-items: flex-start; font-size: 14px; line-height: 20px"><input type="checkbox" style="width: 20px; height: 20px; margin: 0; accent-color: {NAVY}; flex-shrink: 0">J’ai vérifié le montant et sa cohérence avec les pièces.</label>' +
      f'<div style="display: flex; gap: 10px">{bbtn("Approuver", "primary", "check")}{bbtn("Refuser", "danger", "x")}</div>' + note('Chaque ouverture de pièce est journalisée ; accès de 2 minutes.')))
S['W-02-Revue'] = shell('Revue de risque', 'Bureau : file de revue', 'Revue facultative, déclenchée par des règles de risque', 'Revue de risque', main, 1000)

# ---------- W-03 enrôlements ----------
rows = [['Clinique de l’Espoir', lvl('N3'), 'Établissement de santé', chipx('4 sur 4', GOODBG, GREEN, 'check'), since('3 h')],
        ['Pharmacie du Littoral', lvl('N2'), 'Commerce', chipx('3 sur 3', GOODBG, GREEN, 'check'), since('1 j')],
        ['Ets Mbarga BTP', lvl('N2'), 'Prestataire', chipx('2 sur 3', WARNBG, NAVY), since('2 j', True)]]
W = 'minmax(0, 1.4fr) 60px minmax(0, 1.2fr) 100px 70px'
main = stats([('3', 'Demandes à examiner', 'useradd', SKY, NAVY), ('1', 'Dossier incomplet', 'doc', WARNBG, NAVY), ('2', 'Niveau N2 demandé', 'cart', SKY, NAVY), ('1', 'Niveau N3 demandé', 'school', SKY, NAVY)]) + split(
    panel('Enrôlements', f'<div style="display: flex">{tabs(["Tous", "N2", "N3", "Incomplets"], "Tous")}</div>' + table(['Demandeur', 'Niveau', 'Type', 'Pièces', 'Depuis'], rows, 0, W), sub='Demandes de niveau N2 et N3 à examiner'),
    side_panel(head_detail('Clinique de l’Espoir', 'Établissement de santé · niveau N3 demandé', lvl('N3')) + kv([('Représentant', 'Dr Ekwalla ' + lvl('N1')), ('Vérification KYC', chipx('Simulée', GREYBG, TXT2))]) +
      f'<div style="display: flex; flex-direction: column; gap: 8px"><p style="margin: 0; font-size: 13px; font-weight: 700">Documents légaux</p>{piece("Agrément", "PDF")}{piece("Statuts", "PDF")}{piece("Mandat du représentant", "PDF")}</div>' +
      f'<div style="display: flex; gap: 10px">{bbtn("Accorder N3", "primary", "shieldok")}{bbtn("Demander une pièce", "secondary", "docadd")}</div>' + note('La vérification KYC est simulée tant que le partenaire n’est pas désigné.', 'warn', 'yellow')))
S['W-03-Enrolements'] = shell('Enrôlements', 'Bureau : enrôlements', 'Commerçants, prestataires et institutions', 'Enrôlements', main, 1000)

# ---------- W-04 litiges ----------
rows = [['LT-118', 'Faux justificatif', '150 000 FCFA', chipx('En médiation', WARNBG, NAVY), 'Avant (opération suspendue)'],
        ['LT-115', 'Prestation non réalisée', '300 000 FCFA', chipx('En attente de réponse', SKY, BLUE), chipx('Après', REDBG, RED_T, 'warn')],
        ['LT-109', 'Montant incorrect', '85 000 FCFA', chipx('Résolu', GOODBG, GREEN, 'check'), 'Avant']]
W = '80px minmax(0, 1.3fr) 120px minmax(0, 1.2fr) minmax(0, 1.3fr)'
main = stats([('2', 'Litiges actifs', 'flag', SKY, NAVY), ('1', 'Décision à rendre', 'clock', WARNBG, NAVY), ('1', 'Après paiement', 'warn', REDBG, RED_T), ('1', 'Résolu ce mois', 'check', GOODBG, GREEN)]) + split(
    panel('Litiges', f'<div style="display: flex">{tabs(["Actifs", "Avant paiement", "Après paiement", "Résolus"], "Actifs")}</div>' + table(['Litige', 'Motif', 'Montant', 'Statut', 'Avant ou après paiement'], rows, 0, W), sub='Médiation et décisions motivées') + note('Un paiement exécuté reste exécuté : une issue favorable au payeur passe par un remboursement, jamais par une annulation automatique.', 'info'),
    side_panel(head_detail('LT-118, faux justificatif', 'OP-2611 · échéance 1 · 150 000 FCFA', chipx('En médiation', WARNBG, NAVY)) + timeline([('Ouvert par le payeur', '20 nov.', 'done'), ('Réponse du demandeur', '21 nov.', 'done'), ('Médiation', 'En cours', 'now')]) +
      f'<div style="display: flex; flex-direction: column; gap: 8px"><p style="margin: 0; font-size: 13px; font-weight: 700">Issue</p>{radios("issue", ["Aucune action", "Remboursement total", "Remboursement partiel"], 0)}</div>' +
      textarea('Motivation', 'mot', 'Expliquez la décision, elle sera montrée aux deux parties') + f'<div style="display: flex; gap: 10px">{bbtn("Rendre la décision", "primary", "check")}{bbtn("Demander une précision", "secondary", "chat")}</div>'))
S['W-04-Litiges'] = shell('Litiges', 'Bureau : litiges', 'Dossiers distincts des demandes ; décision motivée', 'Litiges', main, 1000)

# ---------- W-05 journal ----------
J = [('20 nov. 10:12:04', chipx('Paiement confirmé', GOODBG, GREEN, 'check'), 'OP-2611 / échéance 1', 'Partenaire de paiement', 'a41f…9c2e'),
     ('20 nov. 10:11:40', chipx('Paiement accepté', SKY, BLUE), 'OP-2611 / échéance 1', 'Samuel Etoga', '77d0…b613'),
     ('20 nov. 09:05:12', chipx('Pièce consultée', GREYBG, TXT2, 'eye'), 'OP-2611', 'Samuel Etoga', '3c9a…01fe'),
     ('20 nov. 08:11:02', chipx('TrustToken généré', GREYBG, TXT2), 'OP-2611 / échéance 1', 'Système', 'e812…4ad7'),
     ('20 nov. 08:10:58', chipx('Demande soumise', SKY, BLUE), 'OP-2611', 'Awa Ndongo', '5b20…c99a')]
rows = [[f'<span style="font-variant-numeric: tabular-nums">{a}</span>', b, c, d, f'<code style="font-family: ui-monospace, Menlo, monospace; font-size: 13px; color: {TXT2}">{e}</code>'] for a, b, c, d, e in J]
filters = f'''<div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap">{tabs(["Tous", "Paiements", "Pièces", "Agents", "Système"], "Tous")}
<label for="jd" style="font-size: 13px; color: {TXT2}">Dossier</label><input id="jd" value="OP-2611" style="height: 40px; width: 140px; box-sizing: border-box; border: 1px solid {BORDER}; border-radius: 20px; padding: 0 14px; font-family: Inter, sans-serif; font-size: 13px">
<span style="margin-left: auto"></span>{bbtn("Exporter en CSV", "secondary", "doc").replace("flex-grow: 1; ", "")}</div>'''
main = f'''<div style="display: flex; align-items: center; gap: 16px; padding: 18px 20px; border-radius: 20px; background: {NAVY}; color: #FFFFFF; position: relative; overflow: hidden">
<div style="width: 48px; height: 48px; border-radius: 16px; background: #FFFFFF; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{ic('shieldok', GREEN, 26)}</div>
<div style="flex-grow: 1"><p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 18px; font-weight: 700">Chaîne vérifiée, intacte</p><p style="margin: 2px 0 0; font-size: 14px; color: #C9D4F5">Chaque événement est chaîné au précédent : rien ne peut être modifié ni supprimé.</p></div>
<span style="font-size: 13px; color: #C9D4F5">Dernière vérification il y a 4 min</span>
<div style="position: absolute; left: 0; right: 0; bottom: 0">{tricolor(4)}</div></div>
{panel('Journal d’audit', filters + table(['Horodatage', 'Événement', 'Dossier', 'Auteur', 'Empreinte'], rows, -1, '160px minmax(0, 1.2fr) minmax(0, 1.2fr) minmax(0, 1fr) 120px'), sub='Événements du dossier OP-2611, du plus récent au plus ancien')}'''
S['W-05-Journal'] = shell('Journal d’audit', 'Bureau : journal d’audit', 'Traçabilité complète, en lecture seule', 'Journal d’audit', main, 1000)

# ---------- W-06 signalements ----------
rows = [['Trop de références inconnues', 'Compte 8f2…', '11 échecs en une heure', since('20 min')],
        ['Pièce réutilisée', 'OP-2604', 'Même facture que OP-2477', since('5 h')]]
W = 'minmax(0, 1.4fr) 110px minmax(0, 1.4fr) 80px'
main = stats([('2', 'Signalements ouverts', 'warn', REDBG, RED_T), ('0', 'Opérations suspendues', 'lock', GREYBG, TXT2), ('1', 'Comptes surveillés', 'user', SKY, NAVY), ('1', 'Pièces réutilisées', 'doc', WARNBG, NAVY)]) + split(
    panel('Signalements', f'<div style="display: flex">{tabs(["Ouverts", "Suspendus", "Classés"], "Ouverts")}</div>' + table(['Événement', 'Compte ou dossier', 'Détail', 'Depuis'], rows, 1, W), sub='Comportements suspects et suspensions pour fraude'),
    side_panel(head_detail('OP-2604, pièce réutilisée', 'Santé · 1 200 000 FCFA · Jean Kamga', chipx('À traiter', REDBG, RED_T, 'warn')) +
      f'<p style="margin: 0; font-size: 14px; line-height: 21px">La facture jointe a la même empreinte qu’une pièce de l’opération OP-2477, d’un autre demandeur.</p>' +
      f'<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px">{piece("OP-2604", "Facture · empreinte 9d1c…77a0")}{piece("OP-2477", "Facture · empreinte 9d1c…77a0")}</div>' +
      f'<div style="display: flex; gap: 10px">{bbtn("Suspendre l’opération", "dangerfill", "lock")}{bbtn("Classer sans suite", "secondary")}</div>' + note('Une suspension bloque tout paiement et toute libération de fonds jusqu’à sa levée.', 'warn', 'red')))
S['W-06-Signalements'] = shell('Signalements', 'Bureau : signalements', 'Détection de fraude et suspensions', 'Signalements', main, 1000)

for k, v in S.items():
    (OUT/f'{k}.dc.html').write_text(v)
print(len(S), 'écrans')

import sys, random, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from ui import *
OUT = pathlib.Path(sys.argv[1])
S = {}
def label(t):
    return f'<p style="margin: 4px 0 0; font-size: 13px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: {TXT2}">{t}</p>'
def upload(t, sub, state='todo', href='#'):
    if state == 'ok':
        right = chip('Ajoutée', 'green', 'check'); icon, col, bg = 'docok', GREEN, '#E3F3E6'
    else:
        right = f'<span style="height: 36px; padding: 0 14px; border-radius: 18px; border: 1.5px solid {NAVY}; color: {NAVY}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center">Ajouter</span>'; icon, col, bg = 'docadd', NAVY, SKY
    return item(icon, t, sub, right, href, '', False, col, bg)
def success_screen(title, text, extra, ctas, mark='success'):
    return page(title, f'''
<div class="rise" style="flex-grow: 1; min-height: 0; padding: 0 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px">
{status_mark(mark)}
{h1(title, 28, 34, center=True)}
{lead(text, 16, center=True)}
{extra}
</div>''' + footer(ctas), bg='#FFFFFF')

# ---------- F2 : vérification d'identité ----------
def level(code, title, desc, need, state, cta=''):
    st = {'done': chip('Fait', 'green', 'check'), 'next': chip('À faire', 'blue'), 'later': chip('Après N1', 'grey'), 'none': ''}[state]
    on = state == 'next'
    bd = f'2px solid {NAVY}' if on else f'1px solid {BORDER}'
    n = f'<p style="margin: 2px 0 0; font-size: 13px; color: {TXT2}">{need}</p>' if need else ''
    return f'<div style="background: #FFFFFF; border: {bd}; border-radius: 18px; padding: 14px 16px; display: flex; flex-direction: column; gap: 6px"><div style="display: flex; align-items: center; gap: 12px"><div style="width: 40px; height: 40px; border-radius: 12px; background: {NAVY if on else SKY}; color: {"#FFFFFF" if on else NAVY}; font-size: 14px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{code}</div><p style="margin: 0; flex-grow: 1; font-size: 15px; font-weight: 700">{title}</p>{st}</div><p style="margin: 0; font-size: 14px; line-height: 20px; color: #2E3550">{desc}</p>{n}{cta}</div>'

S['F2-01-Niveaux'] = page('Niveaux de vérification', topbar('Niveau de vérification', 'F3-05-Profil.dc.html') + content(f'''
{level('N0', 'Téléphone vérifié', 'Payer les demandes qui vous sont adressées.', '', 'done')}
{level('N1', 'Particulier', 'Envoyer des demandes en votre nom ; le payeur voit votre nom vérifié.', 'À fournir : une pièce d’identité et un selfie.', 'next', '<div style="margin-top: 6px">'+btn('Commencer', 'F2-02-N1-Piece.dc.html', h=48)+'</div>')}
{level('N2', 'Commerçant ou prestataire', 'Recevoir des paiements pour votre activité.', 'À fournir : RCCM, NIU, justificatif d’activité.', 'later')}
{level('N3', 'Institution', 'Hôpitaux, écoles, organismes : dossier examiné par l’équipe DiasPayQR.', '', 'none')}
{small('Les plafonds de paiement de chaque niveau vous seront indiqués avant l’ouverture du service.')}''', gap=10))

def shot(t, sub, ok=False):
    if ok:
        return f'<button type="button" style="height: 132px; border: 2px solid {GREEN}; border-radius: 18px; background: #E3F3E6; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-family: Inter, sans-serif; color: {TXT}">{ic("check", GREEN, 28, 2.4)}<span style="font-size: 15px; font-weight: 700">{t}</span><span style="font-size: 13px; color: #035A16">{sub}</span></button>'
    return f'<button type="button" style="height: 132px; border: 1.5px dashed {NAVY}; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-family: Inter, sans-serif; color: {TXT}">{ic("camera", NAVY, 28, 1.6)}<span style="font-size: 15px; font-weight: 700">{t}</span><span style="font-size: 13px; color: {TXT2}">{sub}</span></button>'

def idtype(opts, on):
    return '<div role="radiogroup" aria-label="Type de pièce" style="display: flex; gap: 8px">' + ''.join(f'<label style="flex-grow: 1; height: 44px; border-radius: 22px; border: {"none" if o==on else "1px solid "+BORDER}; background: {NAVY if o==on else "#FFFFFF"}; color: {"#FFFFFF" if o==on else NAVY}; font-size: 13px; font-weight: 600; display: flex; align-items: center; justify-content: center; white-space: nowrap; padding: 0 10px"><input type="radio" name="piece"{" checked" if o==on else ""} style="position: absolute; opacity: 0; width: 1px; height: 1px">{o}</label>' for o in opts) + '</div>'

S['F2-02-N1-Piece'] = page('Niveau N1, étape 1 : pièce d’identité', topbar('Vérifier mon identité', 'F2-01-Niveaux.dc.html', step='Étape 1 sur 3') + progress(1,3) + content(f'''
{h1('Votre pièce d’identité', 26, 32)}
{idtype(['Carte d’identité','Passeport','Titre de séjour'], 'Carte d’identité')}
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px">{shot('Recto', 'Photo nette', True)}{shot('Verso', 'Prendre une photo')}</div>
{callout('La pièce doit être en cours de validité, entière et lisible, sans reflet.', 'info')}''', gap=16, pad='16px 20px 0') + footer(btn('Continuer', 'F2-03-N1-Selfie.dc.html')))

S['F2-03-N1-Selfie'] = page('Niveau N1, étape 2 : selfie', topbar('Vérifier mon identité', 'F2-02-N1-Piece.dc.html', step='Étape 2 sur 3') + progress(2,3) + content(f'''
{h1('Un selfie pour vérifier que c’est bien vous', 24, 31)}
<div style="height: 250px; border-radius: 28px; background: {NAVY}; display: flex; align-items: center; justify-content: center; position: relative; overflow: hidden"><div style="width: 160px; height: 200px; border-radius: 80px; border: 3px dashed {YEL}"></div><div style="position: absolute; left: 0; right: 0; bottom: 0">{tricolor(5)}</div></div>
{group(item('check','Visage bien éclairé','Sans lunettes de soleil ni chapeau','','',icolor=GREEN,ibg='#E3F3E6') + item('check','Vous seul sur la photo','','','',last=True,icolor=GREEN,ibg='#E3F3E6'))}
{small('La photo sert uniquement à la comparer à votre pièce, chez notre partenaire de vérification.')}''', gap=14, pad='16px 20px 0') + footer(btn('Prendre le selfie', 'F2-04-N1-Recap.dc.html', icon='camera')))

S['F2-04-N1-Recap'] = page('Niveau N1, étape 3 : récapitulatif', topbar('Vérifier mon identité', 'F2-03-N1-Selfie.dc.html', step='Étape 3 sur 3') + progress(3,3) + content(f'''
{h1('Vérifiez avant d’envoyer', 26, 32)}
{kv([('Pièce','Carte d’identité, recto et verso'),('Selfie','1 photo'),('Nom affiché aux payeurs','Awa Ndongo')])}
{callout('Après la vérification, ce nom ne pourra plus être modifié sans nouvelle vérification. Il doit correspondre à votre pièce.', 'lock', 'yellow')}
<label style="display: flex; gap: 12px; align-items: flex-start; padding: 14px 16px; border-radius: 16px; background: #FFFFFF; border: 1px solid {BORDER}; font-size: 14px; line-height: 20px"><input type="checkbox" checked="checked" style="width: 22px; height: 22px; margin: 0; accent-color: {NAVY}; flex-shrink: 0"><span>J’accepte que DiasPayQR et son partenaire de vérification traitent ces documents pour vérifier mon identité.</span></label>''', gap=14, pad='16px 20px 0') + footer(btn('Envoyer pour vérification', 'F2-05-Suivi-en-cours.dc.html')))

S['F2-05-Suivi-en-cours'] = page('Vérification en cours', topbar('Vérification d’identité', 'F3-01-Accueil.dc.html') + content(f'''
{hero(f'<div style="display: flex; align-items: center; gap: 12px">{tile("clock", NAVY, "#FFFFFF", 44, 14, 22)}<div><p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 20px; font-weight: 700">Demande envoyée</p><p style="margin: 2px 0 0; font-size: 14px; color: #C9D4F5">Examen en cours</p></div></div><p style="margin: 0; font-size: 14px; line-height: 20px; color: #E6ECFB">Vous recevrez une alerte dans l’application dès que la vérification sera terminée.</p>')}
{card(timeline([('Envoyée','20 nov.','done'),('En cours d’examen','Par notre partenaire de vérification','now'),('Résultat','','todo')]))}''', gap=14) + footer(btn('Revenir à l’accueil', 'F3-01-Accueil.dc.html', 'secondary') + btn('Voir l’exemple « à reprendre »', 'F2-06-A-reprendre.dc.html', 'ghost', h=44)))

S['F2-06-A-reprendre'] = page('Photo à reprendre', topbar('Vérification d’identité', 'F3-01-Accueil.dc.html') + content(f'''
{h1('Une photo est à reprendre', 26, 32)}
{lead('Les photos acceptées sont conservées : seule celle-ci est à refaire.')}
{callout('<strong>Motif</strong> : le verso de la carte est flou. Reprenez la photo en pleine lumière, la carte bien à plat.', 'warn', 'yellow')}
{group(item('check','Recto','',chip('Accepté','green','check'),'',icolor=GREEN,ibg='#E3F3E6') + item('camera','Verso','',chip('À reprendre','yellow'),'',icolor=NAVY,ibg='#FFF4C2') + item('check','Selfie','',chip('Accepté','green','check'),'',last=True,icolor=GREEN,ibg='#E3F3E6'))}''', gap=14) + footer(btn('Reprendre le verso', 'F2-02-N1-Piece.dc.html', icon='camera')))

_c27 = card(f'<div style="display: flex; align-items: center; gap: 12px">{avatar("AN", 44)}<div style="flex-grow: 1"><p style="margin: 0; font-size: 15px; font-weight: 700">Awa Ndongo</p><p style="margin: 2px 0 0; font-size: 13px; color: {TXT2}">Nom affiché aux payeurs</p></div>{chip("N1", "navy")}</div>')
S['F2-07-Verifiee'] = success_screen('Votre identité est vérifiée', 'Niveau N1. Les payeurs verront désormais votre nom vérifié, Awa Ndongo, sur chacune de vos demandes.',
  f'<div style="align-self: stretch">{_c27}</div>',
  btn('Créer ma première demande', 'F4-01-Type.dc.html') + btn('Passer au niveau commerçant', 'F2-08-N2-Activite.dc.html', 'secondary'))

S['F2-08-N2-Activite'] = page('Niveau N2', topbar('Commerçant ou prestataire', 'F2-01-Niveaux.dc.html', right=chip('N2','navy')) + content(f'''
{callout('Représentant : <strong>Awa Ndongo</strong>, identité vérifiée (N1).', 'shieldok', 'green')}
{field('Raison sociale', 'rs', ph='Nom de l’entreprise')}
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px">{field('Numéro RCCM', 'rccm')}{field('NIU', 'niu')}</div>
{label('Justificatifs')}
{group(upload('Extrait RCCM', 'PDF ou photo') + upload('Attestation NIU', 'PDF ou photo') + item('docadd','Justificatif d’activité','Facture, bail commercial…',f'<span style="height: 36px; padding: 0 14px; border-radius: 18px; border: 1.5px solid {NAVY}; color: {NAVY}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center">Ajouter</span>','#','',True))}''', gap=12) + footer(btn('Envoyer le dossier', 'F2-05-Suivi-en-cours.dc.html')))

# ---------- F4 : créer une demande ----------
def typecard(icon, t, s, href=None, soon=False):
    if soon:
        return f'<div style="display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 18px; border: 1px dashed {FIELD}; background: {BG}">{tile(icon, TXT2, "#EDF0F6", 48, 14, 24)}<div style="flex-grow: 1"><p style="margin: 0; font-size: 16px; font-weight: 600; color: {TXT2}">{t}</p></div>{chip("Bientôt disponible", "grey")}</div>'
    return f'<a href="{href}" class="btn" style="display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 18px; border: 1px solid {BORDER}; background: #FFFFFF; text-decoration: none; color: {TXT}">{tile(icon, NAVY, SKY, 48, 14, 24)}<div style="flex-grow: 1"><p style="margin: 0; font-size: 16px; font-weight: 700">{t}</p><p style="margin: 2px 0 0; font-size: 13px; color: {TXT2}">{s}</p></div>{ic("chev", TXT2, 18)}</a>'

S['F4-01-Type'] = page('Nouvelle demande : type', topbar('Nouvelle demande', 'F3-01-Accueil.dc.html', step='Étape 1 sur 6') + progress(1,6) + content(f'''
{h1('De quoi s’agit-il ?', 26, 32)}
{typecard('school','Scolarité','Inscription, mensualités, examens','F4-02-Details.dc.html')}
{typecard('health','Santé','Devis ou facture d’un établissement de santé','F4-02-Details.dc.html')}
{typecard('house','Loyer','Loyer et charges, avec le bail','F4-02-Details.dc.html')}
{typecard('globe','Immobilier, terrain, agro','',soon=True)}''', gap=12, pad='16px 20px 0'))

S['F4-02-Details'] = page('Nouvelle demande : détails', topbar('Nouvelle demande', 'F4-01-Type.dc.html', step='Étape 2 sur 6') + progress(2,6) + content(f'''
{h1('Les détails', 26, 32)}
{field('Montant (FCFA)', 'mt', '450 000')}
{field('Objet', 'obj', 'Scolarité 2026-2027, classe de 4e')}
{field('Bénéficiaire final (si différent de vous)', 'ben', 'Junior Ndongo')}
{field('Date souhaitée (facultative)', 'dt', ph='JJ/MM/AAAA')}''', gap=14, pad='16px 20px 0') + footer(btn('Continuer', 'F4-03-Payeur.dc.html')))

S['F4-03-Payeur'] = page('Nouvelle demande : payeur', topbar('Nouvelle demande', 'F4-02-Details.dc.html', step='Étape 3 sur 6') + progress(3,6) + content(f'''
{h1('Qui paie, et à qui ?', 26, 32)}
{field('Téléphone du payeur', 'tp', '6 12 34 56 78', typ='tel', prefix='+33')}
{callout('Le payeur sera prévenu dans l’application, sans lien. S’il n’a pas encore DiasPayQR, la demande l’attendra à son inscription.', 'shield')}
<p style="margin: 0; font-size: 14px; font-weight: 600">Établissement bénéficiaire</p>
{group(item('school','Collège Les Palmiers','Institution vérifiée N3',chip('Choisi','navy'),'#',last=True))}
{callout('Le paiement ira directement à l’établissement, jamais sur votre compte.', 'arrow', 'green')}''', gap=12, pad='16px 20px 0') + footer(btn('Continuer', 'F4-04-Plan.dc.html')))

S['F4-04-Plan'] = page('Nouvelle demande : plan', topbar('Nouvelle demande', 'F4-03-Payeur.dc.html', step='Étape 4 sur 6') + progress(4,6) + content(f'''
{h1('En une fois ou en échéances ?', 26, 32)}
{radio_cards('plan', [('En une fois',''),('En plusieurs échéances',''),('Récurrent (mensuel)','')], 1)}
{card(timeline([('Échéance 1 · 150 000 FCFA','Dès l’envoi','now'),('Échéance 2 · 150 000 FCFA','15 janv.','todo'),('Échéance 3 · 150 000 FCFA','15 avr.','todo')]), pad='14px 16px')}
{callout('Somme des échéances : 450 000 sur 450 000 FCFA. Le payeur autorise chaque échéance séparément.', 'check', 'green')}''', gap=12, pad='16px 20px 0') + footer(btn('Continuer', 'F4-05-Justificatifs.dc.html')))

S['F4-05-Justificatifs'] = page('Nouvelle demande : justificatifs', topbar('Nouvelle demande', 'F4-04-Plan.dc.html', step='Étape 5 sur 6') + progress(5,6) + content(f'''
{h1('Les justificatifs', 26, 32)}
{card(f'<div style="display: flex; align-items: center; gap: 12px">{tile("school")}<p style="margin: 0; font-size: 14px; font-weight: 600">Scolarité, 450 000 FCFA, Collège Les Palmiers</p></div>', pad='12px 14px', bg=SKY, border=False)}
{group(upload('Attestation d’inscription', 'Obligatoire · 1 fichier sur 3', 'ok') + item('docadd','Échéancier de l’école','Facultative',f'<span style="height: 36px; padding: 0 14px; border-radius: 18px; border: 1.5px solid {NAVY}; color: {NAVY}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center">Ajouter</span>','#','',True))}
{callout('Chaque pièce reçoit une empreinte : si la même facture a déjà servi ailleurs, le payeur en est averti.', 'shieldok')}''', gap=14, pad='16px 20px 0') + footer(btn('Continuer', 'F4-06-Recap.dc.html')))

S['F4-06-Recap'] = page('Nouvelle demande : récapitulatif', topbar('Nouvelle demande', 'F4-05-Justificatifs.dc.html', step='Étape 6 sur 6') + progress(6,6) + content(f'''
{h1('Vérifiez votre demande', 26, 32)}
{kv([('Type','Scolarité'),('Montant','450 000 FCFA'),('Plan','3 échéances de 150 000 FCFA'),('Bénéficiaire','Junior Ndongo'),('Établissement','Collège Les Palmiers'),('Payeur','+33 6 12 34 56 78'),('Pièces','1 pièce jointe')])}
{callout('Après l’envoi, les pièces ne peuvent plus être modifiées. Le payeur verra votre nom vérifié.', 'lock', 'yellow')}''', gap=12, pad='16px 20px 0') + footer(btn('Envoyer la demande', 'F4-07-Envoyee.dc.html', icon='arrow')))

S['F4-07-Envoyee'] = success_screen('Demande envoyée', 'La première échéance attend la décision de Samuel. Elle porte une référence unique, qui reste dans l’application.',
  f'<div style="align-self: stretch">{kv([("Référence","7B31-9C02-44AF-1D8E-5A"),("Échéances suivantes","Envoyées automatiquement")])}</div>',
  btn('Suivre la demande', 'F6-01-Detail.dc.html') + btn('Revenir à l’accueil', 'F3-01-Accueil.dc.html', 'secondary'))

# ---------- F6 : suivre une demande envoyée ----------
S['F6-01-Detail'] = page('Détail d’une demande envoyée', topbar('Loyer, novembre', 'F3-02-Transactions.dc.html') + content(f'''
{hero(f'<div style="display: flex; align-items: center; justify-content: space-between; gap: 12px"><p style="margin: 0; font-size: 30px; line-height: 36px; font-weight: 700; font-variant-numeric: tabular-nums">85 000 FCFA</p></div><div style="display: flex">{chip("Informations demandées", "yellow")}</div>', gap=10)}
{kv([('Payeur','Paul Ngono'),('Payé directement à','Bailleur, M. Ekambi'),('Pièces','Bail, dernière quittance')])}
{callout('Paul demande : « Pouvez-vous joindre la quittance d’octobre ? »', 'chat', 'yellow')}
{card(timeline([('Soumise','12 nov.','done'),('Reçue par le payeur','12 nov.','done'),('En cours de vérification','13 nov.','done'),('Informations complémentaires demandées','Aujourd’hui','now'),('Payée','','todo')]), pad='14px 16px')}''', gap=12) + footer(btn('Répondre à Paul', 'F6-02-Repondre.dc.html', icon='chat') + btn('Annuler la demande', 'F6-04-Annuler.dc.html', 'ghost', h=40), pad='10px 20px 28px', bg='#FFFFFF', border=True))

S['F6-02-Repondre'] = page('Répondre au payeur', topbar('Répondre', 'F6-01-Detail.dc.html') + content(f'''
{callout('Paul demande : « Pouvez-vous joindre la quittance d’octobre ? »', 'chat', 'yellow')}
{textarea('Votre réponse', 'rep', 'Écrivez votre réponse')}
{group(upload('Quittance octobre.pdf', 'Pièce ajoutée à la demande', 'ok') + item('docadd','Ajouter une autre pièce','','', '#', '', True))}''', gap=14) + footer(btn('Envoyer la réponse', 'F6-01-Detail.dc.html', icon='arrow')))

def sched(n, sub, chipx, amt, href, last=False, ok=False):
    return item('check' if ok else 'cal', f'Échéance {n}', sub, amount(amt), href, chipx, last, GREEN if ok else NAVY, '#E3F3E6' if ok else SKY)
S['F6-03-Echeancier'] = page('Échéancier', topbar('Scolarité 2026-2027', 'F3-02-Transactions.dc.html') + content(f'''
{hero(f'<p style="margin: 0; font-size: 14px; color: #C9D4F5">Payé sur le total</p><p style="margin: 0; font-size: 30px; line-height: 36px; font-weight: 700; font-variant-numeric: tabular-nums">150 000 <span style="font-size: 18px; color: #C9D4F5">/ 450 000 FCFA</span></p><div style="height: 8px; border-radius: 4px; background: rgba(255,255,255,.2); overflow: hidden"><div style="width: 33.3%; height: 8px; background: {YEL}"></div></div><p style="margin: 0; font-size: 13px; color: #E6ECFB">Restant : 300 000 FCFA</p>', gap=8)}
{group(sched(1,'Payée le 20 nov.',chip('Payée','green','check'),'150 000','F5-10-Payee.dc.html',ok=True) + sched(2,'Soumise le 8 janv.',chip('Programmée','grey'),'150 000','#') + sched(3,'15 avr.',chip('Programmée','grey'),'150 000','#',True))}
{small('Une échéance impayée après sa date est signalée « En retard ».')}''', gap=14))

S['F6-04-Annuler'] = page('Annuler la demande', f'''<div style="flex-grow: 1; padding: 52px 20px 0; opacity: .5">{kv([('Loyer, novembre','85 000 FCFA')])}</div>''' + sheet_bg(f'''<div class="rise" style="background: #FFFFFF; border-radius: 28px 28px 0 0; padding: 12px 20px 34px; display: flex; flex-direction: column; gap: 16px">
<div style="align-self: center; width: 40px; height: 5px; border-radius: 3px; background: {FIELD}"></div>
<div style="align-self: center">{tile('warn', RED_T, '#FCE6E6', 64, 20, 30)}</div>
{h1('Annuler cette demande ?', 24, 30, center=True)}
{lead('Paul ne pourra plus la payer, et sa référence sera révoquée. Les pièces restent dans l’historique.', 15, center=True)}
{btn('Annuler la demande', 'F3-02-Transactions.dc.html', 'danger')}
{btn('Garder la demande', 'F6-01-Detail.dc.html', 'ghost', h=48)}
</div>'''))

# ---------- F7 : prestataire ----------
S['F7-01-Accueil-prestataire'] = page('Accueil prestataire', f'''
<div style="background: #FFFFFF; padding: 52px 20px 14px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0">{logo(140)}<div style="display: flex; gap: 10px">{roundbtn('bell', 'F3-03-Alertes.dc.html', 'Alertes', NAVY, SKY, False)}{avatar('CP', 44, NAVY, '#FFFFFF')}</div></div>''' + content(f'''
{hero(f'<div><p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 20px; font-weight: 700">Collège Les Palmiers</p><div style="margin-top: 6px; display: flex">{chip("Institution vérifiée N3", "green", "shieldok")}</div></div><div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px"><div style="background: rgba(255,255,255,.1); border-radius: 14px; padding: 12px"><p style="margin: 0; font-size: 26px; font-weight: 700">12</p><p style="margin: 2px 0 0; font-size: 13px; color: #C9D4F5">En attente de décision</p></div><div style="background: rgba(255,255,255,.1); border-radius: 14px; padding: 12px"><p style="margin: 0; font-size: 26px; font-weight: 700">38</p><p style="margin: 2px 0 0; font-size: 13px; color: #C9D4F5">Payées ce mois</p></div></div>{btn("Nouvelle demande", "F7-02-Creer.dc.html", "yellow", "docadd", 48)}', gap=14)}
{h2('Dernières demandes', link('Voir tout', 'F3-02-Transactions.dc.html'))}
{group(item('school','Scolarité, Junior Ndongo','Payeur : Samuel Etoga',amount('150 000'),'#',chip('Payée','green','check')) + item('school','Scolarité, Inès Fotso','Payeur : Marc Fotso',amount('150 000'),'#',chip('En cours de vérification','blue'),True))}''', gap=14, pad='14px 20px 0') + nav('Accueil'))

S['F7-02-Creer'] = page('Prestataire : nouvelle demande', topbar('Nouvelle demande', 'F7-01-Accueil-prestataire.dc.html') + content(f'''
{field('Élève ou bénéficiaire', 'el', 'Inès Fotso')}
{field('Objet', 'ob', 'Frais d’examen, BEPC 2027')}
{field('Montant (FCFA)', 'mo', '35 000')}
{field('Téléphone du payeur', 'tl', '514 555 01 23', typ='tel', prefix='+1')}
{group(upload('Facture BEPC.pdf', 'Justificatif', 'ok').replace('border-bottom: 1px solid #EDF0F6; ', ''))}''', gap=12) + footer(btn('Envoyer la demande', 'F7-03-Envoyee.dc.html', icon='arrow')))

S['F7-03-Envoyee'] = success_screen('Demande envoyée à Marc Fotso', 'Il la verra dans son application, avec votre identité vérifiée et la facture. Vous serez prévenu de sa décision.', '', btn('Revenir à l’accueil', 'F7-01-Accueil-prestataire.dc.html'))

# ---------- F8 : contestation ----------
S['F8-01-Ouvrir'] = page('Contester une demande', topbar('Contester la demande', 'F5-02-Verification.dc.html') + content(f'''
{card(f'<div style="display: flex; align-items: center; gap: 12px">{tile("school")}<p style="margin: 0; font-size: 14px; font-weight: 600">Scolarité, échéance 1 sur 3, 150 000 FCFA</p></div>', pad='12px 14px', bg=SKY, border=False)}
{radio_cards('motif', [('Prestation non réalisée',''),('Montant incorrect',''),('Faux justificatif',''),('Je ne reconnais pas le demandeur',''),('Autre motif','')], 2).replace('padding: 14px 16px', 'padding: 11px 14px')}
{textarea('Expliquez', 'ex', 'Décrivez ce qui ne va pas').replace('height: 112px', 'height: 88px')}
{small('Avant paiement, la demande est suspendue pendant l’examen. Un paiement déjà exécuté n’est jamais annulé automatiquement.')}''', gap=10) + footer(btn('Ouvrir la contestation', 'F8-02-Suivi.dc.html', icon='flag'), pad='10px 20px 30px'))

S['F8-02-Suivi'] = page('Suivi de contestation', topbar('Contestation', 'F3-02-Transactions.dc.html', right=chip('En médiation','yellow')) + content(f'''
{hero(f'<p style="margin: 0; font-size: 14px; color: #C9D4F5">Motif</p><p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 22px; font-weight: 700">Faux justificatif</p><p style="margin: 0; font-size: 14px; color: #E6ECFB">Scolarité, échéance 1 sur 3 · 150 000 FCFA</p>', gap=6)}
{card(timeline([('Ouverte par vous','20 nov.','done'),('Réponse d’Awa Ndongo','21 nov.','done'),('Examen par un médiateur DiasPayQR','En cours','now'),('Décision','','todo')]), pad='14px 16px')}
{callout('Awa : « L’attestation vient du secrétariat, voici leur numéro. »', 'chat')}''', gap=12) + footer(btn('Ajouter une pièce', 'F8-02-Suivi.dc.html', 'secondary', 'docadd') + btn('Voir l’exemple de décision', 'F8-03-Decision.dc.html', 'ghost', h=40), pad='10px 20px 28px'))

S['F8-03-Decision'] = page('Décision de contestation', topbar('Contestation', 'F3-02-Transactions.dc.html', right=chip('Résolue','green','check')) + content(f'''
{card(f'<div style="display: flex; align-items: center; gap: 12px">{tile("shieldok", GREEN, "#E3F3E6", 44)}<p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 17px; font-weight: 700; color: {NAVY}">Décision du médiateur</p></div><p style="margin: 0; font-size: 15px; line-height: 22px"><strong>Faux justificatif</strong> : l’attestation est authentique, confirmée par l’établissement. Aucune action ; la demande reprend.</p>')}
{card(timeline([('Ouverte','20 nov.','done'),('Réponse du demandeur','21 nov.','done'),('Examen','22 nov.','done'),('Décision motivée','23 nov.','ok')]), pad='14px 16px')}''', gap=14) + footer(btn('Revenir à la demande', 'F5-02-Verification.dc.html')))

# ---------- F9 : commerçant ----------
def qr_svg(size=200, seed=7):
    random.seed(seed); n = 25; c = size / n; r = ''
    def finder(x, y):
        return f'<rect x="{x*c}" y="{y*c}" width="{7*c}" height="{7*c}" fill="{NAVY}"/><rect x="{(x+1)*c}" y="{(y+1)*c}" width="{5*c}" height="{5*c}" fill="#FFFFFF"/><rect x="{(x+2)*c}" y="{(y+2)*c}" width="{3*c}" height="{3*c}" fill="{NAVY}"/>'
    for i in range(n):
        for j in range(n):
            if (i < 8 and j < 8) or (i < 8 and j > 16) or (i > 16 and j < 8): continue
            if 10 <= i <= 14 and 10 <= j <= 14: continue
            if random.random() < 0.48: r += f'<rect x="{j*c:.1f}" y="{i*c:.1f}" width="{c:.1f}" height="{c:.1f}" fill="{NAVY}"/>'
    return f'<svg width="{size}" height="{size}" viewBox="0 0 {size} {size}" role="img" aria-label="QR de présentation, usage unique">{r}{finder(0,0)}{finder(18,0)}{finder(0,18)}<rect x="{10*c}" y="{10*c}" width="{5*c}" height="{5*c}" rx="6" fill="#FFFFFF"/></svg>'

S['F9-01-Vente'] = page('Commerçant : nouvelle vente', topbar('Nouvelle vente', 'F3-01-Accueil.dc.html') + content(f'''
{card(f'<div style="display: flex; align-items: center; gap: 12px">{avatar("PL", 44, NAVY, "#FFFFFF")}<div style="flex-grow: 1"><p style="margin: 0; font-size: 15px; font-weight: 700">Pharmacie du Littoral</p><div style="margin-top: 4px">{chip("Commerçant vérifié N2", "green", "shieldok")}</div></div></div>', pad='14px 16px')}
<div style="display: flex; flex-direction: column; gap: 6px"><label for="mv" style="font-size: 14px; font-weight: 600">Montant (FCFA)</label><input id="mv" inputmode="numeric" value="25 000" style="height: 76px; box-sizing: border-box; border: 2px solid {NAVY}; border-radius: 20px; padding: 0 18px; font-family: Inter, sans-serif; font-size: 34px; font-weight: 700; color: {NAVY}; background: #FFFFFF; font-variant-numeric: tabular-nums"></div>
{field('Détail', 'dv', 'Ordonnance du 20 nov., 3 produits')}
{callout('Le client verra votre nom et ce montant avant de décider. Le QR ne vaut jamais paiement.', 'info')}''', gap=14) + footer(btn('Afficher le QR', 'F9-02-QR.dc.html', icon='qr')))

S['F9-02-QR'] = page('QR de présentation', f'''
<div style="padding: 52px 20px 10px; display: flex; align-items: center; gap: 12px; flex-shrink: 0">{roundbtn('back', 'F9-01-Vente.dc.html', 'Retour', '#FFFFFF', 'rgba(255,255,255,.12)', False)}<p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 17px; font-weight: 600; color: #FFFFFF">Montrez ce QR au client</p></div>
<div class="rise" style="flex-grow: 1; padding: 12px 24px 0; display: flex; flex-direction: column; align-items: center; gap: 18px">
<div style="background: #FFFFFF; border-radius: 28px; padding: 22px; display: flex; flex-direction: column; align-items: center; gap: 14px; box-shadow: 0 12px 32px rgba(0,0,0,.25)">
{qr_svg(220)}
<div style="text-align: center"><p style="margin: 0; font-size: 30px; font-weight: 700; color: {NAVY}; font-variant-numeric: tabular-nums">25 000 FCFA</p><p style="margin: 2px 0 0; font-size: 14px; color: {TXT2}">Pharmacie du Littoral</p></div>
</div>
<div style="display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 18px; background: rgba(255,255,255,.12)"><div class="spin" style="width: 14px; height: 14px; box-sizing: border-box; border-radius: 7px; border: 2px solid rgba(255,255,255,.3); border-top-color: {YEL}"></div><p style="margin: 0; font-size: 13px; font-weight: 600; color: #FFFFFF">Renouvelé dans 12 s, usage unique</p></div>
<p style="margin: 0; font-size: 14px; line-height: 20px; color: #C9D4F5; text-align: center">Ce QR ne contient aucun lien. Il ne s’ouvre que dans l’application DiasPayQR du client.</p>
</div>
<div style="flex-shrink: 0">{tricolor(5)}</div>''', bg=NAVY)

S['F9-02b-Scanner'] = page('Scanner un QR', f'''
<div style="position: absolute; inset: 0; background: #0B1225"></div>
<div style="position: relative; padding: 52px 20px 10px; display: flex; align-items: center; gap: 12px; flex-shrink: 0">{roundbtn('close', 'F3-01-Accueil.dc.html', 'Fermer', '#FFFFFF', 'rgba(255,255,255,.12)', False)}<p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 17px; font-weight: 600; color: #FFFFFF">Scanner un QR</p></div>
<div style="position: relative; flex-grow: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 0 32px">
<a href="F9-03-Client.dc.html" aria-label="Simuler : QR DiasPayQR détecté ouvre la vente" style="position: relative; width: 250px; height: 250px; display: block">
<span style="position: absolute; left: 0; top: 0; width: 48px; height: 48px; border-left: 5px solid {YEL}; border-top: 5px solid {YEL}; border-top-left-radius: 24px"></span>
<span style="position: absolute; right: 0; top: 0; width: 48px; height: 48px; border-right: 5px solid {YEL}; border-top: 5px solid {YEL}; border-top-right-radius: 24px"></span>
<span style="position: absolute; left: 0; bottom: 0; width: 48px; height: 48px; border-left: 5px solid {YEL}; border-bottom: 5px solid {YEL}; border-bottom-left-radius: 24px"></span>
<span style="position: absolute; right: 0; bottom: 0; width: 48px; height: 48px; border-right: 5px solid {YEL}; border-bottom: 5px solid {YEL}; border-bottom-right-radius: 24px"></span>
<span class="pulse" style="position: absolute; left: 24px; right: 24px; top: 124px; height: 2px; background: {YEL}"></span></a>
<p style="margin: 0; font-size: 17px; font-weight: 600; color: #FFFFFF; text-align: center">Visez le QR affiché sur l’écran du commerçant</p>
</div>
<div style="position: relative; padding: 0 20px 34px; flex-shrink: 0"><div style="background: rgba(255,255,255,.1); border-radius: 18px; padding: 14px 16px; display: flex; gap: 12px; align-items: center">{ic('shield', YEL, 22)}<p style="margin: 0; font-size: 13px; line-height: 19px; color: #E6ECFB">Seuls les QR DiasPayQR sont reconnus. Scanner ne déclenche jamais de paiement : vous verrez d’abord le commerçant et le montant.</p></div></div>''', bg='#0B1225')

S['F9-03-Client'] = page('Client : paiement en magasin', topbar('Paiement en magasin', 'F3-01-Accueil.dc.html') + content(f'''
{hero(f'<div style="display: flex; align-items: center; gap: 12px">{avatar("PD", 44, "#FFFFFF", NAVY)}<div style="flex-grow: 1"><p style="margin: 0; font-size: 15px; font-weight: 700">Pharmacie du Littoral</p><p style="margin: 2px 0 0; font-size: 13px; color: #C9D4F5">Douala, commerçant</p></div>{chip("Identité vérifiée", "green", "shieldok")}</div><div><p style="margin: 0; font-size: 34px; line-height: 40px; font-weight: 700; font-variant-numeric: tabular-nums">25 000 FCFA</p><p style="margin: 2px 0 0; font-size: 14px; color: #C9D4F5">Ordonnance du 20 nov., 3 produits</p></div>', gap=14)}
{kv([('Payé à','Pharmacie du Littoral'),('Moyen','Mobile Money (MTN)')])}
{callout('Vérifiez le nom et le montant : ils viennent du serveur DiasPayQR, pas du QR.', 'shieldok')}''', gap=12) + footer(btn('Payer 25 000 FCFA', 'F9-04-Confirmation.dc.html', icon='face') + btn('Annuler', 'F3-01-Accueil.dc.html', 'ghost', h=44)))

S['F9-04-Confirmation'] = success_screen('Vente payée', 'Payée à 10:42, reçu envoyé au client.', f'<p style="margin: 0; font-size: 34px; font-weight: 700; color: {NAVY}; font-variant-numeric: tabular-nums">25 000 FCFA</p>', btn('Nouvelle vente', 'F9-01-Vente.dc.html'))

# ---------- F10 : témoins ----------
S['F10-01-Designer'] = page('Désigner un témoin', topbar('Ajouter un témoin', 'F5-02-Verification.dc.html') + content(f'''
{callout('Un témoin confirme ce qu’il a constaté sur place. C’est une déclaration, jamais une certification.', 'people')}
{field('Téléphone du témoin', 'tt', '6 99 45 67 01', typ='tel', prefix='+237')}
{field('Ce qu’il doit confirmer', 'cf', 'Inscription de Junior au Collège Les Palmiers')}
<div style="background: #FFFFFF; border: 1px solid {BORDER}; border-radius: 18px; overflow: hidden">{toggle_row('Attendre sa déclaration avant de pouvoir payer', 'Le paiement attendra sa déclaration.', True, True, 'att')}</div>
{small('Il devra être identifié et accepter ce rôle. Une personne liée au demandeur peut être signalée.')}''', gap=12) + footer(btn('Inviter le témoin', 'F10-02-Invitation.dc.html', icon='people')))

def check(t, on=True):
    return f'<label style="display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: 16px; background: #FFFFFF; border: 1px solid {BORDER}; font-size: 14px; line-height: 20px"><input type="checkbox"{" checked" if on else ""} style="width: 22px; height: 22px; margin: 0; accent-color: {NAVY}; flex-shrink: 0"><span>{t}</span></label>'

S['F10-02-Invitation'] = page('Invitation de témoin', topbar('Invitation', 'F3-03-Alertes.dc.html') + content(f'''
{hero(f'<div style="display: flex; align-items: center; gap: 12px">{avatar("SE", 44, "#FFFFFF", NAVY)}<div style="flex-grow: 1"><p style="margin: 0; font-size: 15px; font-weight: 700">Samuel Etoga</p><p style="margin: 2px 0 0; font-size: 13px; color: #C9D4F5">vous demande d’être témoin</p></div>{chip("Identité vérifiée", "green", "shieldok")}</div>', gap=10)}
{kv([('Demande','Scolarité, 150 000 FCFA'),('À confirmer','Inscription de Junior au Collège Les Palmiers')])}
{check('Je n’ai aucun lien d’intérêt avec le demandeur ni avec l’établissement.')}
{check('Je comprends que ma déclaration n’est pas une certification officielle.')}''', gap=12) + footer(btn('Accepter et déclarer', 'F10-03-Declaration.dc.html') + btn('Refuser l’invitation', 'F3-03-Alertes.dc.html', 'ghost', h=44)))

S['F10-03-Declaration'] = page('Déclaration du témoin', topbar('Votre déclaration', 'F10-02-Invitation.dc.html') + content(f'''
{card(f'<div style="display: flex; align-items: center; gap: 12px">{tile("school")}<p style="margin: 0; font-size: 14px; font-weight: 600">Inscription de Junior au Collège Les Palmiers</p></div>', pad='12px 14px', bg=SKY, border=False)}
{radio_cards('decl', [('Je confirme',''),('Je confirme en partie',''),('Je signale une anomalie',''),('Je ne peux pas confirmer','')], 0).replace('padding: 14px 16px', 'padding: 11px 14px')}
{textarea('Ce que j’ai constaté', 'cs', 'Décrivez').replace('height: 112px', 'height: 92px')}
{group(item('camera','Joindre une photo ou un document','Facultatif','', '#', '', True))}''', gap=10) + footer(btn('Envoyer ma déclaration', 'F10-04-Vue-payeur.dc.html'), pad='10px 20px 30px'))

S['F10-04-Vue-payeur'] = page('Vue payeur avec témoin', topbar('Demande de paiement', 'F3-01-Accueil.dc.html') + content(f'''
{hero(f'<p style="margin: 0; font-size: 32px; line-height: 38px; font-weight: 700; font-variant-numeric: tabular-nums">150 000 FCFA</p><p style="margin: 0; font-size: 14px; color: #C9D4F5">Scolarité, échéance 1 sur 3</p>', gap=4)}
{h2('Déclarations de témoins')}
{card(f'<div style="display: flex; align-items: center; gap: 12px">{avatar("PN", 44)}<div style="flex-grow: 1"><p style="margin: 0; font-size: 15px; font-weight: 700">Paul Ngono</p><p style="margin: 2px 0 0; font-size: 13px; color: {TXT2}">Témoin, identité vérifiée</p></div>{chip("Confirme", "green", "check")}</div><p style="margin: 0; font-size: 15px; line-height: 22px">« Je me suis rendu au secrétariat le 21 nov. ; l’inscription est enregistrée. »</p>')}
{callout('Déclaration d’un témoin, pas une certification officielle.', 'info', 'yellow')}''', gap=12) + footer(btn('Accepter et payer', 'F5-07-Devis.dc.html')))

for k, v in S.items():
    (OUT/f'{k}.dc.html').write_text(v)
print(len(S), 'écrans')

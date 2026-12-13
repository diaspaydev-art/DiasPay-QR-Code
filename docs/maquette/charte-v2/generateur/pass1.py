import sys, re, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from ui import *
OUT = pathlib.Path(sys.argv[1])
S = {}

# ---------- F1 : démarrage et connexion ----------
S['F1-01-Lancement'] = page('Lancement', f'''
<div class="rise" style="flex-grow: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; padding: 0 32px">
{logo(280)}
<p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-style: italic; font-size: 17px; line-height: 24px; font-weight: 700; color: {NAVY}; text-align: center">Le paiement avec preuves pour la diaspora et leurs familles</p>
{tricolor(4, 120)}
</div>
<div style="padding: 0 24px 34px; display: flex; flex-direction: column; gap: 14px; align-items: center">
<div role="radiogroup" aria-label="Langue" style="display: flex; gap: 4px; padding: 4px; border-radius: 22px; background: {SKY}">
<button type="button" role="radio" aria-checked="true" style="height: 36px; padding: 0 16px; border: none; border-radius: 18px; background: {NAVY}; color: #FFFFFF; font-family: Inter, sans-serif; font-size: 14px; font-weight: 600">Français</button>
<button type="button" role="radio" aria-checked="false" style="height: 36px; padding: 0 16px; border: none; border-radius: 18px; background: transparent; color: {NAVY}; font-family: Inter, sans-serif; font-size: 14px; font-weight: 600">English</button>
</div>
<div style="align-self: stretch">{btn('Commencer', 'F1-02-Presentation.dc.html')}</div>
<p style="margin: 0; font-size: 13px; color: {TXT2}">Une solution de <span style="font-weight: 700; color: {NAVY}">COFIDIAS</span></p>
</div>''', bg='#FFFFFF')

def onboard(n, title, text, visual, nxt):
    dots = ''.join(f'<span style="width: {22 if i==n else 8}px; height: 8px; border-radius: 4px; background: {NAVY if i==n else FIELD}"></span>' for i in range(3))
    return page(title, f'''
<div style="padding: 52px 20px 0; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0">{logo(118)}<a href="F1-05-Connexion.dc.html" class="btn" style="height: 44px; display: flex; align-items: center; padding: 0 6px; font-size: 15px; font-weight: 600; color: {TXT2}; text-decoration: none">Passer</a></div>
<div class="rise" style="flex-grow: 1; min-height: 0; padding: 20px 24px 0; display: flex; flex-direction: column; gap: 22px">
<div style="height: 340px; border-radius: 28px; background: {SKY}; position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center">{visual}<div style="position: absolute; left: 0; right: 0; bottom: 0">{tricolor(5)}</div></div>
<div style="display: flex; gap: 6px">{dots}</div>
{h1(title, 26, 33)}
{lead(text, 16)}
</div>
{footer(btn('Continuer' if n < 2 else 'Créer mon compte ou me connecter', nxt, icon=None))}''', bg='#FFFFFF')

def minicard(inner, w=262, extra=''):
    return f'<div style="width: {w}px; background: #FFFFFF; border-radius: 18px; box-shadow: 0 8px 24px rgba(11,26,99,0.14); padding: 14px 16px; display: flex; flex-direction: column; gap: 10px{extra}">{inner}</div>'

v1 = minicard(f'''<div style="display: flex; align-items: center; gap: 10px">{tile('school')}<div style="flex-grow: 1"><p style="margin: 0; font-size: 14px; font-weight: 700">Scolarité, 2e trimestre</p><p style="margin: 2px 0 0; font-size: 12px; color: {TXT2}">Collège Les Palmiers</p></div></div>
<p style="margin: 0; font-size: 22px; font-weight: 700; color: {NAVY}; font-variant-numeric: tabular-nums">150 000 FCFA</p>
<div style="display: flex; flex-direction: column; gap: 6px">
<div style="display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; background: {BG}">{ic('docok', GREEN, 18)}<span style="font-size: 13px; font-weight: 600">Attestation d’inscription</span></div>
<div style="display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; background: {BG}">{ic('docok', GREEN, 18)}<span style="font-size: 13px; font-weight: 600">Facture de l’établissement</span></div>
</div>''')
v2 = minicard(f'''<p style="margin: 0; font-size: 12px; font-weight: 600; color: {TXT2}">Votre décision</p>
<div style="display: flex; align-items: center; justify-content: center; height: 40px; border-radius: 20px; background: {NAVY}; color: #FFFFFF; font-size: 14px; font-weight: 600">Accepter et payer</div>
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px">
<span style="height: 34px; border-radius: 17px; border: 1.5px solid {NAVY}; color: {NAVY}; font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: center">Question</span>
<span style="height: 34px; border-radius: 17px; border: 1.5px solid {NAVY}; color: {NAVY}; font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: center">Contester</span>
<span style="height: 34px; border-radius: 17px; border: 1.5px solid {FIELD}; color: {RED_T}; font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: center">Refuser</span>
</div>''', 250)
v3 = f'''<div style="display: flex; flex-direction: column; align-items: center; gap: 14px">
<div style="display: flex; align-items: center; gap: 10px">{tile('user', NAVY, '#FFFFFF', 56, 18, 26)}{ic('arrow', NAVY, 26)}{tile('bank', NAVY, '#FFFFFF', 56, 18, 26)}{ic('arrow', NAVY, 26)}{tile('school', GREEN, '#FFFFFF', 56, 18, 26)}</div>
{minicard(f'<div style="display: flex; align-items: center; gap: 10px"><div style="width: 36px; height: 36px; border-radius: 18px; background: {GREEN}; display: flex; align-items: center; justify-content: center">{ic("check", "#FFFFFF", 18, 2.6)}</div><div><p style="margin: 0; font-size: 14px; font-weight: 700">Paiement confirmé</p><p style="margin: 2px 0 0; font-size: 12px; color: {TXT2}">Reçu disponible dans l’application</p></div></div>', 240)}
</div>'''
S['F1-02-Presentation'] = onboard(0, 'Vous savez pour quoi vous payez', 'Une demande de paiement précise l’objet, le montant et le bénéficiaire, avec les factures ou attestations jointes.', v1, 'F1-03-Presentation-2.dc.html')
S['F1-03-Presentation-2'] = onboard(1, 'Vous décidez, toujours', 'Accepter et payer, demander des informations, contester ou refuser : rien ne part sans votre accord.', v2, 'F1-04-Presentation-3.dc.html')
S['F1-04-Presentation-3'] = onboard(2, 'Le paiement va au bon endroit', 'Le partenaire de paiement règle directement l’établissement ou le prestataire, et vous recevez un reçu.', v3, 'F1-05-Connexion.dc.html')

# F1-05 : reprend la planche I2 validée, avec les liens du parcours
i2 = (OUT/'I2-Connexion.dc.html').read_text()
i2 = i2.replace('<title>Connexion v2</title>', '<title>Connexion</title>')
i2 = i2.replace('href="F1-05-Connexion.dc.html" class="btn" style="display: flex; align-items: center; justify-content: center; gap: 10px; height: 54px; border-radius: 27px; background: #0B1A63', 'href="F1-06-Email.dc.html" class="btn" style="display: flex; align-items: center; justify-content: center; gap: 10px; height: 54px; border-radius: 27px; background: #0B1A63')
i2 = i2.replace('<a href="F1-09-Telephone.dc.html" class="btn" style="display: flex; align-items: center; justify-content: center; gap: 10px; height: 54px', '<a href="F1-06-Email.dc.html" class="btn" style="display: flex; align-items: center; justify-content: center; gap: 10px; height: 54px')
S['F1-05-Connexion'] = i2

S['F1-06-Email'] = page('Compte par e-mail', topbar('E-mail', 'F1-05-Connexion.dc.html') + content(f'''
{h1('Créez votre compte', 26, 32)}
<div role="tablist" aria-label="Mode" style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; background: {SKY}; border-radius: 24px; padding: 4px">
<button type="button" role="tab" aria-selected="false" style="height: 42px; border: none; border-radius: 21px; background: transparent; font-family: Inter, sans-serif; font-size: 15px; font-weight: 600; color: {NAVY}">Se connecter</button>
<button type="button" role="tab" aria-selected="true" style="height: 42px; border: none; border-radius: 21px; background: {NAVY}; font-family: Inter, sans-serif; font-size: 15px; font-weight: 600; color: #FFFFFF">Créer un compte</button>
</div>
{field('Adresse e-mail', 'mail', 'awa.ndongo@exemple.com', typ='email')}
{field('Mot de passe', 'pwd', 'motdepasse10', typ='password', extra_right=f'<button type="button" aria-label="Afficher le mot de passe" style="width: 48px; height: 48px; border: none; background: transparent; display: flex; align-items: center; justify-content: center">{ic("eye", TXT2, 20)}</button>')}
<div style="display: flex; align-items: center; gap: 8px">{ic('check', GREEN, 16, 2.4)}<p style="margin: 0; font-size: 13px; color: {GREEN}; font-weight: 600">Longueur suffisante</p></div>
{link('Mot de passe oublié ?', 'F1-08-Mot-de-passe-oublie.dc.html', '; align-self: flex-start; padding: 8px 0')}''') + footer(btn('Créer mon compte', 'F1-07-Code-email.dc.html')))

S['F1-07-Code-email'] = page('Code de vérification de l’e-mail', topbar('Vérification', 'F1-06-Email.dc.html') + content(f'''
{tile('mail', NAVY, SKY, 64, 20, 30)}
{h1('Vérifiez votre e-mail', 26, 32)}
{lead('Saisissez le code à 6 chiffres envoyé à <strong style="color: #141B33">awa.ndongo@exemple.com</strong>.')}
{otp('48')}
<p style="margin: 0; font-size: 14px; color: {TXT2}">Renvoyer le code dans <strong style="color: {NAVY}">0:45</strong></p>
{callout('Notre e-mail contient seulement un code, jamais de lien. Ne le saisissez que dans l’application DiasPayQR.', 'shield')}''') + footer(btn('Valider', 'F1-09-Telephone.dc.html')))

S['F1-08-Mot-de-passe-oublie'] = page('Mot de passe oublié', topbar('Mot de passe oublié', 'F1-06-Email.dc.html') + content(f'''
{tile('lock', NAVY, SKY, 64, 20, 30)}
{h1('Retrouvez l’accès à votre compte', 26, 32)}
{lead('Indiquez l’adresse de votre compte. Vous recevrez un code pour choisir un nouveau mot de passe.')}
{field('Adresse e-mail', 'mail2', ph='nom@exemple.com', typ='email')}
{small('Par sécurité, le même message s’affiche que l’adresse ait un compte ou non.')}''') + footer(btn('Recevoir un code', 'F1-07-Code-email.dc.html')))

S['F1-09-Telephone'] = page('Ajouter votre numéro de téléphone', topbar('Votre téléphone', 'F1-05-Connexion.dc.html', step='Étape 1 sur 3') + progress(1,3) + content(f'''
{h1('Ajoutez votre numéro de téléphone', 26, 32)}
{lead('Vos proches vous adressent leurs demandes par votre numéro, et c’est lui qui permet de vous reconnaître de façon sûre.')}
{field('Numéro de téléphone', 'tel', ph='6 77 12 34 56', typ='tel', prefix='+237')}
{callout('Un code vous sera envoyé par SMS. Une fois vérifié, ce numéro ne pourra être changé qu’avec une nouvelle vérification.', 'phone')}''', pad='16px 20px 0') + footer(btn('Recevoir le code', 'F1-10-Code-SMS.dc.html')))

S['F1-10-Code-SMS'] = page('Code reçu par SMS', topbar('Code de vérification', 'F1-09-Telephone.dc.html', step='Étape 1 sur 3') + progress(1,3) + content(f'''
{tile('phone', NAVY, SKY, 64, 20, 30)}
{h1('Saisissez le code reçu', 26, 32)}
{lead('Code envoyé par SMS au <strong style="color: #141B33">+237 6 77 12 34 56</strong>.')}
{otp('', focus=0)}
<div style="display: flex; justify-content: space-between; align-items: center"><p style="margin: 0; font-size: 14px; color: {TXT2}">Renvoyer dans <strong style="color: {NAVY}">0:45</strong></p>{link('Modifier le numéro', 'F1-09-Telephone.dc.html', '; padding: 12px 0')}</div>''', pad='16px 20px 0') + footer(btn('Valider', 'F1-11-Profil-initial.dc.html')))

S['F1-11-Profil-initial'] = page('Votre profil', topbar('Votre profil', 'F1-10-Code-SMS.dc.html', step='Étape 2 sur 3') + progress(2,3) + content(f'''
{h1('Comment vous appelez-vous ?', 26, 32)}
{field('Nom complet', 'nom', 'Awa Ndongo')}
{field('Pays de résidence', 'pays', 'Cameroun')}
<p style="margin: 4px 0 0; font-size: 14px; font-weight: 600">Vous utiliserez surtout DiasPayQR pour</p>
{radio_cards('usage', [('Payer des demandes', 'Pour les dépenses de vos proches'), ('Envoyer des demandes', 'Pour vos propres dépenses')], 1)}
{small('Simple préférence d’affichage : vous pourrez toujours faire les deux.')}''', gap=14, pad='16px 20px 0') + footer(btn('Continuer', 'F1-12-Biometrie.dc.html')))

S['F1-12-Biometrie'] = page('Biométrie', topbar('Sécurité', 'F1-11-Profil-initial.dc.html', step='Étape 3 sur 3') + progress(3,3) + content(f'''
<div style="height: 200px; border-radius: 28px; background: {SKY}; display: flex; align-items: center; justify-content: center">{tile('face', NAVY, '#FFFFFF', 104, 32, 56)}</div>
{h1('Confirmez vos paiements par votre visage ou votre empreinte', 24, 31)}
{lead('Chaque paiement sera validé par la biométrie de votre téléphone, ou à défaut par son code.')}
{callout('Sans verrouillage du téléphone, aucun paiement n’est possible.', 'lock', 'yellow')}''', pad='16px 20px 0') + footer(btn('Activer la biométrie', 'F1-13-Compte-pret.dc.html', icon='face') + btn('Utiliser le code du téléphone', 'F1-13-Compte-pret.dc.html', 'ghost', h=48)))

S['F1-13-Compte-pret'] = page('Compte prêt', f'''
<div class="rise" style="flex-grow: 1; padding: 0 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px">
{status_mark('success')}
{h1('Votre compte est prêt', 28, 34, center=True)}
{lead('Vous pouvez dès maintenant payer les demandes qui vous sont adressées. Pour envoyer les vôtres, vérifiez votre identité.', 16, center=True)}
{card(f'<div style="display: flex; align-items: center; gap: 12px">{tile("shieldok", GREEN, "#E3F3E6")}<div><p style="margin: 0; font-size: 15px; font-weight: 600">Téléphone vérifié</p><p style="margin: 2px 0 0; font-size: 13px; color: {TXT2}">Niveau N0 : payer les demandes reçues</p></div></div>', extra='; align-self: stretch')}
</div>''' + footer(btn('Aller à l’accueil', 'F3-01-Accueil.dc.html') + btn('Vérifier mon identité', 'F2-01-Niveaux.dc.html', 'secondary')), bg='#FFFFFF')

# ---------- F3 : navigation ----------
i3 = (OUT/'I3-Accueil.dc.html').read_text().replace('<title>Accueil payeur v2</title>', '<title>Accueil</title>').replace('href="I3-Accueil.dc.html"', 'href="F3-01-Accueil.dc.html"')
S['F3-01-Accueil'] = i3

def seg(opts, active):
    b = ''.join(f'<button type="button" role="tab" aria-selected="{"true" if o==active else "false"}" style="height: 38px; padding: 0 16px; border: {"none" if o==active else "1px solid "+BORDER}; border-radius: 19px; background: {NAVY if o==active else "#FFFFFF"}; color: {"#FFFFFF" if o==active else NAVY}; font-family: Inter, sans-serif; font-size: 14px; font-weight: 600; white-space: nowrap">{o}</button>' for o in opts)
    return f'<div role="tablist" style="display: flex; gap: 8px">{b}</div>'

def tx(icon, title, sub, amt, chips, href, last=False):
    return item(icon, title, sub, amount(amt), href, chips, last)

S['F3-02-Transactions'] = page('Transactions', topbar('Transactions') + content(f'''
{seg(['Toutes','À payer','Envoyées'], 'Toutes')}
<p style="margin: 4px 0 0; font-size: 13px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: {TXT2}">À payer par vous</p>
{group(tx('school','Scolarité, échéance 1 sur 3','Demandée par Awa Ndongo','150 000',chip('À examiner','blue'),'F5-02-Verification.dc.html') + tx('cal','Scolarité, échéance 2 sur 3','Soumise le 8 janv.','150 000',chip('Programmée','grey'),'F6-03-Echeancier.dc.html', True))}
<p style="margin: 4px 0 0; font-size: 13px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: {TXT2}">Envoyées par vous</p>
{group(tx('house','Loyer, novembre','À Paul Ngono','85 000',chip('Informations demandées','yellow'),'F6-01-Detail.dc.html') + tx('house','Loyer, octobre','À Paul Ngono','85 000',chip('En retard','red','warn'),'F6-03-Echeancier.dc.html') + tx('health','Santé, devis','À Samuel Etoga','62 500',chip('Payée','green','check'),'F6-01-Detail.dc.html', True))}''', gap=12) + nav('Transactions'))

def alert(icon, title, sub, when, href, tone=NAVY, bg=SKY, new=False, last=False):
    dot = f'<span style="width: 10px; height: 10px; border-radius: 5px; background: {RED}; flex-shrink: 0" aria-label="Non lue"></span>' if new else ''
    return item(icon, title, sub, f'<p style="margin: 0; font-size: 12px; color: {TXT2}; white-space: nowrap">{when}</p>{dot}', href, '', last, tone, bg)

S['F3-03-Alertes'] = page('Alertes', topbar('Alertes', right=link('Tout marquer lu', 'F3-03-Alertes.dc.html', '; padding: 12px 0; font-size: 13px')) + content(f'''
{callout('Les SMS et e-mails de DiasPayQR ne contiennent jamais de lien, de nom ni de montant. Tout se passe ici.', 'shield')}
<p style="margin: 4px 0 0; font-size: 13px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: {TXT2}">Aujourd’hui</p>
{group(alert('doc','Nouvelle demande à examiner','Awa Ndongo, scolarité, 150 000 FCFA','9 h 12','F5-02-Verification.dc.html', new=True) + alert('check','Paiement confirmé','Santé, Clinique de l’Espoir','8 h 40','F5-10-Payee.dc.html', GREEN, '#E3F3E6', last=True))}
<p style="margin: 4px 0 0; font-size: 13px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: {TXT2}">Cette semaine</p>
{group(alert('chat','Informations demandées','Paul Ngono attend une précision sur le loyer','Lun.','F6-02-Repondre.dc.html', NAVY, '#FFF4C2') + alert('cal','Échéance programmée','Scolarité, échéance 2 sur 3, soumise le 8 janv.','Lun.','F6-03-Echeancier.dc.html', last=True))}''', gap=12) + nav('Alertes'))

S['F3-04-Alertes-vide'] = page('Alertes vides', topbar('Alertes') + f'''
<div class="rise" style="flex-grow: 1; padding: 0 32px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px">
<div style="width: 120px; height: 120px; border-radius: 60px; background: {SKY}; display: flex; align-items: center; justify-content: center">{ic('bell', NAVY, 52, 1.4)}</div>
{h1('Aucune alerte', 24, 30, center=True)}
{lead('Vous serez prévenu ici dès qu’une demande vous est adressée ou qu’un paiement change d’état.', 15, center=True)}
</div>''' + nav('Alertes'))

S['F3-05-Profil'] = page('Profil', topbar('Profil') + content(f'''
{hero(f'<div style="display: flex; align-items: center; gap: 14px">{avatar("SE", 56, "#FFFFFF", NAVY)}<div style="flex-grow: 1; min-width: 0"><p style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 20px; font-weight: 700">Samuel Etoga</p><p style="margin: 2px 0 0; font-size: 14px; color: #C9D4F5">France · +33 6 12 34 56 78</p></div></div><div style="display: flex">{chip("Identité vérifiée · N1", "green", "shieldok")}</div>')}
{group(item('shieldok','Niveau de vérification','Payer et demander en votre nom',chip('N1','navy'),'F2-01-Niveaux.dc.html') + item('user','Usage principal','Je paie surtout',ic('chev',TXT2,18),'F3-05-Profil.dc.html') + item('lock','Sécurité','Biométrie, alertes de connexion',ic('chev',TXT2,18),'F3-06-Securite.dc.html') + item('globe','Langue','Français',ic('chev',TXT2,18),'F3-05-Profil.dc.html', last=True))}
{group(item('logout','Se déconnecter','', '', 'F1-05-Connexion.dc.html', last=True, icolor=RED_T, ibg='#FCE6E6'))}''', gap=14) + nav('Profil'))

S['F3-06-Securite'] = page('Sécurité', topbar('Sécurité', 'F3-05-Profil.dc.html') + content(f'''
{group(toggle_row('Biométrie pour payer', 'Sinon, le code du téléphone est demandé.', True, fid='bio') + toggle_row('Alertes de connexion', 'Prévenu à chaque connexion depuis un nouvel appareil.', True, True, fid='alc'))}
{callout('Sans verrouillage du téléphone (biométrie ou code), aucun paiement n’est possible.', 'lock', 'yellow')}''', gap=14))

# ---------- F5 : payer une demande ----------
S['F5-01-Alerte'] = page('Nouvelle demande reçue', topbar('Alertes') + content(f'''
<div style="background: #FFFFFF; border: 1px solid {BORDER}; border-radius: 18px; padding: 14px 16px; display: flex; gap: 12px; align-items: flex-start">{tile('mail', TXT2, '#EDF0F6', 36, 10, 18)}<div><p style="margin: 0; font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: {TXT2}">SMS reçu</p><p style="margin: 4px 0 0; font-size: 14px; line-height: 20px">« Une nouvelle demande vous attend dans DiasPayQR. DiasPayQR n’envoie jamais de lien de paiement. »</p></div></div>
{group(alert('doc','Nouvelle demande à examiner','Awa Ndongo, scolarité, 150 000 FCFA','À l’instant','F5-02-Verification.dc.html', new=True, last=True))}
{callout('Ouvrez l’application par vous-même : la demande vous attend ici, jamais derrière un lien.', 'shield')}''', gap=14) + nav('Alertes'))

S['F5-02-Verification'] = page('Espace de vérification', topbar('Demande de paiement', 'F3-01-Accueil.dc.html', right=chip('À examiner','blue')) + content(f'''
{hero(f'<div style="display: flex; align-items: center; gap: 12px">{avatar("AN", 44, "#FFFFFF", NAVY)}<div style="flex-grow: 1"><p style="margin: 0; font-size: 15px; font-weight: 700">Awa Ndongo</p><p style="margin: 2px 0 0; font-size: 13px; color: #C9D4F5">Douala, demandeuse</p></div>{chip("Identité vérifiée", "green", "shieldok")}</div><div><p style="margin: 0; font-size: 34px; line-height: 40px; font-weight: 700; font-variant-numeric: tabular-nums">150 000 FCFA</p><p style="margin: 2px 0 0; font-size: 14px; color: #C9D4F5">Échéance 1 sur 3 · scolarité 2026-2027</p></div>', gap=14)}
{kv([('Bénéficiaire','Junior Ndongo, classe de 4e'),('Payé directement à','Collège Les Palmiers (N3)'),('Référence','7B31-9C02-…')])}
{group(item('doc','Attestation d’inscription','Déposée le 20 nov.',ic('chev',TXT2,18),'F5-03-Piece.dc.html', last=True))}
{link('Voir l’échéancier complet (3 échéances)', 'F6-03-Echeancier.dc.html')}''', gap=12) + footer(btn('Accepter et payer', 'F5-07-Devis.dc.html') + f'<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px"><a href="F5-04-Demander-infos.dc.html" class="btn" style="height: 44px; display: flex; align-items: center; justify-content: center; border-radius: 22px; border: 1.5px solid {NAVY}; font-size: 13px; font-weight: 600; color: {NAVY}; text-decoration: none">Question</a><a href="F8-01-Ouvrir.dc.html" class="btn" style="height: 44px; display: flex; align-items: center; justify-content: center; border-radius: 22px; border: 1.5px solid {NAVY}; font-size: 13px; font-weight: 600; color: {NAVY}; text-decoration: none">Contester</a><a href="F5-05-Rejeter.dc.html" class="btn" style="height: 44px; display: flex; align-items: center; justify-content: center; border-radius: 22px; border: 1.5px solid {FIELD}; font-size: 13px; font-weight: 600; color: {RED_T}; text-decoration: none">Refuser</a></div>', pad='12px 20px 30px', bg='#FFFFFF', border=True))

S['F5-03-Piece'] = page('Pièce consultée', topbar('Attestation d’inscription', 'F5-02-Verification.dc.html') + content(f'''
<div style="flex-grow: 1; min-height: 360px; border-radius: 20px; background: #FFFFFF; border: 1px solid {BORDER}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px">{tile('doc', NAVY, SKY, 72, 22, 34)}<p style="margin: 0; font-size: 13px; color: {TXT2}">Aperçu du document</p></div>
{kv([('Déposée par','Awa Ndongo, le 20 nov.'),('Empreinte','Unique : jamais utilisée ailleurs')])}
{small('Votre consultation est enregistrée dans l’historique de la demande.')}''', gap=12, pad='12px 20px 34px'))

S['F5-04-Demander-infos'] = page('Demander des informations', topbar('Poser une question', 'F5-02-Verification.dc.html') + content(f'''
{h1('Que voulez-vous savoir ?', 26, 32)}
{lead('Awa recevra votre question dans l’application. La demande reste en attente jusqu’à sa réponse.')}
<div style="display: flex; flex-wrap: wrap; gap: 8px"><span style="padding: 8px 12px; border-radius: 16px; background: #FFFFFF; border: 1px solid {BORDER}; font-size: 13px; font-weight: 600; color: {NAVY}">Un justificatif de plus</span><span style="padding: 8px 12px; border-radius: 16px; background: #FFFFFF; border: 1px solid {BORDER}; font-size: 13px; font-weight: 600; color: {NAVY}">Le détail du montant</span></div>
{textarea('Votre question', 'q1', 'Par exemple : pouvez-vous joindre le reçu de l’an dernier ?')}''', gap=14) + footer(btn('Envoyer la question', 'F3-01-Accueil.dc.html', icon='chat')))

S['F5-05-Rejeter'] = page('Refuser la demande', topbar('Refuser la demande', 'F5-02-Verification.dc.html') + content(f'''
{callout('Le refus est définitif pour cette demande. Awa en verra le motif.', 'warn', 'red')}
<p style="margin: 0; font-size: 14px; font-weight: 600">Motif</p>
{radio_cards('motif', [('Je ne reconnais pas cette demande',''),('Le montant ne correspond pas',''),('Les pièces sont insuffisantes',''),('Autre motif','')], 1)}
{textarea('Précision (facultative)', 'r1', 'Expliquez votre décision')}''', gap=12) + footer(btn('Refuser la demande', 'F3-01-Accueil.dc.html', 'danger')))

S['F5-06-Echeancier'] = page('Accepter l’échéancier', topbar('Échéancier proposé', 'F5-02-Verification.dc.html') + content(f'''
{h1('Acceptez-vous le principe de cet échéancier ?', 24, 31)}
{card(timeline([('Échéance 1 · 150 000 FCFA','Maintenant','now'),('Échéance 2 · 150 000 FCFA','15 janv.','todo'),('Échéance 3 · 150 000 FCFA','15 avr.','todo')]))}
{callout('Accepter le principe n’autorise aucun paiement à l’avance : chaque échéance vous sera présentée et attendra votre accord.', 'info')}''', gap=14) + footer(btn('Accepter le principe', 'F5-02-Verification.dc.html') + btn('Plus tard', 'F5-02-Verification.dc.html', 'ghost', h=48)))

def payopt(name, icon, t, s, on):
    bd = f'2px solid {NAVY}' if on else f'1px solid {BORDER}'
    ck = ' checked="checked"' if on else ''
    return f'<label style="display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: {bd}; border-radius: 16px; background: {SKY if on else "#FFFFFF"}">{tile(icon, NAVY, "#FFFFFF" if on else SKY, 40)}<span style="flex-grow: 1"><span style="display: block; font-size: 15px; font-weight: 600">{t}</span><span style="display: block; font-size: 13px; color: {TXT2}">{s}</span></span><input type="radio" name="moyen"{ck} style="width: 20px; height: 20px; accent-color: {NAVY}"></label>'

S['F5-07-Devis'] = page('Montant, frais et moyen de paiement', topbar('Payer l’échéance 1', 'F5-02-Verification.dc.html') + content(f'''
<div><p style="margin: 0; font-size: 34px; line-height: 40px; font-weight: 700; color: {NAVY}; font-variant-numeric: tabular-nums">150 000 FCFA</p><p style="margin: 2px 0 0; font-size: 14px; color: {TXT2}">Environ 228,67 € au taux du partenaire</p></div>
{kv([('Taux','1 € = 655,957 FCFA'),('Frais de service','[à fixer]'),('Frais du moyen de paiement','[à fixer]'),('Total débité','[à fixer]')])}
<div role="radiogroup" aria-label="Moyen de paiement" style="display: flex; flex-direction: column; gap: 8px">{payopt('m','card','Carte bancaire','Visa, Mastercard',True)}{payopt('m','bank','Compte bancaire à l’étranger','Virement',False)}{payopt('m','mobile','Mobile Money','MTN, Orange',False)}</div>
{small('Le devis est valable quelques minutes ; au-delà, il est recalculé.')}''', gap=12) + footer(btn('Payer 150 000 FCFA', 'F5-08-Validation.dc.html', icon='lock'), bg='#FFFFFF', border=True))

S['F5-08-Validation'] = page('Validation du paiement', f'''
<div style="flex-grow: 1; padding: 52px 20px 0; filter: blur(1px); opacity: .6">{kv([('Montant','150 000 FCFA')])}</div>
''' + sheet_bg(f'''<div class="rise" style="background: #FFFFFF; border-radius: 28px 28px 0 0; padding: 12px 20px 34px; display: flex; flex-direction: column; gap: 16px">
<div style="align-self: center; width: 40px; height: 5px; border-radius: 3px; background: {FIELD}"></div>
<div style="align-self: center">{tile('face', NAVY, SKY, 72, 22, 36)}</div>
{h1('Confirmez le paiement', 24, 30, center=True)}
{kv([('Montant','150 000 FCFA'),('Payé à','Collège Les Palmiers'),('Pour','Junior Ndongo, échéance 1 sur 3')])}
{btn('Confirmer avec Face ID', 'F5-09-En-cours.dc.html', icon='face')}
{btn('Annuler', 'F5-07-Devis.dc.html', 'ghost', h=48)}
</div>'''))

S['F5-09-En-cours'] = page('Paiement en cours', topbar('Paiement', 'F3-01-Accueil.dc.html') + content(f'''
<div style="display: flex; flex-direction: column; align-items: center; gap: 18px; padding-top: 12px">
<div style="width: 96px; height: 96px; border-radius: 48px; background: {SKY}; display: flex; align-items: center; justify-content: center"><div class="spin" style="width: 60px; height: 60px; box-sizing: border-box; border-radius: 30px; border: 5px solid #D5E0FA; border-top-color: {NAVY}"></div></div>
{h1('Paiement en cours de confirmation', 24, 30, center=True)}
{lead('Le partenaire de paiement confirme l’opération. Vous pouvez quitter cet écran : vous serez prévenu.', 15, center=True)}
</div>
{card(timeline([('Accepté par vous','À l’instant','done'),('Confirmation du partenaire','Quelques secondes','now'),('Payée','','todo')]))}''', gap=18) + footer(btn('Revenir à l’accueil', 'F3-01-Accueil.dc.html', 'secondary') + btn('Voir la confirmation', 'F5-10-Payee.dc.html', 'ghost', h=44)))

S['F5-10-Payee'] = page('Reçu', topbar('Reçu', 'F3-01-Accueil.dc.html') + content(f'''
<div style="display: flex; flex-direction: column; align-items: center; gap: 10px; padding-top: 4px">
{status_mark('success')}
<p style="margin: 0; font-size: 32px; line-height: 38px; font-weight: 700; color: {NAVY}; font-variant-numeric: tabular-nums">150 000 FCFA</p>
{chip('Payée le 20 nov. à 10:12', 'green', 'check')}
</div>
{kv([('Payé à','Collège Les Palmiers'),('Demandé par','Awa Ndongo'),('Pour','Junior Ndongo, échéance 1 sur 3'),('Référence','7B31-9C02-44AF-1D8E-5A'),('Empreinte du reçu','a41f…9c2e')])}
{callout('Journal d’audit vérifié : l’historique de cette demande est complet et intact.', 'shieldok', 'green')}''', gap=14) + footer(btn('Partager le reçu (PDF)', 'F5-10-Payee.dc.html', 'secondary', icon='doc') + btn('Revenir à l’accueil', 'F3-01-Accueil.dc.html')))

for k, v in S.items():
    (OUT/f'{k}.dc.html').write_text(v)
print(len(S), 'écrans')

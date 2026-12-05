import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from ui import ic, tricolor, NAVY, BLUE, GREEN, YEL, RED, RED_T, TXT, TXT2, BORDER, BG, SKY, LOGO_INV
OUT = pathlib.Path(sys.argv[1])
S1, S2, S3, S4 = '#257DE0', '#F47230', '#00B894', '#F2A600'   # catégoriel validé (relief : libellés directs)
GOOD, CRIT, WARN_BG = '#047A1E', '#B00808', '#FFF4C2'

def fmt(n): return f'{n:,}'.replace(',', ' ')

# ---------------- coque du bureau (réutilisable par W-02 à W-06) ----------------
NAV = [('Pilotage', [('Tableau de bord', 'home', 'W-00-Tableau-de-bord.dc.html', None)]),
       ('Traitement', [('Revue de risque', 'shieldok', 'W-02-Revue.dc.html', '3'), ('Enrôlements', 'useradd', 'W-03-Enrolements.dc.html', '3'),
                       ('Litiges', 'flag', 'W-04-Litiges.dc.html', '2'), ('Signalements', 'warn', 'W-06-Signalements.dc.html', '2')]),
       ('Traçabilité', [('Journal d’audit', 'list', 'W-05-Journal.dc.html', None)])]
def sidebar(active):
    out = ''
    for sec, items in NAV:
        out += f'<p style="margin: 18px 12px 6px; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #8FA1D9">{sec}</p>'
        for name, icon, href, badge in items:
            on = name == active
            b = f'<span style="margin-left: auto; min-width: 22px; height: 22px; padding: 0 6px; box-sizing: border-box; border-radius: 11px; background: {YEL if on else "rgba(255,255,255,.14)"}; color: {NAVY if on else "#FFFFFF"}; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center">{badge}</span>' if badge else ''
            cur = ' aria-current="page"' if on else ''
            out += f'<a href="{href}"{cur} class="side-link" style="display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 12px; border-radius: 12px; background: {"#FFFFFF" if on else "transparent"}; color: {NAVY if on else "#E6ECFB"}; font-size: 14px; font-weight: {700 if on else 500}; text-decoration: none">{ic(icon, NAVY if on else "#C9D4F5", 20)}{name}{b}</a>'
    return f'''<aside class="side" style="width: 252px; flex-shrink: 0; background: {NAVY}; display: flex; flex-direction: column; padding: 22px 14px 18px; box-sizing: border-box; position: relative">
<div style="padding: 4px 8px 6px"><img src="{LOGO_INV}" alt="DiasPayQR" style="display: block; width: 170px; height: auto"></div>
<p style="margin: 2px 8px 0; font-size: 12px; font-weight: 600; color: #8FA1D9">Bureau de contrôle</p>
<nav aria-label="Bureau" style="display: flex; flex-direction: column; gap: 2px">{out}</nav>
<div style="margin-top: auto; padding: 12px; border-radius: 14px; background: rgba(255,255,255,.08); display: flex; align-items: center; gap: 10px">
<div style="width: 36px; height: 36px; border-radius: 18px; background: {YEL}; color: {NAVY}; font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0">MT</div>
<div style="flex-grow: 1; min-width: 0"><p style="margin: 0; font-size: 13px; font-weight: 700; color: #FFFFFF">M. Tchoua</p><p style="margin: 1px 0 0; font-size: 12px; color: #C9D4F5">Agent · médiation, revue</p></div>
<a href="W-01-Connexion.dc.html" aria-label="Se déconnecter" style="width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center">{ic('logout', '#C9D4F5', 18)}</a>
</div>
<div style="position: absolute; left: 0; right: 0; bottom: 0">{tricolor(4)}</div>
</aside>'''

def topbar(title, sub):
    return f'''<header style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 22px 32px 18px; background: #FFFFFF; border-bottom: 1px solid {BORDER}">
<div style="flex-grow: 1; min-width: 240px"><h1 style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 24px; line-height: 30px; font-weight: 700; color: {NAVY}">{title}</h1><p style="margin: 2px 0 0; font-size: 14px; color: {TXT2}">{sub}</p></div>
<label for="q" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Rechercher</label>
<div style="display: flex; align-items: center; gap: 8px; width: 340px; max-width: 100%; height: 44px; box-sizing: border-box; padding: 0 14px; border-radius: 22px; background: {BG}; border: 1px solid {BORDER}">{ic('eye', TXT2, 18)}<input id="q" placeholder="Dossier, référence, compte…" style="flex-grow: 1; min-width: 0; border: none; background: transparent; font-family: Inter, sans-serif; font-size: 14px; color: {TXT}; outline: none"></div>
<span style="display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 16px; background: {WARN_BG}; color: {NAVY}; font-size: 12px; font-weight: 700">{ic('warn', NAVY, 14, 2.2)}Bac à sable · partenaires simulés</span>
<button type="button" aria-label="Notifications, 4 nouvelles" style="position: relative; width: 44px; height: 44px; border: 1px solid {BORDER}; border-radius: 22px; background: #FFFFFF; display: flex; align-items: center; justify-content: center">{ic('bell', NAVY, 20)}<span style="position: absolute; top: 7px; right: 8px; width: 9px; height: 9px; border-radius: 5px; background: {RED}"></span></button>
</header>'''

def shell(title, page_title, sub, active, main, h=1600):
    return f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>{page_title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Poppins:wght@600;700&amp;display=swap">
<style>
body{{margin:0}}
a{{color:#0A47C4}}a:hover{{color:#0B1A63}}
.side-link{{transition:background-color 150ms}}
.side-link:hover{{background:rgba(255,255,255,.1)}}
.side-link[aria-current]:hover{{background:#FFFFFF}}
.kpi{{transition:transform 150ms cubic-bezier(.2,0,0,1),box-shadow 150ms}}
.kpi:hover{{transform:translateY(-2px);box-shadow:0 8px 20px rgba(11,26,99,.08)}}
.hit:hover .hl,.hit:focus .hl{{opacity:1}}
.hit:focus{{outline:none}}
.hit:focus-visible .hl{{opacity:1;stroke:#0B1A63;stroke-width:1}}
.seg:hover{{filter:brightness(1.08)}}
.row:hover{{background:#F6F8FC}}
a:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible{{outline:3px solid #8FB0F0;outline-offset:2px}}
@media (max-width: 960px){{.side{{display:none!important}}.g4{{grid-template-columns:repeat(2,minmax(0,1fr))!important}}.g2,.g3{{grid-template-columns:minmax(0,1fr)!important}}}}
@media (max-width: 560px){{.g4{{grid-template-columns:minmax(0,1fr)!important}}}}
</style>
</helmet>
<div style="min-height: {h}px; display: flex; background: {BG}; font-family: Inter, system-ui, sans-serif; color: {TXT}">
{sidebar(active)}
<div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column">
{topbar(title, sub)}
<main style="padding: 24px 32px 40px; display: flex; flex-direction: column; gap: 20px; max-width: 1360px; box-sizing: border-box; width: 100%">
{main}
</main>
</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1440,"height":{h}}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''

def panel(title, inner, right='', sub='', pad='20px'):
    s = f'<p style="margin: 2px 0 0; font-size: 13px; color: {TXT2}">{sub}</p>' if sub else ''
    return f'<section style="background: #FFFFFF; border: 1px solid {BORDER}; border-radius: 20px; padding: {pad}; display: flex; flex-direction: column; gap: 16px; min-width: 0"><div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px"><div><h2 style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 16px; font-weight: 700; color: {NAVY}">{title}</h2>{s}</div>{right}</div>{inner}</section>'

def chipx(t, bg, fg, icon=None):
    i = ic(icon, fg, 13, 2.4) if icon else ''
    return f'<span style="display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 10px; border-radius: 12px; background: {bg}; color: {fg}; font-size: 12px; font-weight: 700; white-space: nowrap">{i}{t}</span>'

# ---------------- données de démonstration (fictives, cohérentes entre elles) ----------------
DAYS = ['21 nov.','22 nov.','23 nov.','24 nov.','25 nov.','26 nov.','27 nov.','28 nov.','29 nov.','30 nov.','1 déc.','2 déc.','3 déc.','4 déc.']
DEM = [72,85,91,78,64,40,35,88,96,102,94,81,47,39]
PAY = [51,60,66,55,47,30,26,63,71,75,70,58,35,29]
d7, p7, d7p, p7p = sum(DEM[7:]), sum(PAY[7:]), sum(DEM[:7]), sum(PAY[:7])
MOD = [('Scolarité', 241, S1), ('Santé', 137, S2), ('Loyer', 104, S3), ('Commerce', 65, S4)]
assert sum(m[1] for m in MOD) == d7
RAILS = [('Carte bancaire', 214, 203), ('Mobile Money', 158, 146), ('Compte à l’étranger', 55, 52)]
att, ok = sum(r[1] for r in RAILS), sum(r[2] for r in RAILS)
assert ok == p7
DEC = [('Accepter et payer', 427), ('Demander des informations', 58), ('Rejeter', 21), ('Expirées sans décision', 12), ('Contester', 9)]

def spark(vals, color):
    w, h = 112, 34; mx = max(vals); mn = min(vals)
    pts = ' '.join(f'{i*w/(len(vals)-1):.1f},{h-3-(v-mn)/(mx-mn)*(h-6):.1f}' for i, v in enumerate(vals))
    return f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" aria-hidden="true"><polyline points="{pts}" fill="none" stroke="{color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'

def kpi(label, value, unit, delta, good, sparkv=None, note=''):
    arrow = 'M12 19V5M6 11l6-6 6 6' if delta.startswith('+') else 'M12 5v14M6 13l6 6 6-6'
    col = GOOD if good else CRIT
    d = f'<span style="display: inline-flex; align-items: center; gap: 3px; font-size: 13px; font-weight: 700; color: {col}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="{col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="{arrow}"/></svg>{delta}</span><span style="font-size: 12px; color: {TXT2}">vs 7 jours précédents</span>' if delta else f'<span style="font-size: 12px; color: {TXT2}">{note}</span>'
    sp = spark(sparkv, S1) if sparkv else ''
    return f'<div class="kpi" style="background: #FFFFFF; border: 1px solid {BORDER}; border-radius: 20px; padding: 18px 20px; display: flex; flex-direction: column; gap: 8px; min-width: 0"><p style="margin: 0; font-size: 13px; font-weight: 600; color: {TXT2}">{label}</p><div style="display: flex; align-items: flex-end; justify-content: space-between; gap: 8px"><p style="margin: 0; font-size: 30px; line-height: 34px; font-weight: 700; color: {TXT}; font-variant-numeric: tabular-nums; white-space: nowrap">{value}<span style="font-size: 15px; font-weight: 600; color: {TXT2}"> {unit}</span></p>{sp}</div><div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap">{d}</div></div>'

def volume_chart():
    W, H, L, B, T = 760, 260, 40, 28, 12
    pw, ph = W - L - 8, H - B - T
    mx = 120
    x = lambda i: L + pw * (i + 0.5) / len(DAYS)
    y = lambda v: T + ph * (1 - v / mx)
    grid = ''.join(f'<line x1="{L}" x2="{W-8}" y1="{y(v):.1f}" y2="{y(v):.1f}" stroke="#EDF0F6" stroke-width="1"/><text x="{L-8}" y="{y(v)+4:.1f}" text-anchor="end" font-size="11" fill="{TXT2}">{v}</text>' for v in (0, 40, 80, 120))
    def path(vals): return ' '.join(f'{"M" if i==0 else "L"}{x(i):.1f},{y(v):.1f}' for i, v in enumerate(vals))
    area = f'<path d="{path(DEM)} L{x(len(DEM)-1):.1f},{y(0):.1f} L{x(0):.1f},{y(0):.1f} Z" fill="{S1}" opacity=".08"/>'
    lines = f'<path d="{path(DEM)}" fill="none" stroke="{S1}" stroke-width="2" stroke-linejoin="round"/><path d="{path(PAY)}" fill="none" stroke="{S2}" stroke-width="2" stroke-linejoin="round"/>'
    hits = ''
    for i, dname in enumerate(DAYS):
        cx = x(i); bw = pw / len(DAYS)
        hits += f'<g class="hit" tabindex="0" role="img" aria-label="{dname} : {DEM[i]} demandes soumises, {PAY[i]} paiements confirmés"><title>{dname} — {DEM[i]} demandes soumises · {PAY[i]} paiements confirmés</title><rect x="{cx-bw/2:.1f}" y="{T}" width="{bw:.1f}" height="{ph}" fill="transparent"/><g class="hl" style="opacity: 0; transition: opacity 120ms"><line x1="{cx:.1f}" x2="{cx:.1f}" y1="{T}" y2="{y(0):.1f}" stroke="{NAVY}" stroke-width="1" stroke-dasharray="3 3"/><circle cx="{cx:.1f}" cy="{y(DEM[i]):.1f}" r="5" fill="{S1}" stroke="#FFFFFF" stroke-width="2"/><circle cx="{cx:.1f}" cy="{y(PAY[i]):.1f}" r="5" fill="{S2}" stroke="#FFFFFF" stroke-width="2"/><rect x="{min(max(cx-62, L), W-132):.1f}" y="{T}" width="124" height="44" rx="8" fill="{NAVY}"/><text x="{min(max(cx-62, L), W-132)+10:.1f}" y="{T+18}" font-size="12" font-weight="700" fill="#FFFFFF">{DEM[i]} demandes</text><text x="{min(max(cx-62, L), W-132)+10:.1f}" y="{T+35}" font-size="12" fill="#C9D4F5">{PAY[i]} paiements · {dname}</text></g></g>'
    xl = ''.join(f'<text x="{x(i):.1f}" y="{H-8}" text-anchor="middle" font-size="11" fill="{TXT2}">{d}</text>' for i, d in enumerate(DAYS) if i % 2 == 0)
    last = f'<text x="{x(13)+8:.1f}" y="{y(DEM[13])-8:.1f}" font-size="11" font-weight="700" fill="{TXT}" text-anchor="end">{DEM[13]}</text>'
    rows = ''.join(f'<tr><td style="padding: 6px 10px">{d}</td><td style="padding: 6px 10px; text-align: right">{a}</td><td style="padding: 6px 10px; text-align: right">{b}</td></tr>' for d, a, b in zip(DAYS, DEM, PAY))
    table = f'<details><summary style="cursor: pointer; font-size: 13px; font-weight: 600; color: {BLUE}">Voir les données en tableau</summary><div style="max-height: 220px; overflow: auto; margin-top: 8px"><table style="width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums"><thead><tr style="color: {TXT2}; text-align: left"><th style="padding: 6px 10px">Jour</th><th style="padding: 6px 10px; text-align: right">Demandes soumises</th><th style="padding: 6px 10px; text-align: right">Paiements confirmés</th></tr></thead><tbody>{rows}</tbody></table></div></details>'
    legend = f'<div style="display: flex; gap: 16px; font-size: 13px; color: {TXT}"><span style="display: inline-flex; align-items: center; gap: 6px"><span style="width: 16px; height: 2px; background: {S1}"></span>Demandes soumises</span><span style="display: inline-flex; align-items: center; gap: 6px"><span style="width: 16px; height: 2px; background: {S2}"></span>Paiements confirmés</span></div>'
    svg = f'<svg viewBox="0 0 {W} {H}" style="width: 100%; height: auto; display: block; font-family: Inter, sans-serif" role="group" aria-label="Demandes soumises et paiements confirmés par jour, 14 derniers jours">{grid}{area}{lines}{last}{xl}{hits}</svg>'
    return legend + svg + table

def modules():
    seg = ''.join(f'<div class="seg" title="{n} : {v} demandes ({v*100/d7:.0f} %)" style="width: {v*100/d7:.2f}%; background: {c}; display: flex; align-items: center; padding-left: 10px; box-sizing: border-box; color: #FFFFFF; font-size: 12px; font-weight: 700; min-width: 0; overflow: hidden; white-space: nowrap">{v*100/d7:.0f} %</div>' for n, v, c in MOD)
    bar = f'<div role="img" aria-label="Répartition des demandes par module" style="display: flex; gap: 2px; height: 36px; border-radius: 10px; overflow: hidden">{seg}</div>'
    leg = ''.join(f'<div class="row" style="display: flex; align-items: center; gap: 10px; padding: 8px 6px; border-radius: 8px"><span style="width: 12px; height: 12px; border-radius: 3px; background: {c}; flex-shrink: 0"></span><span style="flex-grow: 1; font-size: 14px">{n}</span><span style="font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums">{v}</span><span style="width: 44px; text-align: right; font-size: 13px; color: {TXT2}; font-variant-numeric: tabular-nums">{v*100/d7:.0f} %</span></div>' for n, v, c in MOD)
    return bar + f'<div style="display: flex; flex-direction: column">{leg}</div>'

def rails():
    rows = ''
    for n, a, s in RAILS:
        rate = s * 100 / a
        rows += f'<div style="display: flex; flex-direction: column; gap: 6px"><div style="display: flex; justify-content: space-between; gap: 8px; font-size: 14px"><span style="font-weight: 600">{n}</span><span style="font-variant-numeric: tabular-nums"><strong>{rate:.1f} %</strong><span style="color: {TXT2}"> · {s} sur {a}</span></span></div><div style="display: flex; gap: 2px; height: 10px; border-radius: 5px; overflow: hidden" role="img" aria-label="{n} : {s} réussies, {a-s} échouées"><div style="width: {rate:.1f}%; background: {GOOD}"></div><div style="flex-grow: 1; background: #F3C7C7"></div></div></div>'
    leg = f'<div style="display: flex; gap: 16px; font-size: 12px; color: {TXT2}"><span style="display: inline-flex; align-items: center; gap: 6px">{ic("check", GOOD, 14, 2.6)}Réussies</span><span style="display: inline-flex; align-items: center; gap: 6px">{ic("x", CRIT, 14, 2)}Échouées ({att-ok})</span></div>'
    return f'<div style="display: flex; flex-direction: column; gap: 14px">{rows}</div>' + leg

def decisions():
    tot = sum(v for _, v in DEC); mx = max(v for _, v in DEC)
    out = ''
    for n, v in DEC:
        out += f'<div style="display: grid; grid-template-columns: 170px minmax(0, 1fr) 70px; align-items: center; gap: 10px; font-size: 13px"><span style="color: {TXT}">{n}</span><div style="height: 14px; border-radius: 0 4px 4px 0; background: {S1}; width: {v*100/mx:.1f}%" title="{n} : {v}"></div><span style="text-align: right; font-variant-numeric: tabular-nums"><strong>{v}</strong> <span style="color: {TXT2}">{v*100/tot:.0f} %</span></span></div>'
    return f'<div style="display: flex; flex-direction: column; gap: 10px">{out}</div>'

def queues():
    Q = [('Revue de risque', '3 dossiers', 'Plus ancien : 1 j', 'shieldok', 'W-02-Revue.dc.html', chipx('1 au-delà de 24 h', WARN_BG, NAVY, 'clock')),
         ('Enrôlements N2 et N3', '3 dossiers', 'Plus ancien : 2 j', 'useradd', 'W-03-Enrolements.dc.html', chipx('1 dossier incomplet', WARN_BG, NAVY)),
         ('Litiges', '2 actifs', '1 décision à rendre', 'flag', 'W-04-Litiges.dc.html', chipx('1 après paiement', '#FCE6E6', CRIT, 'warn')),
         ('Signalements', '2 ouverts', 'Plus ancien : 5 h', 'warn', 'W-06-Signalements.dc.html', chipx('Pièce réutilisée', '#FCE6E6', CRIT, 'warn'))]
    out = ''
    for t, n, s, icon, href, c in Q:
        out += f'<a href="{href}" class="row" style="display: flex; align-items: center; gap: 14px; padding: 12px; border-radius: 14px; text-decoration: none; color: {TXT}"><div style="width: 44px; height: 44px; border-radius: 14px; background: {SKY}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{ic(icon, NAVY, 22)}</div><div style="flex-grow: 1; min-width: 0"><p style="margin: 0; font-size: 15px; font-weight: 700">{t}</p><p style="margin: 2px 0 0; font-size: 13px; color: {TXT2}">{n} · {s}</p></div>{c}{ic("chev", TXT2, 18)}</a>'
    return f'<div style="display: flex; flex-direction: column; gap: 2px; margin: -8px -8px 0">{out}</div><p style="margin: 0; font-size: 12px; color: {TXT2}">Délais cibles de traitement : à fixer avec le client.</p>'

def activity():
    A = [('20 nov. 10:12', 'Paiement confirmé', 'OP-2611 / échéance 1', 'Partenaire de paiement', GOOD, 'check'),
         ('20 nov. 10:11', 'Paiement accepté', 'OP-2611 / échéance 1', 'Samuel Etoga', NAVY, 'check'),
         ('20 nov. 09:42', 'Signalement ouvert', 'OP-2604, pièce réutilisée', 'Système', CRIT, 'warn'),
         ('20 nov. 09:05', 'Pièce consultée', 'OP-2611', 'Samuel Etoga', TXT2, 'eye'),
         ('20 nov. 08:10', 'Demande soumise', 'OP-2611', 'Awa Ndongo', TXT2, 'doc')]
    out = ''.join(f'<div class="row" style="display: grid; grid-template-columns: 92px 28px minmax(0, 1fr); align-items: center; gap: 8px; padding: 8px 6px; border-radius: 10px"><span style="font-size: 12px; color: {TXT2}; font-variant-numeric: tabular-nums">{h}</span>{ic(icn, c, 18)}<div style="min-width: 0"><p style="margin: 0; font-size: 14px; font-weight: 600">{e}</p><p style="margin: 1px 0 0; font-size: 12px; color: {TXT2}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{d} · {a}</p></div></div>' for h, e, d, a, c, icn in A)
    return f'<div style="display: flex; flex-direction: column; margin: -6px">{out}</div>'

def health():
    Hh = [('Journal d’audit', 'Chaîne intacte, vérifiée il y a 4 min', 'ok'), ('Orchestration de paiement (TrustPayway)', 'Simulateur : bac à sable non reçu', 'sim'),
          ('Moyens internationaux (Amzara)', 'Simulateur : documentation non reçue', 'sim'), ('Vérification d’identité (KYC)', 'Résultat simulé : partenaire non désigné', 'sim'),
          ('SMS et e-mails', 'Fournisseur non désigné', 'sim'), ('Double authentification des agents', 'Désactivée en développement : à activer avant production', 'warn')]
    st = {'ok': chipx('Opérationnel', '#E3F3E6', GOOD, 'check'), 'sim': chipx('Simulé', '#EDF0F6', TXT2), 'warn': chipx('À activer', '#FCE6E6', CRIT, 'warn')}
    out = ''.join(f'<div style="display: flex; align-items: center; gap: 12px; padding: 10px 0; {"border-bottom: 1px solid #EDF0F6; " if i < len(Hh)-1 else ""}"><div style="flex-grow: 1; min-width: 0"><p style="margin: 0; font-size: 14px; font-weight: 600">{n}</p><p style="margin: 1px 0 0; font-size: 12px; color: {TXT2}">{d}</p></div>{st[s]}</div>' for i, (n, d, s) in enumerate(Hh))
    return f'<div style="display: flex; flex-direction: column; margin-top: -8px">{out}</div>'

period = f'''<div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap">
<div role="radiogroup" aria-label="Période" style="display: flex; gap: 4px; padding: 4px; border-radius: 22px; background: #FFFFFF; border: 1px solid {BORDER}">
{''.join(f'<button type="button" role="radio" aria-checked="{"true" if p=="7 jours" else "false"}" style="height: 34px; padding: 0 14px; border: none; border-radius: 17px; background: {NAVY if p=="7 jours" else "transparent"}; color: {"#FFFFFF" if p=="7 jours" else NAVY}; font-family: Inter, sans-serif; font-size: 13px; font-weight: 600">{p}</button>' for p in ["Aujourd’hui","7 jours","30 jours","Personnalisée"])}
</div>
<label for="mod" style="font-size: 13px; color: {TXT2}">Module</label>
<select id="mod" style="height: 42px; padding: 0 12px; border: 1px solid {BORDER}; border-radius: 21px; background: #FFFFFF; font-family: Inter, sans-serif; font-size: 13px; font-weight: 600; color: {NAVY}"><option>Tous les modules</option><option>Scolarité</option><option>Santé</option><option>Loyer</option><option>Commerce</option></select>
<span style="margin-left: auto; font-size: 12px; color: {TXT2}">Du 28 nov. au 4 déc. · données fictives de démonstration</span>
<a href="#" style="display: inline-flex; align-items: center; gap: 8px; height: 42px; padding: 0 16px; border-radius: 21px; background: {NAVY}; color: #FFFFFF; font-size: 13px; font-weight: 600; text-decoration: none">{ic('doc', '#FFFFFF', 16)}Exporter le rapport</a>
</div>'''

kpis = f'''<div class="g4" style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px">
{kpi('Demandes soumises', fmt(d7), '', f'+{(d7-d7p)*100/d7p:.1f} %'.replace('.', ','), True, DEM[7:])}
{kpi('Paiements confirmés', fmt(p7), '', f'+{(p7-p7p)*100/p7p:.1f} %'.replace('.', ','), True, PAY[7:])}
{kpi('Taux de réussite des paiements', f'{ok*100/att:.1f}'.replace('.', ','), '%', '', True, note=f'{ok} réussies sur {att} tentatives')}
{kpi('Montant réglé par les partenaires', '58,7', 'M FCFA', '', True, note='Exécuté par les partenaires, jamais détenu par DiasPayQR')}
</div>
<div class="g4" style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px">
{kpi('Délai médian de décision du payeur', '3 h 40', '', '', True, note='De la réception à la décision')}
{kpi('Demandes d’informations', '58', '', '', True, note='11 % des décisions')}
{kpi('Litiges ouverts', '2', '', '', True, note='Dont 1 après paiement')}
{kpi('Nouveaux comptes vérifiés N1', '64', '', '', True, note='12 en attente du partenaire')}
</div>'''

main = f'''{period}
{kpis}
<div class="g2" style="display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); gap: 16px">
{panel('Activité des 14 derniers jours', volume_chart(), sub='Demandes soumises et paiements confirmés, par jour')}
{panel('Files de travail', queues(), sub='Ce qui attend une action du bureau')}
</div>
<div class="g3" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px">
{panel('Demandes par module', modules(), sub=f'{d7} demandes sur 7 jours')}
{panel('Décisions des payeurs', decisions(), sub='Le payeur décide ; le bureau ne valide pas chaque demande')}
{panel('Paiements par moyen', rails(), sub='Tentatives auprès des partenaires')}
</div>
<div class="g2" style="display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px">
{panel('Activité récente', activity(), right='<a href="W-05-Journal.dc.html" style="font-size: 13px; font-weight: 600; text-decoration: none">Journal complet</a>', sub='Extrait du journal d’audit')}
{panel('État des services', health(), sub='Connexions aux partenaires et contrôles de sécurité')}
</div>'''

(OUT/'W-00-Tableau-de-bord.dc.html').write_text(shell('Tableau de bord', 'Bureau : tableau de bord', 'Vue d’ensemble du pilote DiasPayQR', 'Tableau de bord', main, 1640))
print('ok', d7, p7, att, ok)

# Bibliothèque de composants pour les maquettes DiasPayQR v2 (style des planches I1, I2, I3).
NAVY='#0B1A63'; NAVY_D='#071247'; BLUE='#0A47C4'; GREEN='#047A1E'; YEL='#FFD100'; RED='#D70A0A'; RED_T='#B00808'
TXT='#141B33'; TXT2='#525A70'; BORDER='#DCE2EE'; FIELD='#C9D1E2'; BG='#F6F8FC'; SKY='#EEF3FF'
LOGO='/_blob/f343d1fc99eaef9de5308785a458612b'; LOGO_INV='/_blob/f22a5dbe57881ac9ab75d874e0249bc4'
ICON='/_blob/7f9af67a8e6beef673e736cc62b2fc38'

P = {  # tracés d'icônes 24x24, trait
 'back':'<path d="M15 6l-6 6 6 6"/>', 'close':'<path d="M6 6l12 12M18 6L6 18"/>', 'chev':'<path d="M9 6l6 6-6 6"/>',
 'home':'<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/>', 'clock':'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
 'bell':'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>', 'user':'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
 'useradd':'<circle cx="10" cy="8" r="4"/><path d="M2 21c0-4.4 3.6-8 8-8"/><path d="M18 14v6M15 17h6"/>',
 'mail':'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', 'phone':'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
 'shield':'<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z"/>', 'shieldok':'<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
 'check':'<path d="M5 12l5 5L20 7"/>', 'doc':'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h4"/>',
 'docok':'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 14l2 2 4-4"/>', 'docadd':'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M13 12v6M10 15h6"/>',
 'arrow':'<path d="M4 12h14"/><path d="M13 6l6 6-6 6"/>', 'qr':'<path d="M4 4h6v6H4z"/><path d="M14 4h6v6h-6z"/><path d="M4 14h6v6H4z"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
 'scan':'<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8"/>',
 'list':'<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>', 'people':'<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 11l2 2 4-4"/>',
 'school':'<path d="M3 10l9-6 9 6"/><path d="M5 10v9h14v-9"/><path d="M10 19v-5h4v5"/>', 'health':'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
 'house':'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>', 'cart':'<path d="M3 4h2l2 12h12l2-8H7"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>',
 'info':'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', 'warn':'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
 'lock':'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 'face':'<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M9 10v1M15 10v1M12 10v3h-1M9.5 15.5c1.4 1 3.6 1 5 0"/>',
 'eye':'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', 'globe':'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
 'chat':'<path d="M4 5h16v11H9l-5 4z"/>', 'x':'<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>', 'flag':'<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
 'cal':'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', 'card':'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
 'bank':'<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>', 'mobile':'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M10 6h4"/>',
 'camera':'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 'logout':'<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/>',
 'sparkle':'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
}
def ic(name, color=NAVY, size=22, sw=1.8, fill='none'):
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="{fill}" stroke="{color}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{P[name]}</svg>'

def tricolor(h=4, w=None, extra=''):
    ws = f'width: {w}px; ' if w else ''
    return f'<div style="display: flex; {ws}height: {h}px; border-radius: {h//2}px; overflow: hidden; flex-shrink: 0{extra}"><div style="flex-grow: 1; background: #047A1E"></div><div style="flex-grow: 1; background: #D70A0A"></div><div style="flex-grow: 1; background: #FFD100"></div></div>'

CSS = """body{margin:0}
h1{font-family:Poppins,Inter,system-ui,sans-serif}
a{color:#0A47C4}a:hover{color:#0B1A63}
.btn{transition:transform 90ms cubic-bezier(.2,0,0,1),background-color 150ms}
.btn:active{transform:scale(.98)}
.btn:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid #8FB0F0;outline-offset:2px}
@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.rise{animation:rise 420ms cubic-bezier(.2,0,0,1) both}
@keyframes pop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.06)}100%{transform:scale(1);opacity:1}}
.pop{animation:pop 520ms cubic-bezier(.2,0,0,1) both}
@keyframes pulse{0%{box-shadow:0 0 0 0 rgba(11,26,99,.35)}100%{box-shadow:0 0 0 10px rgba(11,26,99,0)}}
.pulse{animation:pulse 1400ms cubic-bezier(.2,0,0,1) infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.spin{animation:spin 1100ms linear infinite}
@media (prefers-reduced-motion: reduce){*{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}"""

def page(title, body, bg=BG, w=390, h=844, css=''):
    return f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Poppins:ital,wght@0,600;0,700;1,700&amp;display=swap">
<style>
{CSS}{css}
</style>
</helmet>
<div style="width: {w}px; height: {h}px; box-sizing: border-box; background: {bg}; font-family: Inter, system-ui, sans-serif; color: {TXT}; display: flex; flex-direction: column; overflow: hidden; position: relative">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''

def roundbtn(name, href=None, label='', color=NAVY, bg='#FFFFFF', border=True):
    b = f'border: 1px solid {BORDER}; ' if border else 'border: none; '
    inner = ic(name, color, 22)
    st = f'width: 44px; height: 44px; box-sizing: border-box; {b}border-radius: 22px; background: {bg}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; text-decoration: none'
    if href: return f'<a href="{href}" aria-label="{label}" class="btn" style="{st}">{inner}</a>'
    return f'<button type="button" aria-label="{label}" class="btn" style="{st}">{inner}</button>'

def topbar(title='', back=None, right='', step=None, close=None, bg=None):
    l = roundbtn('back', back, 'Retour') if back else (roundbtn('close', close, 'Fermer') if close else '')
    s = f'<p style="margin: 0; font-size: 13px; font-weight: 600; color: {TXT2}; white-space: nowrap">{step}</p>' if step else right
    t = f'<p style="margin: 0; flex-grow: 1; min-width: 0; font-family: Poppins, Inter, sans-serif; font-size: 17px; font-weight: 600; color: {NAVY}">{title}</p>'
    bgs = f'background: {bg}; ' if bg else ''
    return f'<div style="{bgs}padding: 52px 20px 10px; display: flex; align-items: center; gap: 12px; flex-shrink: 0">{l}{t}{s}</div>'

def progress(n, total):
    segs = ''.join(f'<div style="flex-grow: 1; height: 5px; border-radius: 3px; background: {NAVY if i < n else BORDER}"></div>' for i in range(total))
    return f'<div role="progressbar" aria-label="Étape {n} sur {total}" aria-valuemin="1" aria-valuemax="{total}" aria-valuenow="{n}" style="display: flex; gap: 6px; padding: 0 20px 4px; flex-shrink: 0">{segs}</div>'

def content(inner, gap=16, pad='12px 20px 0', cls='rise', scroll=False):
    ov = 'overflow: hidden; '
    return f'<div class="{cls}" style="flex-grow: 1; min-height: 0; {ov}padding: {pad}; display: flex; flex-direction: column; gap: {gap}px">{inner}</div>'

def footer(inner, pad='12px 20px 34px', bg=None, border=False):
    b = f'border-top: 1px solid {BORDER}; ' if border else ''
    bgs = f'background: {bg}; ' if bg else ''
    return f'<div style="{bgs}{b}padding: {pad}; display: flex; flex-direction: column; gap: 10px; flex-shrink: 0">{inner}</div>'

def h1(t, size=26, lh=32, color=NAVY, center=False, extra=''):
    c = ' text-align: center;' if center else ''
    return f'<h1 style="margin: 0; font-size: {size}px; line-height: {lh}px; font-weight: 700; color: {color};{c}{extra}">{t}</h1>'
def h2(t, right=''):
    return f'<div style="display: flex; align-items: center; justify-content: space-between; gap: 12px"><h2 style="margin: 0; font-family: Poppins, Inter, sans-serif; font-size: 17px; font-weight: 700; color: {NAVY}">{t}</h2>{right}</div>'
def lead(t, size=15, color=TXT2, center=False):
    c = ' text-align: center;' if center else ''
    return f'<p style="margin: 0; font-size: {size}px; line-height: {int(size*1.47)}px; color: {color};{c}">{t}</p>'
def small(t, color=TXT2, center=False):
    c = ' text-align: center;' if center else ''
    return f'<p style="margin: 0; font-size: 13px; line-height: 18px; color: {color};{c}">{t}</p>'
def link(t, href, extra=''):
    return f'<a href="{href}" style="font-size: 14px; font-weight: 600; text-decoration: none; color: {BLUE}{extra}">{t}</a>'

def btn(t, href='#', kind='primary', icon=None, h=54):
    styles = {
      'primary': f'background: {NAVY}; color: #FFFFFF; border: none',
      'secondary': f'background: #FFFFFF; color: {NAVY}; border: 1.5px solid {NAVY}',
      'yellow': f'background: {YEL}; color: {NAVY}; border: none',
      'danger': f'background: {RED_T}; color: #FFFFFF; border: none',
      'ghost': f'background: transparent; color: {TXT2}; border: none',
      'white': f'background: #FFFFFF; color: {NAVY}; border: none',
    }
    col = '#FFFFFF' if kind in ('primary','danger') else NAVY
    i = ic(icon, col, 20) if icon else ''
    fw = 600 if kind == 'ghost' else 600
    return f'<a href="{href}" class="btn" style="display: flex; align-items: center; justify-content: center; gap: 10px; height: {h}px; box-sizing: border-box; border-radius: {h//2}px; {styles[kind]}; font-size: 16px; font-weight: {fw}; text-decoration: none">{i}{t}</a>'

CHIP = {'blue':('#E6EDFC',BLUE), 'yellow':('#FFF4C2',NAVY), 'green':('#E3F3E6',GREEN), 'red':('#FCE6E6',RED_T), 'grey':('#EDF0F6',TXT2), 'navy':(NAVY,'#FFFFFF')}
def chip(t, kind='blue', icon=None):
    bg, fg = CHIP[kind]
    i = ic(icon, fg, 13, 2.4) if icon else ''
    return f'<span style="display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 10px; border-radius: 12px; background: {bg}; color: {fg}; font-size: 12px; font-weight: 700; white-space: nowrap">{i}{t}</span>'

def tile(name, color=NAVY, bg=SKY, size=40, r=12, isize=20):
    return f'<div style="width: {size}px; height: {size}px; border-radius: {r}px; background: {bg}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{ic(name, color, isize)}</div>'

def card(inner, pad='16px', gap=12, bg='#FFFFFF', border=True, r=18, extra=''):
    b = f'border: 1px solid {BORDER}; ' if border else ''
    return f'<div style="background: {bg}; {b}border-radius: {r}px; padding: {pad}; display: flex; flex-direction: column; gap: {gap}px{extra}">{inner}</div>'

def hero(inner, pad='18px', gap=12):
    return f'<div style="border-radius: 22px; background: {NAVY}; color: #FFFFFF; padding: {pad} {pad} {int(pad[:-2])+4}px; position: relative; overflow: hidden; display: flex; flex-direction: column; gap: {gap}px">{inner}<div style="position: absolute; left: 0; right: 0; bottom: 0">{tricolor(4)}</div></div>'

def item(icon, title, sub='', right='', href=None, chipx='', last=False, icolor=NAVY, ibg=SKY):
    sep = '' if last else f'border-bottom: 1px solid #EDF0F6; '
    s = f'<p style="margin: 2px 0 0; font-size: 13px; line-height: 18px; color: {TXT2}">{sub}</p>' if sub else ''
    c = f'<div style="margin-top: 6px">{chipx}</div>' if chipx else ''
    r = f'<div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0">{right}</div>' if right else ''
    t = tile(icon, icolor, ibg) if icon else ''
    inner = f'{t}<div style="flex-grow: 1; min-width: 0"><p style="margin: 0; font-size: 15px; font-weight: 600; color: {TXT}">{title}</p>{s}{c}</div>{r}'
    st = f'display: flex; align-items: center; gap: 12px; padding: 14px 16px; {sep}text-decoration: none; color: {TXT}'
    if href: return f'<a href="{href}" class="btn" style="{st}">{inner}</a>'
    return f'<div style="{st}">{inner}</div>'
def group(items, r=18):
    return f'<div style="background: #FFFFFF; border: 1px solid {BORDER}; border-radius: {r}px; overflow: hidden; display: flex; flex-direction: column">{items}</div>'
def amount(t, size=15):
    return f'<p style="margin: 0; font-size: {size}px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; color: {TXT}">{t}</p>'

def kv(rows):
    out = ''
    for i,(k,v) in enumerate(rows):
        sep = '' if i == len(rows)-1 else 'border-bottom: 1px solid #EDF0F6; '
        out += f'<div style="display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 12px 0; {sep}"><p style="margin: 0; font-size: 14px; color: {TXT2}; flex-shrink: 0">{k}</p><p style="margin: 0; font-size: 15px; font-weight: 600; text-align: right">{v}</p></div>'
    return f'<div style="background: #FFFFFF; border: 1px solid {BORDER}; border-radius: 18px; padding: 4px 16px; display: flex; flex-direction: column">{out}</div>'

def callout(text, icon='info', tone='blue'):
    bg, fg, ib = {'blue':(SKY,NAVY,'#FFFFFF'), 'yellow':('#FFF4C2',NAVY,'#FFFFFF'), 'green':('#E3F3E6','#035A16','#FFFFFF'), 'red':('#FCE6E6',RED_T,'#FFFFFF')}[tone]
    icol = {'blue':NAVY,'yellow':NAVY,'green':GREEN,'red':RED_T}[tone]
    return f'<div style="background: {bg}; border-radius: 16px; padding: 12px 14px; display: flex; gap: 12px; align-items: center">{tile(icon, icol, ib, 36, 10, 18)}<p style="margin: 0; font-size: 14px; line-height: 20px; color: {fg}">{text}</p></div>'

def field(label, fid, value='', ph='', typ='text', extra_right='', prefix=''):
    v = f' value="{value}"' if value else ''
    p = f' placeholder="{ph}"' if ph else ''
    pre = f'<span style="padding-left: 16px; font-size: 16px; font-weight: 600; color: {TXT}">{prefix}</span><span style="width: 1px; height: 24px; background: {BORDER}; margin-left: 12px"></span>' if prefix else ''
    return f'<div style="display: flex; flex-direction: column; gap: 6px"><label for="{fid}" style="font-size: 14px; font-weight: 600; color: {TXT}">{label}</label><div style="display: flex; align-items: center; height: 54px; box-sizing: border-box; border: 1px solid {FIELD}; border-radius: 16px; background: #FFFFFF">{pre}<input id="{fid}" type="{typ}"{v}{p} style="flex-grow: 1; min-width: 0; height: 52px; border: none; border-radius: 16px; padding: 0 16px; font-family: Inter, sans-serif; font-size: 16px; color: {TXT}; background: transparent; outline: none">{extra_right}</div></div>'

def textarea(label, fid, ph=''):
    return f'<div style="display: flex; flex-direction: column; gap: 6px"><label for="{fid}" style="font-size: 14px; font-weight: 600">{label}</label><textarea id="{fid}" placeholder="{ph}" style="height: 112px; box-sizing: border-box; border: 1px solid {FIELD}; border-radius: 16px; padding: 14px 16px; font-family: Inter, sans-serif; font-size: 16px; resize: none; background: #FFFFFF"></textarea></div>'

def otp(vals, n=6, focus=None):
    cells = ''
    for i in range(n):
        v = vals[i] if i < len(vals) else ''
        on = (i == (focus if focus is not None else len(vals)))
        bd = f'2px solid {NAVY}' if on else (f'1.5px solid {NAVY}' if v else f'1px solid {FIELD}')
        cells += f'<input aria-label="Chiffre {i+1}" inputmode="numeric" maxlength="1" value="{v}" style="height: 60px; min-width: 0; box-sizing: border-box; border: {bd}; border-radius: 16px; background: #FFFFFF; text-align: center; font-family: Inter, sans-serif; font-size: 24px; font-weight: 700; color: {NAVY}">'
    return f'<div style="display: grid; grid-template-columns: repeat({n}, minmax(0, 1fr)); gap: 8px">{cells}</div>'

def radio_cards(name, opts, checked=0):
    out = ''
    for i,(t,s) in enumerate(opts):
        on = i == checked
        bd = f'2px solid {NAVY}' if on else f'1px solid {BORDER}'
        bg = SKY if on else '#FFFFFF'
        sub = f'<span style="display: block; margin-top: 2px; font-size: 13px; line-height: 18px; color: {TXT2}; font-weight: 400">{s}</span>' if s else ''
        ck = ' checked="checked"' if on else ''
        out += f'<label style="display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: {bd}; border-radius: 16px; background: {bg}; font-size: 15px; font-weight: 600"><input type="radio" name="{name}"{ck} style="width: 20px; height: 20px; accent-color: {NAVY}; flex-shrink: 0"><span>{t}{sub}</span></label>'
    return f'<div role="radiogroup" style="display: flex; flex-direction: column; gap: 10px">{out}</div>'

def toggle_row(title, sub, on=True, last=False, fid='t'):
    sep = '' if last else 'border-bottom: 1px solid #EDF0F6; '
    ck = ' checked="checked"' if on else ''
    tr = f'<span style="position: relative; width: 50px; height: 30px; border-radius: 15px; background: {NAVY if on else FIELD}; flex-shrink: 0"><span style="position: absolute; top: 3px; {"right" if on else "left"}: 3px; width: 24px; height: 24px; border-radius: 12px; background: #FFFFFF"></span></span>'
    return f'<label for="{fid}" style="display: flex; align-items: center; gap: 12px; padding: 14px 16px; {sep}"><input id="{fid}" type="checkbox" role="switch"{ck} style="position: absolute; opacity: 0; width: 1px; height: 1px"><span style="flex-grow: 1"><span style="display: block; font-size: 15px; font-weight: 600">{title}</span><span style="display: block; margin-top: 2px; font-size: 13px; line-height: 18px; color: {TXT2}">{sub}</span></span>{tr}</label>'

def nav(active):
    tabs = [('Accueil','home','F3-01-Accueil.dc.html'),('Transactions','clock','F3-02-Transactions.dc.html'),('Alertes','bell','F3-03-Alertes.dc.html'),('Profil','user','F3-05-Profil.dc.html')]
    out = ''
    for name, icn, href in tabs:
        on = name == active
        col = NAVY if on else TXT2
        cur = ' aria-current="page"' if on else ''
        bar = f'<span style="width: 22px; height: 3px; border-radius: 2px; background: {YEL if on else "transparent"}"></span>'
        out += f'<a href="{href}"{cur} class="btn" style="display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 0 0; min-height: 44px; text-decoration: none; color: {col}">{ic(icn, col, 24, 2 if on else 1.8)}<span style="font-size: 12px; font-weight: {700 if on else 500}">{name}</span>{bar}</a>'
    return f'<nav aria-label="Navigation principale" style="background: #FFFFFF; border-top: 1px solid {BORDER}; padding: 6px 8px 24px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); flex-shrink: 0">{out}</nav>'

def status_mark(kind='success', icon='check'):
    bg, ring = {'success':(GREEN,'#E3F3E6'), 'navy':(NAVY,SKY), 'error':(RED_T,'#FCE6E6'), 'wait':(NAVY,'#FFF4C2')}[kind]
    return f'<div class="pop" style="width: 96px; height: 96px; border-radius: 48px; background: {ring}; display: flex; align-items: center; justify-content: center; flex-shrink: 0"><div style="width: 68px; height: 68px; border-radius: 34px; background: {bg}; display: flex; align-items: center; justify-content: center">{ic(icon, "#FFFFFF", 34, 2.4)}</div></div>'

def avatar(initials, size=48, bg=SKY, fg=NAVY):
    return f'<div style="width: {size}px; height: {size}px; border-radius: {size//2}px; background: {bg}; color: {fg}; font-size: {int(size*0.34)}px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{initials}</div>'

def logo(w=150, inv=False):
    return f'<img src="{LOGO_INV if inv else LOGO}" alt="DiasPayQR" style="display: block; width: {w}px; height: auto">'

def timeline(steps):
    # steps: (titre, sous-titre, état) état in done|now|todo
    out = ''
    for i,(t,s,st) in enumerate(steps):
        last = i == len(steps)-1
        if st == 'done': dot = f'<div style="width: 22px; height: 22px; border-radius: 11px; background: {NAVY}; display: flex; align-items: center; justify-content: center">{ic("check","#FFFFFF",13,2.6)}</div>'
        elif st == 'now': dot = f'<div class="pulse" style="width: 22px; height: 22px; box-sizing: border-box; border-radius: 11px; border: 3px solid {NAVY}; background: #FFFFFF"></div>'
        elif st == 'ok': dot = f'<div style="width: 22px; height: 22px; border-radius: 11px; background: {GREEN}; display: flex; align-items: center; justify-content: center">{ic("check","#FFFFFF",13,2.6)}</div>'
        else: dot = f'<div style="width: 22px; height: 22px; box-sizing: border-box; border-radius: 11px; border: 2px solid {FIELD}; background: #FFFFFF"></div>'
        line = '' if last else f'<div style="width: 2px; flex-grow: 1; min-height: 18px; background: {NAVY if st in ("done","ok") else BORDER}"></div>'
        col = TXT if st != 'todo' else TXT2
        sub = f'<p style="margin: 2px 0 0; font-size: 13px; color: {TXT2}">{s}</p>' if s else ''
        out += f'<li style="display: flex; gap: 14px"><div style="display: flex; flex-direction: column; align-items: center; gap: 4px">{dot}{line}</div><div style="padding-bottom: {0 if last else 14}px"><p style="margin: 1px 0 0; font-size: 15px; font-weight: {600 if st != "todo" else 500}; color: {col}">{t}</p>{sub}</div></li>'
    return f'<ol style="margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column">{out}</ol>'

def sheet_bg(inner):
    return f'<div style="position: absolute; inset: 0; background: rgba(11,26,99,.45); display: flex; flex-direction: column; justify-content: flex-end">{inner}</div>'

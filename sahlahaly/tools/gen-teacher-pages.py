#!/usr/bin/env python3
"""Generate a real static page for every teacher slug: /t/<slug>/index.html.

GitHub Pages cannot rewrite a path it has no file for, so /t/<slug> used to
answer 404 and rely on a script in 404.html to redirect. This writes a page per
teacher so the link answers 200, carries the teacher's name as the title and
gives Telegram and WhatsApp something to preview, then hands over to the app.
"""
import json, os, re, sys, urllib.request

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co/rest/v1/public_teachers'
KEY = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB'
LOGO = 'https://sahlahaly.com/assets/logo-256.png'

def esc(s):
    return (str(s or '').replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
            .replace('"', '&quot;'))

def fetch():
    req = urllib.request.Request(API + '?select=slug,name,subject,stage_label,photo_url&order=slug',
                                 headers={'apikey': KEY, 'Authorization': 'Bearer ' + KEY})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode('utf-8'))

PAGE = """<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{name} — سهلها لي</title>
<meta name="description" content="{desc}" />
<meta property="og:type" content="profile" />
<meta property="og:site_name" content="سهلها لي" />
<meta property="og:title" content="{name} — سهلها لي" />
<meta property="og:description" content="{desc}" />
<meta property="og:image" content="{image}" />
<meta property="og:url" content="https://sahlahaly.com/t/{slug}/" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="{name} — سهلها لي" />
<meta name="twitter:description" content="{desc}" />
<meta name="twitter:image" content="{image}" />
<link rel="icon" href="/assets/logo-256.png" />
<link rel="canonical" href="https://sahlahaly.com/t/{slug}/" />
<style>
  html,body{{margin:0;height:100%;background:#f7f9ff;color:#0e1729;
    font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}}
  .wrap{{min-height:100%;display:grid;place-items:center;padding:24px}}
  .card{{max-width:420px;width:100%;background:#fff;border:1px solid #e4e9f2;border-radius:22px;
    padding:26px 22px;text-align:center;box-shadow:0 10px 30px rgba(20,32,60,.06)}}
  .mark{{width:56px;height:56px;border-radius:16px;margin:0 auto 14px;display:block}}
  h1{{font-size:1.25rem;margin:0 0 6px}}
  p{{margin:0;color:#5b6577;font-size:.95rem;line-height:1.8}}
  a{{display:inline-block;margin-top:16px;color:#fff;text-decoration:none;
    background:linear-gradient(120deg,#2f6bff,#7c5cff 55%,#c85ce0);
    font-weight:700;padding:12px 24px;border-radius:999px;
    box-shadow:0 16px 34px -18px rgba(70,86,255,.8)}}
  .card{{border-radius:24px;box-shadow:0 30px 60px -40px rgba(38,64,140,.5)}}
</style>
<script>
  /* the page itself is the app: hand over at once so nothing flashes */
  location.replace('/teachers/app#/t/{slug}');
</script>
</head>
<body>
<div class="wrap"><div class="card">
  <img class="mark" src="/assets/logo-256.png" alt="سهلها لي" width="56" height="56" />
  <h1>{name}</h1>
  <p>{desc}</p>
  <a href="/teachers/app#/t/{slug}">افتح الصفحة</a>
</div></div>
<noscript><p style="text-align:center">افتح الرابط من متصفح يسمح بالجافاسكربت.</p></noscript>
</body>
</html>
"""

def main():
    try:
        rows = fetch()
    except Exception as e:
        print('gen-teacher-pages: could not read slugs (%s); leaving existing folders as they are' % e)
        return 0
    root = os.path.join(SITE, 't')
    os.makedirs(root, exist_ok=True)
    wanted = set()
    for r in rows:
        slug = (r.get('slug') or '').strip()
        if not re.match(r'^[a-z0-9][a-z0-9-]{1,40}$', slug):
            continue
        wanted.add(slug)
        name = (r.get('name') or 'مدرس').strip()
        bits = [b for b in [(r.get('subject') or '').strip(), (r.get('stage_label') or '').strip()] if b]
        desc = (name + (' — ' + ' · '.join(bits) if bits else '') + ' على منصة سهلها لي. حصص، ملفات، امتحانات، ومتابعة.')
        photo = (r.get('photo_url') or '').strip()
        image = photo if photo.startswith('http') else LOGO
        d = os.path.join(root, slug)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as f:
            f.write(PAGE.format(name=esc(name), desc=esc(desc), image=esc(image), slug=slug))
    # a teacher who lost their slug (or was removed) must not keep a live page
    for existing in sorted(os.listdir(root)):
        p = os.path.join(root, existing)
        if os.path.isdir(p) and existing not in wanted:
            for f in os.listdir(p):
                os.remove(os.path.join(p, f))
            os.rmdir(p)
            print('gen-teacher-pages: removed /t/%s (no teacher with that slug)' % existing)
    print('gen-teacher-pages: %d teacher pages' % len(wanted))
    return 0

if __name__ == '__main__':
    sys.exit(main())

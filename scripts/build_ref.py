"""Bangun public/si/ref.json dari file Excel 'Databas SI' (sheet PLTU, Mitra Batubara, Mitra Transport, Jetty, Moda, Sheet1).
Pakai: python3 scripts/build_ref.py <Databas_SI.xlsx> [public/si/ref.json]"""
import sys, json, collections, warnings
import openpyxl
warnings.filterwarnings('ignore')
src = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else 'public/si/ref.json'
wb = openpyxl.load_workbook(src, data_only=True)
def s(v):
    if v is None: return ''
    t = str(v).replace('\r', '').replace('\xa0', ' ').strip()
    return '' if t in ('#N/A', '#REF!', '-', 'None') else '\n'.join(x.strip() for x in t.split('\n')).strip()
def rows(name, n):
    seen, res = set(), []
    for r in wb[name].iter_rows(min_row=2, values_only=True):
        v = [s(x) for x in (list(r) + [None] * n)[:n]]
        if not v[0] or v[0].lower() in seen: continue
        seen.add(v[0].lower()); res.append(v)
    return res
ref = {
    'pltu': rows('PLTU', 3),
    'mitra': rows('Mitra Batubara', 2),
    'transport': rows('Mitra Transport', 2),
    'jetty': rows('Jetty', 3),
    'moda': [r[0] for r in rows('Moda', 1)],
}
# riwayat SI (Sheet1): jetty yang biasa dipakai per sumber tambang / mitra / pasangan mitra|tambang, urut paling sering
H = [s(x) for x in next(wb['Sheet1'].iter_rows(max_row=1, values_only=True))]
ix = {h: i for i, h in enumerate(H)}
tj, mj, pj = (collections.defaultdict(collections.Counter) for _ in range(3))
for r in wb['Sheet1'].iter_rows(min_row=2, values_only=True):
    m, t, j = s(r[ix['Mitra']]), s(r[ix['Sumber Tambang']]), s(r[ix['Jetty']])
    if not j: continue
    if t: tj[t][j] += 1
    if m: mj[m.lower()][j] += 1
    if m and t: pj[f'{m.lower()}|{t.lower()}'][j] += 1
od = lambda d: {k: [j for j, _ in c.most_common()] for k, c in sorted(d.items())}
ref['tambangJetty'], ref['mitraJetty'], ref['pairJetty'] = od(tj), od(mj), od(pj)
# koreksi manual yang tetap berlaku (scripts/ref_override.json)
import os
ov_p = os.path.join(os.path.dirname(__file__), 'ref_override.json')
if os.path.exists(ov_p):
    ov = json.load(open(ov_p))
    for p in ref['pltu']:
        o = ov.get('pltu', {}).get(p[0])
        if o: p[1] = o.get('consignee', p[1]); p[2] = o.get('notify', p[2])
    t = ov.get('tambah', {})
    for k in ('pltu', 'mitra', 'transport', 'jetty'):
        ada = {x[0].lower() for x in ref[k]}
        ref[k] += [x for x in t.get(k, []) if x[0].lower() not in ada]
    for k in ('tambangJetty', 'mitraJetty', 'pairJetty'):
        for kk, v in t.get(k, {}).items():
            ref[k][kk] = list(dict.fromkeys(ref[k].get(kk, []) + v))
json.dump(ref, open(out, 'w'), ensure_ascii=False)
print({k: len(v) for k, v in ref.items()})

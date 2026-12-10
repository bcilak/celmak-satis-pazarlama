"""Extract positional PDF rows. Usage: python extract-parts-catalog.py complete.pdf four.pdf
Requires PyMuPDF. Source prices are references, never order prices or stock quantities.
"""
import sys, re, json, pathlib
import fitz

CODE = re.compile(r'\(?[A-Za-z0-9]{2,6}-[A-Za-z0-9./%]+(?:-[A-Za-z0-9.,/%]+){1,4}\)?')
MONEY = re.compile(r'^\d[\d.]*,\d{2}$')
ROOT = pathlib.Path(__file__).resolve().parent.parent

def num(s):
    try: return float(s.replace('.', '').replace(',', '.'))
    except ValueError: return None

def group(page):
    for end, name in [(17,'Tamburlu çayır biçme'),(26,'5 diskli çayır biçme'),(33,'Ot silaj'),(44,'Tek sıralı mısır silaj'),(56,'Çift sıralı mısır silaj'),(77,'Üç sıralı sıra bağımsız silaj'),(81,'Ot tablası (Pick-up)'),(84,'Ot tırmığı'),(87,'Şanzımanlı ot toplama tırmığı'),(91,'Kültivatör'),(93,'Ağır tip kültivatör')]:
        if page <= end: return name
    return ''

rows, issues = [], []
for source_id, path in enumerate(sys.argv[1:]):
    doc = fitz.open(path)
    source = '4 sıralı katalog' if source_id else 'Komple katalog'
    for index, page in enumerate(doc):
        words = page.get_text('words')
        spans = [s for b in page.get_text('dict',flags=fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES)['blocks'] if 'lines' in b for l in b['lines'] for s in l['spans']]
        codes = [w for w in words if CODE.fullmatch(w[4])]
        for occurrence, code in enumerate(codes):
            x, y = (code[0]+code[2])/2, (code[1]+code[3])/2
            half = x >= page.rect.width/2
            left, right = (page.rect.width/2,page.rect.width) if half else (0,page.rect.width/2)
            neighbors = sorted([(c[1]+c[3])/2 for c in codes if (c[0]+c[2])/2>=left and (c[0]+c[2])/2<right])
            before = max([v for v in neighbors if v<y-2],default=y-16)
            after = min([v for v in neighbors if v>y+2],default=y+16)
            top, bottom = max(y-7.2,(before+y)/2), min(y+7.2,(after+y)/2)
            line = sorted([w for w in words if left+35<w[0]<right-30 and top <= (w[1]+w[3])/2 < bottom],key=lambda w:(round(w[1]/4),w[0]))
            positions = [w for w in line if w[0]<code[0]-85 and re.fullmatch(r'\d{1,3}',w[4])]
            position = min(positions,key=lambda w:w[0]) if positions else None
            name_start = position[2]+3 if position else code[0]-158
            name_words = [w for w in line if name_start<=w[0] and w[2]<code[0]+1]
            name = ' '.join(w[4] for w in name_words).strip()
            amounts = [w for w in line if w[0]>code[2] and MONEY.fullmatch(w[4])]
            amounts.sort(key=lambda w:w[0])
            qty = [w for w in line if code[2]<w[0]<(amounts[0][0] if amounts else code[2]+45) and re.fullmatch(r'\d+(?:,\d+)?',w[4])]
            titles = [s for s in spans if 7<=s['size']<=22 and s['bbox'][1]<code[1] and (s['bbox'][0]+s['bbox'][2])/2>=left and (s['bbox'][0]+s['bbox'][2])/2<right and len(s['text'].strip())>=3 and any(c.isalpha() for c in s['text']) and s['color']==16777215 and (s['bbox'][2]-s['bbox'][0])>(s['bbox'][3]-s['bbox'][1]) and 'FİYAT' not in s['text'] and 'PARÇA' not in s['text']]
            section = max(titles,key=lambda s:s['bbox'][1])['text'].strip() if titles else 'Bölüm kontrolü gerekli'
            raw_code=code[4].strip('()')
            if not name or not any(c.isalpha() for c in name):
                issues.append({'source':source,'page':index+1,'code':raw_code,'reason':'Parça adı güvenle ayrılamadı.'});continue
            warning=[]
            if source_id: warning.append('Dosya 4 sıralı, iç başlıklar 3 sıralı; model doğrulanmalı')
            if not position or not qty: warning.append('Montaj adet/pozisyon bilgisi kontrol edilmeli')
            if len(amounts)!=2: warning.append('Fiyat sütunları kontrol edilmeli')
            if not titles: warning.append('Aksam başlığı kontrol edilmeli')
            rows.append({'key':f'pdf-{source_id}-p{index+1}-r{occurrence+1}','code':raw_code,'name':name,'model':'3 / 4 sıralı silaj (model doğrulanmalı)' if source_id else group(index+1),'section':section,'position':position[4] if position else '', 'assemblyQuantity':num(qty[0][4]) if qty else None,'dealerPrice':num(amounts[0][4]) if len(amounts)==2 else None,'retailPrice':num(amounts[1][4]) if len(amounts)==2 else None,'source':source,'page':index+1,'warning':'; '.join(warning)})

# These labels are vector outlines in the PDF; transcribed from its rendered page 12.
manual_four12=[
 ('3SB-M2008-003-51','KAYIŞ GERGİ KOMPLE',17,20000,25000),
 ('224-000-YP','YAĞ POMPASI',18,6000,7500),
 ('224-000-YD','YAĞ DAĞITICI VALFİ',19,6000,7500),
 ('3SB-P2000-009-51','ELEKTRİK PANOSU',20,9900,12375),
 ('3SB-P2001-099-51','ELEKTRİKLİ PİSTON JOİSTİK',21,2200,2750),
 ('3SB-P3200-009-51','BÜYÜK KASNAK MUHAFAZA',22,605,755),
 ('3SB-P2000-008-51','ELEKTRİK PANO SACI',23,500,625),
 ('3SB-P2001-040-51','8 DELİKLİ ÇELİK SAC',24,850,1100),
 ('3SB-P2001-047-51','12 DELİKLİ ÇELİK SAC',25,720,900),
 ('3SB-P3400-000-51','SABİT BIÇAK KOMPLE',26,14500,5625),
 ('2K.X8.B01.922.090','KOMPLE GİRİŞ ŞAFTI',14,14300,17875),
 ('2K.T4.95C-1.B03-5-093','BALATALI UZUN ŞAFT',15,7500,9500),
 ('1TR4.200.942','TORKLU ŞAFTI',16,8700,10900),
]
for code,name,pos,dealer,retail in manual_four12:
    rows.append({'key':f'pdf-1-p12-visual-{pos}','code':code,'name':name,'model':'3 / 4 sıralı silaj (model doğrulanmalı)','section':'KIYICI GÖVDE','position':str(pos),'assemblyQuantity':1,'dealerPrice':dealer,'retailPrice':retail,'source':'4 sıralı katalog','page':12,'warning':'Görselden doğrulandı; dosya/model başlıkları çelişkili'+('; Perakende fiyatı bayi fiyatından düşük; kaynak kontrol edilmeli' if retail<dealer else '')})
issues=[i for i in issues if not(i['source']=='4 sıralı katalog' and i['page']==12 and i['code'] in [r[0] for r in manual_four12])]
# Page 54 renders this label as outlines; verified visually as Üst Baca.
rows.append({'key':'pdf-0-p54-visual-1','code':'3SB-M1401-001-50','name':'Üst Baca','model':'Çift sıralı mısır silaj','section':'BACA','position':'1','assemblyQuantity':1,'dealerPrice':9450,'retailPrice':11815,'source':'Komple katalog','page':54,'warning':'Görselden doğrulandı'})
issues=[i for i in issues if not(i['source']=='Komple katalog' and i['page']==54 and i['code']=='3SB-M1401-001-50')]
prices={}
for r in rows:
    prices.setdefault(r['code'],set()).add((r['dealerPrice'],r['retailPrice']))
for r in rows:
    if len(prices[r['code']])>1:r['warning']='; '.join(filter(None,[r['warning'],'Aynı kod farklı fiyatlarla geçiyor; satış fiyatını elle girin']))
types="{key:string;code:string;name:string;model:string;section:string;position:string;assemblyQuantity:number|null;dealerPrice:number|null;retailPrice:number|null;source:string;page:number;warning:string}"
out='// Generated from user-supplied PDFs by scripts/extract-parts-catalog.py. Prices are informational.\n'
out+='export const partsCatalog: Array<'+types+'> = '+json.dumps(rows,ensure_ascii=False,indent=2)+';\n'
out+='export const partsCatalogIssues: Array<{source:string;page:number;code:string;reason:string}> = '+json.dumps(issues,ensure_ascii=False,indent=2)+';\n'
(ROOT/'server'/'partsCatalogData.ts').write_text(out,encoding='utf-8')
print(json.dumps({'rows':len(rows),'codes':len(prices),'issues':len(issues),'samples':rows[:3]},ensure_ascii=False))

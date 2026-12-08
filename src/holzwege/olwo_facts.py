"""Recover explicit OLWO detail fields, never infer origin from 'heimisch'."""
import re
from producer_enrichment import read,ROOT

FACTS=ROOT/'daten/planung/olwo-fakten-v1.json'
COUNTRIES={'CH','AT','DE','FR','IT','FI','SE','NO','PL','CZ','RU','BY','UA','EE','LV','LT','SI','SK','HR','BE','CA','US','CN','BA','RO','HU','ES','PT','NL','DK','NZ'}

def detail_fields(text, article_number=None):
    # OLWO has two detail layouts. Keep both bounded to the main article;
    # never scan the entire page, which also contains accessory origins.
    blocks=[]
    if 'Produktinfos\n' in text:
        blocks.append(re.split(r'\n(?:Downloads|Produktbeschrieb|Zum Zubehör)\n',text.split('Produktinfos\n',1)[1],maxsplit=1)[0])
    article=re.escape(str(article_number).split('.')[0]) if article_number else r'\d+'
    heading=re.search(r'(?:^|\n)Art\.Nr\. '+article+r'\n',text)
    if heading:
        summary=text[heading.end():heading.end()+1500]
        end=re.search(r'\nFilter (?:anzeigen|ausblenden)\n',summary)
        if end:blocks.insert(0,summary[:end.start()])
    result={}
    for block in blocks:
        lines=[s.strip() for s in block.splitlines() if s.strip()]
        for label in ('Herkunft','Holzart'):
            if label in lines and lines.index(label)+1<len(lines):result.setdefault(label,lines[lines.index(label)+1])
    return result

def countries(value):
    tokens=re.split(r'\s*[/,;]\s*',value.strip())
    return list(dict.fromkeys(tokens)) if tokens and all(t in COUNTRIES for t in tokens) else []

def enrich(product):
    if product.get('producer')!='OLWO':return product
    p=dict(product);fields=detail_fields(p.get('product_description',''),p.get('manufacturer_article_number'))
    evidence={'source_id':p.get('source_id'),'source_locator':'Produktinfos des konkreten Artikeldetails'}
    stored=read(FACTS).get('products',{}).get(p.get('id'),{})
    if stored:
        fields={**fields,**stored.get('fields',{})};evidence=stored.get('evidence',{})
        p['additional_source_ids']=list(dict.fromkeys(p.get('additional_source_ids',[])+[s for s in evidence.get('source_ids',[]) if s and s!=p.get('source_id')]))
        if evidence.get('checked_on'):p['facts_checked_on']=evidence['checked_on']
    codes=countries(fields.get('Herkunft',''))
    if codes:
        previous=p.get('origin_region')
        p['origin_countries']=codes;p['origin_evidence']={**evidence,'raw':fields['Herkunft']}
        if previous and previous not in codes:
            p['origin_status']='Quellenkonflikt';p['origin_context']='Gespeicherte Herkunft und Artikeldetail widersprechen sich: '+str(previous)+' / '+fields['Herkunft']
        else:
            p['origin_region']=codes[0] if len(codes)==1 else None
            p['origin_status']='Produktbezogene Anbieterangabe' if len(codes)==1 else 'Mehrere Herkunftsländer'
            p['origin_context']='OLWO-Artikeldetail, Herkunft: '+fields['Herkunft']+('. Keine Zusage für ausschliesslich Schweizer Holz.' if len(codes)>1 else '.')
    if fields.get('Holzart') and not p.get('species'):
        p['species']=re.split(r'\s*/\s*',fields['Holzart']);p['species_evidence']='Explizites Feld Holzart im OLWO-Artikeldetail'
    if stored.get('length_values_mm') and not p.get('length_mm'):
        options=dict(p.get('dimension_options',{}))
        if not options.get('length_mm') or options['length_mm'].get('kind')=='not_resolved':
            options['length_mm']={'kind':'options','values':stored['length_values_mm'],'evidence':stored['evidence']};p['dimension_options']=options
    return p

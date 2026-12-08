"""Strict discovery filters; not the permissive technical research comparison."""
import re
import math

SPECIES=('Fichte','Tanne','Lärche','Douglasie','Kiefer','Arve','Buche','Eiche','Esche','Ahorn','Birke','Erle','Ulme','Robinie','Edelkastanie','Pappel','Föhre','Fichte/Tanne')
LENGTH_OPERATORS={'gte','gt','eq','lte','lt','between'}

def species_names(values):
    result=set()
    for value in values:
        for name in SPECIES:
            if name=='Fichte/Tanne':continue
            if re.search(r'(?<!\w)'+re.escape(name)+r'(?!\w)',str(value),re.I):result.add(name)
    return result

def length_filter(product,value,operator='gte',upper=None):
    """A documented offered value must satisfy the comparator. Unknown is false."""
    if operator not in LENGTH_OPERATORS:raise ValueError('Unbekannter Längenvergleich')
    if operator=='between' and (upper is None or upper<value):raise ValueError('Ungültiger Längenbereich')
    def compare(observed):
        if operator=='between':return value<=observed<=upper
        return {'gte':observed>=value,'gt':observed>value,'eq':math.isclose(observed,value,abs_tol=1e-6),'lte':observed<=value,'lt':observed<value}[operator]
    fixed=product.get('length_mm')
    if fixed is not None:return compare(float(fixed))
    option=product.get('dimension_options',{}).get('length_mm',{})
    if option.get('kind')=='options':return any(compare(float(v)) for v in option.get('values',[]))
    if option.get('kind') not in ('range','maximum','approximate_range'):return False
    low,high=option.get('min'),option.get('max')
    if operator=='between':return low is not None and high is not None and max(float(low),value)<=min(float(high),upper)
    if operator in ('gte','gt'):return high is not None and compare(float(high))
    if operator in ('lte','lt'):return low is not None and compare(float(low))
    return low is not None and high is not None and float(low)<=value<=float(high)

def strict_filter(position,product,dimension_check,length_operator='gte',length_upper=None):
    requested=species_names(re.split(r'[/,]',position.get('species','')))
    if position.get('species') and not requested:return False
    if requested and not requested.intersection(species_names(product.get('species',[]))):return False
    for key,value in position.get('dimensions',{}).items():
        if key=='length_mm':
            if not length_filter(product,float(value),length_operator,length_upper):return False
        elif dimension_check(key,float(value),product,position['type_id'])['status'] in ('unknown','conflict'):return False
    return True

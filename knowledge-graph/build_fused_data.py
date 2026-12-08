"""Build the content-first graph from a pinned original-source snapshot.

To refresh the source snapshot, run build_data.py with KNOWLEDGE_DATA_DIR set
to this directory's source-snapshot folder, then run this script. The two
documented user type decisions remain explicit below; unresolved identities
and type conflicts are never silently resolved.
"""
import argparse
import collections
import datetime
import gzip
import hashlib
import json
import re
import unicodedata
from pathlib import Path

ROOT=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('--repo-commit',help='Repository revision containing the research fusion documentation')
args=parser.parse_args()
source=ROOT/'source-snapshot'
manifest=json.loads((source/'manifest.json').read_text(encoding='utf8'))
original=json.loads(gzip.decompress(b''.join((source/p).read_bytes() for p in manifest['parts'])))
if original['commit']!=manifest['commit']:raise ValueError('Source snapshot manifest mismatch')
old={n['id']:n for n in original['nodes']}; nodes=[]; ids=set()
def add(id,parent,label,kind,group,**kwargs):
    if id in ids:raise ValueError('Duplicate id: '+id)
    ids.add(id); nodes.append({'id':id,'parent':parent,'label':label,'kind':kind,'group':group,**{k:v for k,v in kwargs.items() if v not in ('',None,[],{})}})
def norm(value):
    s=unicodedata.normalize('NFKC',value).strip().casefold()
    return re.sub(r'\s*\([A-Za-zÀ-ž\s.,\-]+\)\s*$','',s).strip('“”"‘’《》 ')
def token(value):return hashlib.sha1(value.encode('utf8')).hexdigest()[:14]
groups=[('people','人物与家族',['人物','家族']),('org','机构与主体',['机构','政治主体']),('works','作品与建筑',['作品','建筑']),('ideas','观念与术语',['观念','术语']),('events','事件与地点',['事件','地点']),('culture','文化与工序',['文化','文明','工序']),('texts','出版与档案',['出版物','档案']),('review','待审与线索',['类型待裁决','跨来源对照','研究主张','关系主张','图示记录'])]
add('root',None,'我的知识库','root','root',description='以研究内容为入口，查看不同文献中的记录与证据。')
for group,label,types in groups:
    add(group,'root',label,'module',group,description=' · '.join(types))
    for typ in types:add('category:'+typ,group,typ,'category',group,description='浏览该类型的来源记录；原有类型和审核状态均保留。')
owner={typ:group for group,_,types in groups for typ in types}
core=set(owner)-{'类型待裁决','跨来源对照','研究主张','关系主张','图示记录'}
records={};papers=collections.defaultdict(list)
for n in original['nodes']:
    k=n['kind'];g=n.get('group','')
    if k=='unit' and g in ('world1','world2'):batch='《世界设计史》'; key=n['id']
    elif k=='card' and g=='book':batch='《装饰艺术运动》（2012）';key='book:'+n['source']
    elif k=='card' and g=='art':
        batch='Art Deco 文献';key='art:'+n['source'];papers[key].append(old[n['parent']]['label'])
    elif k=='candidate' and g in ('papers-cn','papers-en'):batch='设计史文献';key=n['id']
    else:continue
    if key not in records:records[key]={'node':n,'batch':batch}
for key,r in records.items():r['papers']=papers[key]
def cat(n):
    # These are user decisions for the specific existing records, not a general
    # rule that all ambiguous building/design objects have the same identity.
    if norm(n['label'])=='复古主义':return '术语'
    if n['id']=='CR-KU-DH-MD-01-005':return '建筑'
    return n.get('type') if n.get('type') in core else '类型待裁决'
indexed=collections.defaultdict(list)
for key,r in records.items():indexed[(cat(r['node']),norm(r['node']['label']))].append((key,r))
for (typ,name),rows in sorted(indexed.items(),key=lambda x:x[0]):
    group=owner[typ];parent='category:'+typ
    if len(rows)>1:
        parent='name:'+token(typ+'\0'+name)
        add(parent,'category:'+typ,rows[0][1]['node']['label'],'name',group,
            description=f'名称相近的 {len(rows)} 条来源记录，身份是否相同仍需核对。',status='同名待核')
    for key,r in rows:
        n=r['node']; parent_old=old.get(n.get('parent'),{}); chapter=old.get(parent_old.get('parent'),{})
        ctx=' / '.join(v for v in [chapter.get('label') if n['kind']=='unit' else None,parent_old.get('label') if n['kind'] in ('unit','candidate') else None] if v)
        detail=' · '.join(v for v in [r['batch'],ctx,n.get('description')] if v)
        if n['id']=='CR-KU-DH-MD-01-005':detail+='\n归类决定：建筑；保留作品、设计项目标签。'
        if norm(n['label'])=='复古主义' and n.get('type')=='观念':detail+='\n归类决定：从术语入口浏览；原类型观念保留。'
        if r['papers']:detail+='\n关联文献：'+'；'.join(r['papers'])
        add(n['id'],parent,n['label'],n['kind'],group,type=n.get('type'),status=n.get('status'),source=n.get('source'),description=detail,evidence=n.get('evidence'),batch=r['batch'])

# The compare view groups same-name records solely as review leads.
cross=collections.defaultdict(list)
for key,r in records.items():
    name=norm(r['node']['label'])
    if len(name)>1:cross[name].append((key,r))
cross={k:v for k,v in cross.items() if len({r['batch'] for _,r in v})>1}
for name,rows in sorted(cross.items()):
    cmp='compare:'+token(name)
    add(cmp,'category:跨来源对照',rows[0][1]['node']['label'],'comparison','review',status='同名待核',
        description=f'{len(rows)} 条跨来源同名线索，需核对指称和证据，不能仅凭同名认定为同一对象。',source='06-research/knowledge-fusion/跨来源对照.md')
    for key,r in rows:
        n=r['node'];add('compare-ref:'+token(name+'\0'+key),cmp,n['label'],'reference','review',type=n.get('type'),status=n.get('status'),source=n.get('source'),
            description=r['batch']+'；原记录 '+n['id']+'。'+(n.get('description') or ''),evidence=n.get('evidence'),batch=r['batch'])

for kind,category in [('claim','研究主张'),('relation','关系主张'),('figure','图示记录')]:
    for n in original['nodes']:
        if n['kind']!=kind:continue
        parent=old.get(n.get('parent'),{})
        add(n['id'],'category:'+category,n['label'],kind,'review',type=n.get('type'),status=n.get('status'),source=n.get('source'),
            description=' · '.join(x for x in [parent.get('label'),n.get('description')] if x),evidence=n.get('evidence'))
parents={n['parent'] for n in nodes if n.get('parent')}
for n in nodes:n['expandable']=n['id'] in parents
semantic=[e for e in original['semantic_links'] if e['source'] in ids and e['target'] in ids]
data={'repository':original['repository'],'commit':args.repo_commit or original['commit'],'source_commit':original['commit'],
      'generated_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'nodes':nodes,'semantic_links':semantic,
      'stats':{'object_records':len(records),'cross_groups':len(cross),'world_units':original['stats']['world_units'],
               'world_relations':len(semantic),'world_figures':original['stats']['world_figures'],
               'book_cards':original['stats']['book_cards'],'papers':original['stats']['papers'],
               'formal_cards':original['stats']['formal_cards'],'paper_candidates':original['stats']['paper_candidates'],
               'paper_claims':original['stats']['paper_claims'],'paper_relations':original['stats']['paper_relations'],
               'unclassified':sum(cat(r['node'])=='类型待裁决' for r in records.values())}}
payload=(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8')
packed=gzip.compress(payload,compresslevel=9,mtime=0);target=ROOT/'data';target.mkdir(exist_ok=True)
for oldfile in target.glob('part-[0-9][0-9][0-9].bin'):oldfile.unlink()
parts=[]
for i in range(0,len(packed),400000):
    name=f'part-{len(parts)+1:03d}.bin';(target/name).write_bytes(packed[i:i+400000]);parts.append(name)
(target/'manifest.json').write_text(json.dumps({'commit':data['commit'],'source_commit':data['source_commit'],'encoding':'gzip','parts':parts},ensure_ascii=False)+'\n',encoding='utf8',newline='\n')
print(json.dumps({'nodes':len(nodes),'stats':data['stats'],'bytes':len(payload),'compressed':len(packed),'parts':len(parts),'snapshot':data['commit']},ensure_ascii=False))

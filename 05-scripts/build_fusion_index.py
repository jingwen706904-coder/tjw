"""Build a content-first research index from the published graph snapshot.

Run with --repo pointing to a checkout and --output pointing to a new, empty
directory. Output is generated for review; it never edits source materials.
"""
import argparse
import collections
import gzip
import hashlib
import json
import posixpath
import re
import unicodedata
from pathlib import Path
from urllib.parse import quote

parser=argparse.ArgumentParser()
parser.add_argument('--repo',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args()
out=args.output
if out.exists() and any(out.iterdir()): raise SystemExit('Output must be an empty directory')
out.mkdir(parents=True,exist_ok=True)
data_dir=args.repo/'knowledge-graph'/'data'
manifest=json.loads((data_dir/'manifest.json').read_text(encoding='utf8'))
data=json.loads(gzip.decompress(b''.join((data_dir/p).read_bytes() for p in manifest['parts'])))
if manifest['commit']!=data['commit']: raise SystemExit('Snapshot mismatch')
nodes=data['nodes']; lookup={n['id']:n for n in nodes}
assert len(lookup)==len(nodes)
records={}; papers=collections.defaultdict(list)
for n in nodes:
    k=n['kind'];g=n.get('group','')
    if k=='unit' and g in ('world1','world2'): batch='世界设计史'
    elif k=='card' and g=='book': batch='装饰艺术运动（2012）'
    elif k=='card' and g=='art':
        batch='Art Deco 20 篇';papers[n['source']].append(lookup[n['parent']]['label'])
    elif k=='candidate' and g in ('papers-cn','papers-en'): batch='设计史 16 篇'
    else:continue
    identity=batch+':'+(n['source'] if k=='card' else n['id'])
    if identity in records:continue
    parent=lookup.get(n.get('parent'),{}); chapter=lookup.get(parent.get('parent'),{})
    records[identity]={'id':n['id'],'name':n['label'],'original_type':n.get('type') or '未标注',
        'status':n.get('status') or '未标注','batch':batch,'source':n['source'],
        'context':parent.get('label','') if k in ('unit','candidate') else '',
        'chapter':chapter.get('label','') if k=='unit' else '',
        'excerpt':n.get('evidence',''),'description':n.get('description','')}
for r in records.values():
    if r['batch']=='Art Deco 20 篇':r['papers']=papers[r['source']]
counts=collections.Counter(r['batch'] for r in records.values())

types=['人物','机构','作品','出版物','术语','事件','观念','地点','建筑','政治主体','文化','工序','档案','文明','家族']
def norm(s):
    s=unicodedata.normalize('NFKC',s).strip().casefold()
    s=re.sub(r'\s*\([A-Za-zÀ-ž\s.,\-]+\)\s*$','',s)
    return s.strip('“”"‘’《》 ')
def category(r):
    if norm(r['name'])=='复古主义':return '术语'
    if r['id']=='CR-KU-DH-MD-01-005':return '建筑'
    return r['original_type'] if r['original_type'] in types else '类型待裁决'
def esc(s):return str(s or '—').replace('|','／').replace('\n',' ').replace('\r',' ')
def write(path,text):
    p=out/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(text,encoding='utf8',newline='\n')
def link(source, page, label):
    # Output is copied to 06-research/knowledge-fusion, while source paths are repository-root relative.
    repo_page=posixpath.join('06-research/knowledge-fusion',str(page).replace('\\','/'))
    rel=posixpath.relpath(source,posixpath.dirname(repo_page))
    return '['+esc(label)+']('+quote(rel,safe='/.-_~')+')'
def row(r,page):
    ctx=' / '.join(v for v in [r['chapter'],r['context']] if v)
    display=r['name']+((' · '+ctx) if ctx else '')
    if r['id']=='CR-KU-DH-MD-01-005':display+='（附标签：作品、设计项目）'
    if norm(r['name'])=='复古主义' and r['original_type']=='观念':display+='（用户指定统一入口：术语）'
    return '| '+esc(display)+' | '+esc(r['batch'])+' | '+esc(r['original_type'])+' | '+esc(r['status'])+' | '+link(r['source'],page,r['id'])+' |'

bytype=collections.defaultdict(list)
for r in records.values():bytype[category(r)].append(r)
order=types+['类型待裁决']; pages={}
for typ in order:
    rows=sorted(bytype[typ],key=lambda r:(norm(r['name']),r['batch'],r['id']))
    chunks=[rows[i:i+220] for i in range(0,len(rows),220)]
    pages[typ]=[]
    for i,items in enumerate(chunks,1):
        path=Path('分类')/typ/f'{i:03}.md'; pages[typ].append(path)
        parts=[f'# {typ} · 第 {i} 页','',f'共 {len(rows)} 条原始记录，本页 {len(items)} 条。按名称排序；每行保留独立来源、原类型与原状态，名称相同不等于确认是同一对象。','', '[返回融合总入口](../../README.md) · [跨来源待审对照](../../跨来源对照.md)','','| 名称与原有上下文 | 来源批次 | 原类型 | 原状态 | 来源及记录编号 |','|---|---|---|---|---|']
        parts.extend(row(r,path) for r in items)
        write(path,'\n'.join(parts)+'\n')

cross=collections.defaultdict(list)
for r in records.values():
    key=norm(r['name'])
    if len(key)>1:cross[key].append(r)
cross={k:v for k,v in cross.items() if len({r['batch'] for r in v})>1}
path=Path('跨来源对照.md')
parts=['# 跨来源同名待审对照','',f'依据已有提取记录自动找到 **{len(cross)} 组**跨批次同名线索。仅供对照，不是同一实体已经确认；不同状态保持原样。英文名括注、全角/半角及引号经有限标准化，别名和翻译差异可能遗漏。','','[返回融合总入口](README.md)','','## 已人工指出的口径差异','', '- **复古主义**：用户指定统一研究入口归入“术语”；《装饰艺术运动》原类型“观念”与《世界设计史》原类型“术语”照常列出，来源说法未覆盖。', '- **美术建筑**：观念与术语／理论保留各自原类型，等待用户进一步决定。', '- **1925 年巴黎博览会中国馆大门设计**：用户指定归入“建筑”，并保留“作品”“设计项目”标签；它与中国馆整体建筑不能直接视为同一对象。', '']
for key,rows in sorted(cross.items()):
    parts += [f'## {esc(key)}','', '| 名称与原有上下文 | 来源批次 | 原类型 | 原状态 | 来源及记录编号 |','|---|---|---|---|---|']
    parts.extend(row(r,path) for r in sorted(rows,key=lambda r:(r['batch'],r['id'])))
    parts.append('')
write(path,'\n'.join(parts))

claims=[n for n in nodes if n['kind']=='claim']; relations=[n for n in nodes if n['kind']=='relation']; figures=[n for n in nodes if n['kind']=='figure']
for title,filename,items in [('研究主张（16 篇待审）','研究主张.md',claims),('关系主张（16 篇待审）','关系主张.md',relations),('图示记录（世界设计史）','图示记录.md',figures)]:
    path=Path(filename); parts=[f'# {title}','',f'共 {len(items)} 条。保留原来源与状态；图示记录不等同于仓库中存在图片原件。','','[返回融合总入口](README.md)','','| 记录 | 原类型 | 原状态 | 来源及编号 |','|---|---|---|---|']
    for n in items:
        parts.append('| '+esc(n['label'])+' | '+esc(n.get('type'))+' | '+esc(n.get('status'))+' | '+link(n['source'],path,n['id'])+' |')
    write(path,'\n'.join(parts)+'\n')
links=data['semantic_links']; bychapter=collections.defaultdict(list)
for edge in links:bychapter[edge['id'][:4]].append(edge)
relpages=[]
for ch,edges in sorted(bychapter.items()):
    path=Path('书中关系')/(ch+'.md');relpages.append(path)
    parts=[f'# 世界设计史 · {ch} · 关系记录','',f'共 {len(edges)} 条；保留原批次谓词和端点。这是来源批次的关系线索，不自动升级为统一关系。','','[返回融合总入口](../README.md)','','| 主体 | 原谓词 | 客体 | 原状态与来源 |','|---|---|---|---|']
    for e in edges:
        a=lookup[e['source']];b=lookup[e['target']]
        parts.append('| '+esc(a['label'])+'（'+esc(a.get('status'))+'） | '+esc(e.get('predicate'))+' | '+esc(b['label'])+'（'+esc(b.get('status'))+'） | '+esc(e.get('status'))+' · '+link(e['source_path'],path,e['id'])+' |')
    write(path,'\n'.join(parts)+'\n')

parts=['# 以研究内容为中心的知识汇总','',f'基于仓库知识图谱已提取的数据快照 `{data["commit"]}`。以下为统一研究入口；每条资料仍保留原有来源、原类型与状态，同名对照不自动合并实体。','','## 按内容分类','', '| 分类入口 | 记录数 | 分页 |','|---|---:|---|']
for typ in order:
    page_links=' · '.join('['+str(i)+']('+quote(p.as_posix(),safe='/.-_~')+')' for i,p in enumerate(pages[typ],1)) or '—'
    parts.append(f'| {typ} | {len(bytype[typ])} | {page_links} |')
parts+=['',f'合计 **{len(records)} 条来源对象记录**：世界设计史 {counts["世界设计史"]}、书批次 {counts["装饰艺术运动（2012）"]}、Art Deco 文献卡 {counts["Art Deco 20 篇"]}、设计史文献对象候选 {counts["设计史 16 篇"]}。多次出现的同一名称仍按原记录分别计数，不等于去重后的实体数。','','## 跨来源、主张、关系与图示','',f'- [跨来源待审对照](跨来源对照.md)：{len(cross)} 组同名线索，保留原类型和状态。',f'- [研究主张](研究主张.md)：{len(claims)} 条，来自 16 篇设计史文献，原状态待审。',f'- [关系主张](关系主张.md)：{len(relations)} 条，来自 16 篇设计史文献，原状态待审。',f'- [图示记录](图示记录.md)：{len(figures)} 条，来自世界设计史；不等于有图片原件。',f'- 世界设计史关系记录共 {len(links)} 条，按章节浏览：'+' · '.join('['+p.stem+']('+p.as_posix()+')' for p in relpages),'- Art Deco 文献批次：[111 条陈述判读](../../03-knowledge/evidence/_claim_reviews.jsonl) · [示例图](../../03-knowledge/evidence/figures/README.md) · [关系复核](../../04-processing/pools/relation-review.md)。','- 2012 年书批次：[第 1 章关系表](../../batches/book-2012/04-processing/relations-ch1.md) · [第 1 章图注索引](../../batches/book-2012/03-knowledge/figures/ch1.md) · [证据表](../../batches/book-2012/03-knowledge/evidence/)。这些原有资料通过入口汇总，尚未逐条抽取进上面的图示和关系清单。','','## 使用边界','', '- “类型待裁决”保留原始候选表述；已有 KDS 类型仅用于浏览归类，不表示用户已选择全库正式类型基线。', '- 复古主义按用户决定归入“术语”，保留来源“观念”；中国馆大门设计按用户决定归入“建筑”，附作品和设计项目标签。美术建筑保留原类型待定。', '- 未修改原卡、证据、原文、原状态；人工来源对照仍见[既有对照](../../03-knowledge/candidates/design-history-16/CROSS-BATCH-MATCHES.md)。', '- 图谱原数据只是现有提取快照，不能保证覆盖所有原文主张、图片和其他文件；图谱网页也不会因本索引自动更新。', '', '[本次融合说明](融合说明.md) · [返回研究总入口](../README.md)']
write('README.md','\n'.join(parts)+'\n')
write('融合说明.md',f'''# 本次分类与汇总说明

## 改变

1. 新建本研究融合层，统一按内容浏览；汇总 {len(records)} 条已有对象记录，并保留所有来源、原类型和原状态。
2. 按用户决定：复古主义统一从术语入口查找，保留书批次原“观念”标注；1925 年巴黎博览会中国馆大门设计归入建筑，另保留作品和设计项目标签。
3. 美术建筑暂不统一类型；其他复合类型按原始文本集中在“类型待裁决”，供用户逐项决策。
4. 跨批次同名但未确定同一的 {len(cross)} 组记录形成对照入口；没有删除或强制合并任何原记录。不同批次状态不改变。
5. 汇集既有 {len(claims)} 条论文主张、{len(relations)} 条论文关系候选、{len(figures)} 条世界设计史图示记录、{len(links)} 条世界设计史关系记录；其他批次的证据和图示仍在原来源目录。

## 实际范围和限制

- 数据来自知识图谱现有快照 `{data['commit']}`，不是将原文重新完整提取。原文未被提取的内容不会凭空出现；各批原有完整性限制继续适用。
- 研究入口的同名项是检索分组而非身份认定；同一本书内多处相同名称也各自保留，等待进一步消歧和证据对照。
- 已有图片缺失仍然缺失，不能从图注推断原图；正式类型基线仍未选定，不产生正式知识元或关系的新认定。
- 原有仓库文件位置、书籍批次、证据与来源不移动；可视化图谱尚未更新。
''')
print(json.dumps({'snapshot':data['commit'],'records':len(records),'categories':{k:len(bytype[k]) for k in order},'cross_source_groups':len(cross),'cross_source_records':sum(len(v) for v in cross.values()),'claims':len(claims),'relation_claims':len(relations),'figures':len(figures),'world_relations':len(links),'files':len(list(out.rglob('*.md')))},ensure_ascii=False))

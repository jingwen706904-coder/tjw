(() => {
  'use strict';
  const COLORS = {
    people:'#a7e6bd', org:'#8cd9ce', works:'#b8dfd7', ideas:'#e7b4ca',
    events:'#ec97b6', culture:'#bccdab', texts:'#a9d8e6', review:'#e4afaf', root:'#a8f3cb'
  };
  const PAGE_SIZE = 8;
  const REPO = 'https://github.com/jingwen706904-coder/tjw';
  const $ = id => document.getElementById(id);
  const curatedIds = new Set((window.atlasRelations?.topics || []).flatMap(topic => topic.nodes.map(([id]) => id)));
  const svg = d3.select('#graph');
  const viewport = svg.append('g').attr('class', 'viewport');
  const dialLayer = viewport.append('g');
  const treeLayer = viewport.append('g');
  const relationLayer = viewport.append('g');
  const labelLayer = viewport.append('g');
  const nodeLayer = viewport.append('g');
  let data, byId, children, simulation, nodes = [], relations = [], positionCache = new Map();
  let expanded = new Set(['root']), limits = new Map(), required = new Map();
  let selected = 'root', highlighted = null, width = 800, height = 700, searchTimer;
  let followedId = null;

  const zoom = d3.zoom().scaleExtent([0.0001, 10000]).clickDistance(3).on('start.follow', event => {
    if (event.sourceEvent) releaseCamera();
  }).on('zoom', event => {
    viewport.attr('transform', event.transform);
    $('zoom-level').textContent = `${Math.round(event.transform.k * 100)}%`;
  });
  svg.call(zoom).on('dblclick.zoom', null).on('click.follow', event => {
    if (!nodes.length || event.defaultPrevented || event.target.closest('.node')) return;
    const view = d3.zoomTransform(svg.node());
    const [x,y] = view.invert(d3.pointer(event, svg.node()));
    follow({x,y});
  });

  function releaseCamera() {
    svg.interrupt('follow').interrupt();
    simulation?.on('tick.follow', null);
    followedId = null;
  }
  function follow(target, targetScale) {
    releaseCamera();
    followedId = target.id ?? null;
    const start = d3.zoomTransform(svg.node());
    const [fromX, fromY] = start.invert([width / 2, height / 2]);
    const scale = d3.interpolateNumber(start.k, targetScale ?? Math.max(start.k, Math.min(1.8, Math.max(1.2, start.k * 1.22))));
    function frame(t) {
      // Read live positions while the force layout settles around the selected branch.
      const x = fromX + (target.x - fromX) * t;
      const y = fromY + (target.y - fromY) * t;
      svg.call(zoom.transform, d3.zoomIdentity.translate(width / 2, height / 2).scale(scale(t)).translate(-x, -y));
    }
    function track() {
      if (target.id) simulation.on('tick.follow', () => frame(1));
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { frame(1); track(); }
    else svg.transition('follow').duration(460).tween('camera', () => frame).on('end', track);
  }
  function followNode(id) {
    const target = nodes.find(n => n.id === id);
    if (!target) return;
    follow(target);
    const stage = $('graph-stage'), bounds = stage.getBoundingClientRect();
    const center = bounds.top + bounds.height / 2;
    if (center < 0 || center > innerHeight) stage.scrollIntoView({block:'center', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  }

  function color(id) { return COLORS[id] || '#bfded3'; }
  function circleFill(node) {
    if (node.depth < 2) return `url(#grad-${node.group})`;
    if (node.kind === 'more') return '#12272d';
    const fill = d3.color(color(node.group));
    fill.opacity = node.depth === 2 ? .14 : node.depth === 3 ? .28 : .11;
    return fill.formatRgb();
  }
  function sourceUrl(path) { return path ? `${REPO}/blob/${data.commit}/${path.split('/').map(encodeURIComponent).join('/')}` : REPO; }
  function safeText(value) { return String(value ?? ''); }
  function prettyStatus(status) {
    return ({admit: '已纳入（书批次标记）', pending: '待审', reject: '未纳入', '待审候选': '待审候选', '待审主张': '待审主张', '待审关系': '待审关系', '知识卡': '知识卡'})[status] || status || '';
  }
  function appendText(parent, tag, text, className) {
    const el = document.createElement(tag); if (className) el.className = className; el.textContent = safeText(text); parent.appendChild(el); return el;
  }
  function countChildren(id) { return (children.get(id) || []).length; }
  function size(node) {
    if (node.id === 'root') return 57;
    if (node.kind === 'module') return 39;
    if (node.kind === 'more') return 22;
    if (node.kind === 'chapter' || node.kind === 'paper' || node.kind === 'category') return 28;
    if (node.kind === 'section') return 24;
    return 18;
  }
  function shortLabel(value, n = 8) {
    value = safeText(value).replace(/\s+/g, ' ').trim();
    return value.length > n ? value.slice(0, n - 1) + '…' : value;
  }
  function labelParts(node) {
    if (node.id === 'root') return ['我的', '知识库'];
    if (node.kind === 'module') return [shortLabel(node.label, 9)];
    return [shortLabel(node.label, node.kind === 'more' ? 6 : node.radius <= 28 ? 6 : 8)];
  }
  function buildVisible() {
    const result = [], treeLinks = [];
    function visit(id, depth) {
      const raw = byId.get(id); if (!raw) return;
      const existing = positionCache.get(id) || {};
      const node = {...raw, depth, ...existing};
      node.radius = size(node); result.push(node);
      if (!expanded.has(id)) return;
      const all = children.get(id) || [];
      const limit = limits.get(id) ?? PAGE_SIZE;
      const pinned = required.get(id) || new Set();
      const shown = all.filter((child, i) => i < limit || pinned.has(child));
      for (const child of shown) { treeLinks.push({source: id, target: child}); visit(child, depth + 1); }
      if (shown.length < all.length) {
        const moreId = `more:${id}`;
        const old = positionCache.get(moreId) || {};
        const more = {id: moreId, parent: id, group: raw.group, kind: 'more', label: `还有 ${all.length - shown.length} 项`, radius: 22, depth: depth + 1, ...old};
        result.push(more); treeLinks.push({source: id, target: moreId});
      }
    }
    visit('root', 0);
    const visible = new Set(result.map(n => n.id));
    const cross = (data.semantic_links || []).filter(r => visible.has(r.source) && visible.has(r.target));
    return {result, treeLinks, cross};
  }
  function segmentLines(node) {
    const parts = labelParts(node); const text = d3.select(this).select('text.node-label'); text.selectAll('*').remove();
    parts.forEach((part, i) => text.append('tspan').attr('x', 0).attr('dy', i ? '1.1em' : `${-(parts.length - 1) * .48}em`).text(part));
  }
  function update() {
    if (simulation) simulation.stop();
    nodes.forEach(n => positionCache.set(n.id, {x:n.x, y:n.y, vx:n.vx, vy:n.vy}));
    const visible = buildVisible(); nodes = visible.result; relations = visible.cross;
    const visibleMap = new Map(nodes.map(n => [n.id, n]));
    const rootNode = visibleMap.get('root');
    nodes.forEach((n, i) => {
      if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) {
        const parent = visibleMap.get(n.parent) || rootNode;
        const angle = i * 2.399963; const distance = n.kind === 'module' ? 210 : 85;
        n.x = (parent?.x ?? width / 2) + Math.cos(angle) * distance;
        n.y = (parent?.y ?? height / 2) + Math.sin(angle) * distance;
      }
      n.fx = null; n.fy = null;
    });
    const roseModules = new Set(['ideas', 'events', 'review', 'texts']);
    const tree = treeLayer.selectAll('line').data(visible.treeLinks, d => `${d.source.id ?? d.source}-${d.target.id ?? d.target}`).join('line')
      .attr('class', d => d.source !== 'root' ? 'tree-line' : 'tree-line spoke' + (roseModules.has(d.target) ? ' rose-spoke' : ''));
    const cross = relationLayer.selectAll('line').data(relations, d => d.id).join('line').attr('class', 'semantic-line');
    const crossLabels = labelLayer.selectAll('text').data(relations.filter(r => r.predicate), d => d.id).join('text').attr('class','line-label').text(d => d.predicate);
    const selection = nodeLayer.selectAll('g.node').data(nodes, d => d.id).join(
      enter => {
        const g = enter.append('g').attr('class','node').attr('tabindex', 0).attr('role','button');
        g.append('circle').attr('class','highlight-ring');
        g.append('circle').attr('class','node-shadow');
        g.append('circle').attr('class','main-circle');
        g.filter(d => d.depth === 2 && d.kind !== 'more').append('circle')
          .attr('class','category-inner-ring').attr('r',d => d.radius - 4.5)
          .attr('fill','none').attr('stroke',d => color(d.group)).attr('stroke-width',1)
          .attr('pointer-events','none').attr('aria-hidden','true');
        g.append('circle').attr('class','root-inner');
        g.append('text').attr('class','node-label');
        g.append('text').attr('class','node-sub');
        g.append('title');
        return g;
      }, update => update, exit => exit.remove()
    );
    selection.attr('class', d => `node ${d.id === 'root' ? 'is-root' : ''} ${d.radius < 35 ? 'small' : ''} ${d.id === highlighted ? 'is-highlight' : ''}`)
      .attr('aria-label', d => `${d.label}${d.expandable ? (expanded.has(d.id) ? '，点击折叠' : '，点击展开') : ''}`)
      .attr('aria-expanded', d => d.expandable ? String(expanded.has(d.id)) : null)
      .on('click', (event,d) => { event.stopPropagation(); if (!event.defaultPrevented) selectNode(d, true); })
      .on('keydown', (event,d) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectNode(d, true); } });
    selection.select('circle.highlight-ring').attr('r', d => d.radius + 7);
    selection.select('circle.node-shadow').attr('r', d => d.radius + 9).attr('fill', d => color(d.group)).attr('opacity', d => d.kind === 'module' || d.id === 'root' ? .08 : .03);
    selection.select('circle.main-circle').attr('r', d => d.radius).attr('fill', circleFill)
      .attr('stroke', d => color(d.group))
      .attr('stroke-width', d => d.kind === 'more' || d.depth === 2 ? 3 : d.depth >= 4 ? 1.8 : 1.5)
      .attr('stroke-dasharray', d => d.depth >= 4 && d.kind !== 'more' ? '3.5 2.5' : null)
      .attr('filter', d => d.radius >= 35 ? 'url(#node-glow)' : null);
    selection.select('circle.root-inner').attr('r',d=>d.id==='root'?40:0).attr('fill','#102b2e')
      .attr('stroke','#a1d9c4').attr('stroke-opacity',.5).attr('pointer-events','none');
    selection.each(segmentLines);
    selection.select('text.node-sub').attr('y', d => d.id === 'root' ? 25 : d.radius >= 35 ? 16 : d.radius >= 24 ? 14 : 12)
      .text(d => d.kind === 'more' ? '+' : countChildren(d.id) ? `${countChildren(d.id)} 项 ${expanded.has(d.id) ? '−' : '+'}` : '');
    selection.select('title').text(d => d.label);
    selection.call(d3.drag().clickDistance(3).on('start', (event,d) => {
      releaseCamera();
      if (!event.active) simulation.alphaTarget(.18).restart(); d.fx=d.x; d.fy=d.y;
    }).on('drag', (event,d) => { d.fx=event.x; d.fy=event.y; }).on('end', (event,d) => {
      if (!event.active) simulation.alphaTarget(0); d.fx=null; d.fy=null;
    }));
    simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(visible.treeLinks).id(d => d.id).distance(d => d.source.id === 'root' ? Math.min(width,height)*.31 : d.target.depth===2 ? 120 : 75).strength(.32))
      .force('charge', d3.forceManyBody().strength(d => d.id==='root' ? -850 : d.kind==='module' ? -520 : -125))
      .force('collide', d3.forceCollide().radius(d => d.radius + (d.kind==='module'? 17 : 10)).iterations(3))
      .force('centerX', d3.forceX(width/2).strength(d => d.id==='root' ? .22 : .015))
      .force('centerY', d3.forceY(height/2+10).strength(d => d.id==='root' ? .22 : .015))
      .force('radial', d3.forceRadial(d => d.kind==='module' ? Math.min(width,height)*.32 : 0, width/2,height/2+10).strength(d => d.kind==='module' ? .15 : 0))
      .velocityDecay(.34).alpha(.8).on('tick', () => {
        tree.attr('x1',d=>d.source.x).attr('y1',d=>d.source.y).attr('x2',d=>d.target.x).attr('y2',d=>d.target.y);
        cross.attr('x1',d=>visibleMap.get(d.source)?.x).attr('y1',d=>visibleMap.get(d.source)?.y).attr('x2',d=>visibleMap.get(d.target)?.x).attr('y2',d=>visibleMap.get(d.target)?.y);
        crossLabels.attr('x',d=>(visibleMap.get(d.source).x+visibleMap.get(d.target).x)/2).attr('y',d=>(visibleMap.get(d.source).y+visibleMap.get(d.target).y)/2);
        selection.attr('transform',d=>`translate(${d.x},${d.y})`);
      });
  }
  function defineGradients() {
    const defs = svg.append('defs');
    for (const [key,value] of Object.entries(COLORS)) {
      const gradient = defs.append('radialGradient').attr('id',`grad-${key}`).attr('cx','30%').attr('cy','20%').attr('r','85%');
      gradient.append('stop').attr('offset','0%').attr('stop-color',value).attr('stop-opacity',.38);
      gradient.append('stop').attr('offset','72%').attr('stop-color',value).attr('stop-opacity',.2);
      gradient.append('stop').attr('offset','100%').attr('stop-color',value).attr('stop-opacity',.11);
    }
    const filter=defs.append('filter').attr('id','node-glow').attr('x','-80%').attr('y','-80%').attr('width','260%').attr('height','260%');
    filter.append('feGaussianBlur').attr('in','SourceAlpha').attr('stdDeviation','7').attr('result','blur');
    filter.append('feOffset').attr('in','blur').attr('dy','5').attr('result','shadow');
    filter.append('feComponentTransfer').append('feFuncA').attr('type','linear').attr('slope','.27');
    const merge=filter.append('feMerge');merge.append('feMergeNode');merge.append('feMergeNode').attr('in','SourceGraphic');
  }
  function illustrationsFor(node) {
    const catalog = window.atlasIllustrations;
    if (!catalog) return [];
    const grouped = node.kind === 'name' || node.kind === 'comparison';
    const ids = grouped ? children.get(node.id) || [] : [node.id];
    const items = new Map();
    for (const id of ids) {
      const record = catalog.records[id];
      if (!record) continue;
      for (const key of record.images) {
        if (!items.has(key) || (!items.get(key).summary && record.summary)) {
          items.set(key, {key, ...catalog.assets[key], summary:record.summary, record:byId.get(id)});
        }
      }
    }
    return [...items.values()];
  }
  function imageSource(item) {
    return window.atlasImagePreviews?.[item.key] || '../' + item.path.split('/').map(encodeURIComponent).join('/');
  }
  function openIllustration(node, items, index) {
    const dialog = document.createElement('dialog');
    dialog.className = 'illustration-dialog';
    dialog.setAttribute('aria-label',node.label + '的配图');
    const close = appendText(dialog,'button','关闭','illustration-close');
    close.type = 'button';
    close.onclick = () => dialog.close();
    appendText(dialog,'h3',node.label);
    const explanation = window.atlasIllustrations.records[node.id]?.summary || node.description;
    if (explanation) appendText(dialog,'p',explanation,'illustration-explanation');
    drawGallery(dialog,node,items,index,true);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.addEventListener('click',event=>{
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  }
  function drawGallery(container, node, items, index = 0, enlarged = false) {
    const gallery = document.createElement('section');
    gallery.className = 'node-gallery';
    gallery.setAttribute('aria-label','节点配图');
    container.appendChild(gallery);
    const header = document.createElement('div');
    header.className = 'gallery-header';
    gallery.appendChild(header);
    appendText(header,'strong','配图');
    const counter = appendText(header,'span','');
    if (items.length > 1) {
      for (const [label,mark,step] of [['上一张','‹',-1],['下一张','›',1]]) {
        const control = appendText(header,'button',mark);
        control.type = 'button';
        control.setAttribute('aria-label',label);
        control.onclick = () => {index = (index + step + items.length) % items.length; display();};
      }
    }
    const figure = document.createElement('figure');
    gallery.appendChild(figure);
    const frame = document.createElement(enlarged ? 'div' : 'button');
    frame.className = 'gallery-frame';
    if (!enlarged) {
      frame.type = 'button';
      frame.setAttribute('aria-label','放大查看配图');
      frame.onclick = () => openIllustration(node,items,index);
    }
    figure.appendChild(frame);
    const caption = appendText(figure,'figcaption','');
    const context = appendText(gallery,'p','','gallery-context');
    const source = appendText(gallery,'a','','gallery-source');
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    function display() {
      const item = items[index];
      const img = new Image();
      img.alt = item.caption;
      img.onerror = () => {if (img.parentNode === frame) frame.textContent = '图片加载失败，可点击下方图注来源。';};
      frame.replaceChildren(img);
      img.src = imageSource(item);
      counter.textContent = items.length > 1 ? (index+1) + ' / ' + items.length : '';
      caption.textContent = item.caption;
      context.hidden = !(item.record.id !== node.id && item.summary);
      context.textContent = context.hidden ? '' : (item.record.batch || '来源记录') + '：' + item.summary;
      source.textContent = item.credit + ' · 图注 ↗';
      source.href = sourceUrl(item.source) + '?plain=1#L' + item.line;
    }
    display();
  }
  function showDetail(node) {
    document.querySelector('.mobile-illustration')?.remove();
    const panel=$('detail-panel'); panel.replaceChildren();
    const box=document.createElement('div');box.className='detail-content';panel.appendChild(box);
    const names={root:'知识库',module:'探索模块',chapter:'书籍章节',section:'小节',paper:'文献',unit:'知识记录',card:'知识卡',candidate:'对象候选',claim:'研究主张',relation:'关系线索',figure:'图示记录',category:'分类',name:'同名记录 · 待核',comparison:'跨来源 · 待核',reference:'原来源记录'};
    appendText(box,'span',names[node.kind] || '知识节点','detail-tag');
    appendText(box,'h3',node.label);
    const lines=[]; if(node.type) lines.push(`原类型：${node.type}`); if(node.status) lines.push(`原状态：${prettyStatus(node.status)}`); if(node.description) lines.push(node.description);
    if(!lines.length) lines.push(countChildren(node.id)?`包含 ${countChildren(node.id)} 个下级条目，点击节点展开。`:'选择来源查看完整内容。');
    const items = illustrationsFor(node);
    appendText(box,'p',lines.join('\n'));
    if (items.length) {
      const summary = window.atlasIllustrations.records[node.id]?.summary;
      if (summary) appendText(box,'p',summary,'illustration-summary');
      drawGallery(box,node,items);
      const shortcut = appendText(document.querySelector('.graph-card'),'button','查看配图','mobile-illustration');
      shortcut.type = 'button';
      shortcut.onclick = () => openIllustration(node,items,0);
    }
    if(node.evidence) appendText(box,'div',`原文线索：${node.evidence}`,'evidence');
    const links=document.createElement('div');links.className='detail-links';box.appendChild(links);
    if(node.source){const a=document.createElement('a');a.href=sourceUrl(node.source);a.target='_blank';a.rel='noopener noreferrer';a.textContent='查看 GitHub 来源 ↗';links.appendChild(a);}
    if(curatedIds.has(node.id)){
      const url = new URL($('relations-nav').href);
      url.searchParams.set('node',node.id);
      const link = appendText(links,'a','查看关系辨析 ↗');
      link.href = url;
    }
    if(node.expandable){const button=document.createElement('button');button.type='button';button.textContent=expanded.has(node.id)?'收起下级':'展开下级';button.addEventListener('click',()=>selectNode(node,true));links.appendChild(button);}
  }
  function selectNode(node, toggle) {
    if(node.kind==='more'){
      const previous = new Set(nodes.map(n=>n.id));
      limits.set(node.parent,(limits.get(node.parent)||PAGE_SIZE)+PAGE_SIZE);
      update();
      const next = nodes.find(n=>n.parent===node.parent && !previous.has(n.id));
      followNode(next?.id ?? node.parent);
      return;
    }
    selected=node.id;highlighted=null;
    if(toggle && node.expandable){if(expanded.has(node.id)) expanded.delete(node.id);else expanded.add(node.id);update();}
    else nodeLayer.selectAll('.node').classed('is-highlight',false);
    showDetail(node);
    followNode(node.id);
  }
  function focusNode(id, highlight = true) {
    const target=byId.get(id);if(!target)return;
    let cur=target;
    while(cur?.parent){expanded.add(cur.parent);if(!required.has(cur.parent))required.set(cur.parent,new Set());required.get(cur.parent).add(cur.id);cur=byId.get(cur.parent);}
    selected=id;highlighted=highlight?id:null;update();showDetail(target);
    followNode(id);
  }
  function renderModuleList(){
    const holder=$('module-list');holder.replaceChildren();
    (children.get('root')||[]).forEach(id=>{const n=byId.get(id);const b=document.createElement('button');b.type='button';b.className='module-item';b.style.setProperty('--glow',`${color(id)}22`);
      const dot=document.createElement('i');dot.style.background=color(id);b.appendChild(dot);appendText(b,'span',n.label);appendText(b,'small',countChildren(id));b.addEventListener('click',()=>{expanded.add(id);focusNode(id,false);});holder.appendChild(b);});
  }
  function setupSearch(){
    const input=$('search'), list=$('search-results'); let results=[]; let active=-1;
    function hide(){list.hidden=true;active=-1;}
    function choose(i){if(!results[i])return;input.value=results[i].label;hide();focusNode(results[i].id);}
    function render(){const query=input.value.trim().toLocaleLowerCase();list.replaceChildren();active=-1;
      if(!query){hide();return;}
      const found=data.nodes.filter(n=>n.id!=='root' && `${n.label} ${n.type||''} ${n.batch||''} ${n.description||''} ${n.evidence||''}`.toLocaleLowerCase().includes(query));
      const priority=n=>n.kind==='comparison'?0:n.kind==='name'?1:n.kind==='reference'?3:2;
      found.sort((a,b)=>Number(b.label.toLocaleLowerCase().startsWith(query))-Number(a.label.toLocaleLowerCase().startsWith(query))||a.label.length-b.label.length||priority(a)-priority(b));
      results=found.slice(0,12);list.hidden=false;
      if(!results.length){appendText(list,'div','没有找到匹配的知识点','search-empty');return;}
      results.forEach((node,i)=>{const b=document.createElement('button');b.type='button';b.className='search-result';b.setAttribute('role','option');appendText(b,'strong',node.label);const kindLabel={comparison:'跨来源对照',name:'同名待核',reference:'来源记录',unit:'书中记录',card:'知识卡',candidate:'对象候选',category:'分类',claim:'研究主张',relation:'关系主张',figure:'图示记录'}[node.kind]||node.kind;appendText(b,'small',`${byId.get(node.group)?.label || ''} · ${kindLabel}${node.type?' · '+node.type:''}${node.status?' · '+prettyStatus(node.status):''}`);b.addEventListener('click',()=>choose(i));list.appendChild(b);});
      if(found.length>results.length)appendText(list,'div',`显示前 ${results.length} 条，共 ${found.length} 条；可输入更多关键词。`,'search-empty');
    }
    input.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(render,130);});
    input.addEventListener('keydown',e=>{if(e.key==='Escape')hide();if(e.key==='Enter'){e.preventDefault();if(results.length)choose(Math.max(0,active));}if(e.key==='ArrowDown'&&results.length){e.preventDefault();active=Math.min(results.length-1,active+1);list.querySelectorAll('button')[active]?.focus();}});
    document.addEventListener('click',e=>{if(!$('search-wrap').contains(e.target))hide();});
    document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();input.focus();input.select();}});
  }
  function measure(){
    const rect=$('graph-stage').getBoundingClientRect();
    width=rect.width;height=rect.height;
    svg.attr('viewBox',`0 0 ${width} ${height}`);
    drawAtlasDial(dialLayer, {x:width/2,y:height/2+10,radius:Math.min(width,height)*.409});
  }
  function fitGraph(){if(!nodes.length)return;const pad=70, x0=d3.min(nodes,d=>d.x-d.radius)-pad,x1=d3.max(nodes,d=>d.x+d.radius)+pad,y0=d3.min(nodes,d=>d.y-d.radius)-pad,y1=d3.max(nodes,d=>d.y+d.radius)+pad;const k=Math.min(1.25,width/(x1-x0),height/(y1-y0));svg.transition().duration(500).call(zoom.transform,d3.zoomIdentity.translate(width/2-k*(x0+x1)/2,height/2-k*(y0+y1)/2).scale(k));}
  function init(d){
    data=d;byId=new Map(d.nodes.map(n=>[n.id,n]));children=new Map();d.nodes.forEach(n=>{if(n.parent){if(!children.has(n.parent))children.set(n.parent,[]);children.get(n.parent).push(n.id);}});
    defineGradients();measure();$('loading').hidden=true;
    $('total-count').textContent=d.stats.object_records.toLocaleString('zh-CN');$('unit-count').textContent=d.stats.cross_groups.toLocaleString('zh-CN');$('relation-count').textContent=d.stats.unclassified.toLocaleString('zh-CN');
    $('world-total').textContent='37 章';$('book-total').textContent=`${d.stats.book_cards} 卡`;$('paper-total').textContent=`${d.stats.papers} 篇`;
    $('sync-label').textContent='GitHub 资料快照';$('snapshot-info').textContent=`资料版本 ${d.commit.slice(0,7)} · 来源 ${d.source_commit.slice(0,7)}`;
    renderModuleList();setupSearch();update();
    const requestedId=new URLSearchParams(location.search).get('node');
    if (byId.has(requestedId)) focusNode(requestedId);
    $('reset').addEventListener('click',()=>{releaseCamera();expanded=new Set(['root']);limits=new Map();required=new Map();highlighted=null;selected='root';$('search').value='';$('search-results').hidden=true;positionCache.clear();update();svg.transition().duration(650).call(zoom.transform,d3.zoomIdentity);showDetail(byId.get('root'));});
    for(const [control,factor] of [['zoom-in',1.25],['zoom-out',.8]]) {
      $(control).addEventListener('click',()=>{releaseCamera();svg.transition().duration(250).call(zoom.scaleBy,factor);});
    }
    $('fit').addEventListener('click',()=>{releaseCamera();fitGraph();});
    let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{
      measure();update();
      const target=nodes.find(n=>n.id===followedId);
      if(target) follow(target,d3.zoomTransform(svg.node()).k);
    },180);});
  }
  const read = url => fetch(url).then(r=>{if(!r.ok)throw new Error(`HTTP ${r.status}`);return r;});
  read('./data/manifest.json?v=content-v1').then(r=>r.json()).then(manifest=>Promise.all(manifest.parts.map(part=>read(`./data/${part}?v=content-v1`).then(r=>r.arrayBuffer())))).then(parts=>{if(!window.DecompressionStream)throw new Error('请使用新版 Chrome、Edge、Safari 或 Firefox');return new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).json();}).then(init).catch(error=>{$('loading').hidden=true;$('sync-label').textContent='资料加载失败';const box=$('graph-error');box.hidden=false;box.textContent=`无法加载知识库数据（${error.message}）。请通过网站地址或本地服务器打开。`;console.error(error);});
})();

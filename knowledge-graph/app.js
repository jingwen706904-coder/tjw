(() => {
  'use strict';
  const REPO = 'https://github.com/jingwen706904-coder/tjw';
  const $ = id => document.getElementById(id);
  const fmt = n => n.toLocaleString('zh-CN');
  const duration = ms => matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : ms;
  const icons = {
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    external:'<path d="M6 18 18 6M7 6h11v11"/>',
    network:'<circle cx="5" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8 11 7-5m-7 7 7 5"/>',
    github:'<path d="M9 21v-3c-4 1-5-2-6-3m12 6v-3.4c0-1-.3-1.4-.8-1.8 3-.3 6-1.5 6-6.2 0-1.4-.5-2.5-1.3-3.4.2-.7.4-1.9-.2-3.2-1.5-.2-3.4.9-4 1.3a13 13 0 0 0-6.4 0c-.6-.4-2.5-1.5-4-1.3-.6 1.3-.4 2.5-.2 3.2a5 5 0 0 0-1.3 3.4c0 4.7 3 5.9 6 6.2-.5.4-.9 1.1-.8 1.9"/>',
    root:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
    book:'<path d="M3 4c4 0 6 0 9 2 3-2 5-2 9-2v14c-4 0-6 0-9 2-3-2-5-2-9-2V4Zm9 2v14"/>',
    volume:'<path d="M4 4h5v16H4zm8 1 5-1 4 15-5 1-4-15ZM5 8h3m-3 9h3"/>',
    art:'<path d="m12 2 9 10-9 10L3 12Z M12 7l5 5-5 5-5-5Zm0-5v5m0 10v5"/>',
    paper:'<path d="M5 3h10l4 4v14H5V3Zm10 0v5h4M8 11h8m-8 4h8"/>',
    archive:'<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v12h14V8m-10 4h6"/>',
    claims:'<path d="M4 4h16v12h-9l-5 4v-4H4Zm4 4h8m-8 4h5"/>',
    inspect:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
    bars:'<path d="M3 20h18M6 17v-5m6 5V4m6 13V8"/>',
    reset:'<path d="M4 11a8 8 0 1 1 2 7m-2-8h5m-5 0V5"/>',
    fit:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>'
  };
  const modules = {
    world1:['#9a83de','#6553bd','book'], world2:['#8091e0','#566bb9','volume'],
    book:['#cd91c4','#9b68a5','art'], art:['#80b6ca','#538ba3','archive'],
    'papers-cn':['#b59cdb','#8467b2','paper'], 'papers-en':['#96aad9','#6c88b6','paper'],
    claims:['#de99b3','#aa638a','claims'], relations:['#99a0d9','#6e72af','network']
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
  }
  document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
  function add(parent, tag, value, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = value;
    parent.append(el);
    return el;
  }
  const kinds = {root:'知识库',module:'核心模块',chapter:'章节',section:'小节',paper:'文献',unit:'知识记录',card:'知识卡',candidate:'对象候选',claim:'研究主张',relation:'关系线索',figure:'图示记录',category:'分类'};
  const status = s => ({admit:'已纳入（书批次）',pending:'待审',reject:'未纳入'})[s] || s;
  let data, records, children, index;
  let expanded = new Set(['root']), limits = new Map(), pinned = new Map();
  let selected = 'root', highlight = null, nodes = [], simulation, width, height;
  const positions = new Map(), anchors = new Map();
  const svg = d3.select('#graph'), defs = svg.append('defs'), viewport = svg.append('g');
  const edges = viewport.append('g'), relations = viewport.append('g'), labels = viewport.append('g'), circles = viewport.append('g');
  const zoom = d3.zoom().clickDistance(3).on('start.follow', e => {
    if(e.sourceEvent) stopFollowing();
  }).on('zoom', e => {
    viewport.attr('transform', e.transform);
    $('zoom-level').textContent = fmt(Math.round(e.transform.k * 100)) + '%';
  });
  svg.call(zoom).on('dblclick.zoom', null).on('click.follow', e => {
    if(!nodes.length || e.defaultPrevented || e.target.closest('.node')) return;
    const view=d3.zoomTransform(svg.node());
    const [x,y]=view.invert(d3.pointer(e,svg.node()));
    flyTo({x,y},view.k*1.35);
  });
  function gradients() {
    for (const [key,[light,dark]] of Object.entries(modules)) {
      const g = defs.append('radialGradient').attr('id','g-'+key).attr('cx','.34').attr('cy','.20').attr('r','.88');
      for (const [offset,col] of [[0,d3.interpolateRgb(light,'white')(.6)],[.38,light],[.85,dark],[1,d3.interpolateRgb(light,'white')(.2)]]) {
        g.append('stop').attr('offset',offset).attr('stop-color',col);
      }
    }
    const ring = defs.append('linearGradient').attr('id','root-ring').attr('x2','40%').attr('y2','100%');
    ['#9c7cdd','#ca80d6','#f199b7','#ffafa3'].forEach((c,i) => ring.append('stop').attr('offset',i/3).attr('stop-color',c));
    const shadow = defs.append('filter').attr('id','soft').attr('x','-50%').attr('y','-50%').attr('width','200%').attr('height','220%');
    shadow.append('feDropShadow').attr('dx',0).attr('dy',5).attr('stdDeviation',5).attr('flood-color','#76679c').attr('flood-opacity','.23');
  }
  const childIds = id => children.get(id) || [];
  const radius = d => d.id==='root' ? 54 : d.kind==='module' ? 34 : d.more ? 22 : d.expandable ? 30 : 26;
  const short = (s,n) => s.length>n ? s.slice(0,n-1)+'…' : s;
  function visibleTree() {
    const list=[], links=[];
    function visit(d,parent) {
      const i = list.length;
      const point = positions.get(d.id) || anchors.get(d.id) || [parent.x+40*Math.cos(i*2.4),parent.y+40*Math.sin(i*2.4)];
      const node = {...d, x:point[0], y:point[1], r:radius(d)};
      list.push(node);
      if (parent) links.push({source:parent,target:node});
      if (!expanded.has(d.id)) return;
      const all = childIds(d.id);
      const shown = all.filter((id,i) => i<(limits.get(d.id)||8) || pinned.get(d.id)?.has(id));
      shown.forEach(id => visit(records.get(id),node));
      if (all.length>shown.length) visit({id:'more:'+d.id,parent:d.id,group:d.group,more:true,label:'再显示 '+Math.min(8,all.length-shown.length)+' 项'},node);
    }
    visit(records.get('root'), null);
    return {list,links};
  }
  function svgIcon(g,name,x,y,size,col) {
    g.append('svg').attr('x',x).attr('y',y).attr('width',size).attr('height',size).attr('viewBox','0 0 24 24').attr('fill','none').attr('stroke',col).attr('stroke-width',1.55).attr('stroke-linecap','round').attr('stroke-linejoin','round').html(icons[name]);
  }
  function decorate(g,d) {
    const circle=(r,fill,cls)=>g.append('circle').attr('r',r).attr('fill',fill).attr('class',cls || null);
    const text=(y,str,cls)=>g.append('text').attr('y',y).attr('class',cls).text(str);
    const root=d.id==='root', mod=d.kind==='module';
    if (root) {
      circle(88,'#ffffff80').attr('pointer-events','none');
      circle(78,'none').attr('stroke','#c9c2de').attr('stroke-width',4).attr('stroke-dasharray','0.8 2.7').attr('pointer-events','none');
      circle(65,'#ffffffb8').attr('filter','url(#soft)');
    }
    circle(d.r+5,'none','highlight-ring');
    if(root) {
      circle(d.r,'url(#root-ring)','main-circle');circle(d.r-10,'#fff');
      svgIcon(g,'root',-9,-30,18,'#987eb7');
      text(8,'设计知识库','root-title');text(25,'8 个模块','root-sub');
    } else if(mod) {
      circle(d.r,'url(#g-'+d.group+')','main-circle').attr('stroke','#ffffffc9').attr('stroke-width',1.2).attr('filter','url(#soft)');
      svgIcon(g,modules[d.group][2],-9,-18,18,'white');
      text(17,String(childIds(d.id).length).padStart(2,'0'),'count');
      const badge=g.append('g').attr('transform','translate(26,22)').attr('pointer-events','none');
      badge.append('circle').attr('r',7).attr('fill','#fffcff').attr('stroke',modules[d.group][0]);
      badge.append('text').attr('class','toggle-sign').attr('y',3.5).attr('fill',modules[d.group][1]).attr('font-size',12);
      text(d.r+17,d.label,'caption');
    } else {
      const col=modules[d.group][0];
      circle(d.r,d.more?'#faf8ff':d.expandable?'#fdfcff':d3.interpolateRgb(col,'white')(.67),'main-circle').attr('stroke',col).attr('stroke-width',d.expandable?3:1.5).attr('stroke-dasharray',d.more?'3 3':null);
      const first=d.more?'更多':short(d.label,d.expandable?6:5);
      text(d.expandable||d.more?0:4,first,'small-caption');
      if(d.expandable||d.more) text(13,d.more?'+':String(childIds(d.id).length),'small-caption');
    }
    g.append('title').text(d.label);
  }
  function refresh({clear=false}={}) {
    simulation?.stop();
    if(clear) positions.clear(); else nodes.forEach(n => positions.set(n.id,[n.x,n.y]));
    const {list,links} = visibleTree();
    nodes=list;
    const shown=new Map(nodes.map(n=>[n.id,n]));
    const semantic=data.semantic_links.filter(l=>shown.has(l.source)&&shown.has(l.target));
    const tree=edges.selectAll('line').data(links,l=>l.target.id).join('line').attr('class','tree-line')
      .attr('stroke',l=>modules[l.target.group][0]).attr('stroke-width',l=>l.source.id==='root'?1.65:1.15).attr('opacity',.76);
    const cross=relations.selectAll('line').data(semantic,l=>l.id).join('line').attr('class','semantic-line');
    const captions=labels.selectAll('text').data(semantic,l=>l.id).join('text').attr('class','line-label').text(l=>l.predicate);
    const groups=circles.selectAll('g.node').data(nodes,n=>n.id).join(enter=>{
      const g=enter.append('g').attr('class','node').attr('tabindex',0).attr('role','button');
      g.each(function(d){decorate(d3.select(this),d);});return g;
    }).classed('is-highlight',d=>d.id===highlight).attr('data-id',d=>d.id).attr('aria-label',d=>d.label)
      .attr('aria-expanded',d=>d.expandable?expanded.has(d.id):null)
      .on('click',(e,d)=>{if(!e.defaultPrevented) select(d);})
      .on('keydown',(e,d)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(d);}});
    groups.select('.toggle-sign').text(d=>expanded.has(d.id)?'−':'+');
    groups.select('title').text(d=>d.label);
    groups.call(d3.drag().clickDistance(3).on('start',(e,d)=>{
      stopFollowing();if(!e.active) simulation.alphaTarget(.15).restart();d.fx=d.x;d.fy=d.y;
    }).on('drag',(e,d)=>{d.fx=e.x;d.fy=e.y;}).on('end',(e,d)=>{
      if(!e.active) simulation.alphaTarget(0);
      if(anchors.has(d.id)) {anchors.set(d.id,[d.fx,d.fy]);setAnchorForces();}
      d.fx=null;d.fy=null;
    }));
    function draw() {
      tree.attr('x1',l=>l.source.x).attr('y1',l=>l.source.y).attr('x2',l=>l.target.x).attr('y2',l=>l.target.y);
      cross.attr('x1',l=>shown.get(l.source).x).attr('y1',l=>shown.get(l.source).y).attr('x2',l=>shown.get(l.target).x).attr('y2',l=>shown.get(l.target).y);
      captions.attr('x',l=>(shown.get(l.source).x+shown.get(l.target).x)/2).attr('y',l=>(shown.get(l.source).y+shown.get(l.target).y)/2);
      groups.attr('transform',d=>'translate('+d.x+','+d.y+')');
    }
    simulation=d3.forceSimulation(nodes).stop().force('link',d3.forceLink(links).distance(l=>l.source.id==='root'?200:95).strength(l=>l.source.id==='root'?.025:.34))
      .force('charge',d3.forceManyBody().strength(d=>d.expandable?-100:-60))
      .force('collision',d3.forceCollide(d=>d.r+(d.kind==='module'?20:d.id==='root'?28:8)).iterations(4))
      .alphaDecay(.055).velocityDecay(.42).on('tick',draw);
    setAnchorForces();simulation.alpha(.85).tick(20);draw();simulation.restart();
  }
  function setAnchorForces() {
    for (const [axis,force,i] of [['x',d3.forceX,0],['y',d3.forceY,1]]) {
      simulation.force(axis,force(d=>(anchors.get(d.id)||[0,0])[i]).strength(d=>d.id==='root'?.35:d.kind==='module'?.16:.002));
    }
  }
  function measure() {
    const box=$('graph-stage').getBoundingClientRect();width=box.width;height=box.height;
    svg.attr('viewBox','0 0 '+width+' '+height);
  }
  function resetAnchors(){
    anchors.clear();anchors.set('root',[0,0]);
    const rx=Math.min(335,Math.max(180,width*.34)), ry=Math.min(250,Math.max(154,height*.36));
    const angles=[-118,-64,-17,25,69,118,158,201];
    childIds('root').forEach((id,i)=>{const a=angles[i]*Math.PI/180;anchors.set(id,[Math.cos(a)*rx,Math.sin(a)*ry]);});
  }
  function stopFollowing() {
    svg.interrupt('camera').interrupt();
    simulation?.on('tick.follow',null);
  }
  function flyTo(target,k,ms=480) {
    stopFollowing();
    const start=d3.zoomTransform(svg.node());
    const [x0,y0]=start.invert([width/2,height/2]);
    const scale=d3.interpolateNumber(start.k,k);
    function frame(t) {
      const x=x0+(target.x-x0)*t, y=y0+(target.y-y0)*t;
      const transform=d3.zoomIdentity.translate(width/2,height/2).scale(scale(t)).translate(-x,-y);
      svg.call(zoom.transform,transform);
    }
    function settle() {
      // The force simulation may keep moving the selected node after the camera arrives.
      if(target.id) simulation.on('tick.follow',()=>frame(1));
    }
    if(duration(ms)) svg.transition('camera').duration(ms).tween('follow',()=>frame).on('end.follow',settle);
    else {frame(1);settle();}
  }
  function followNode(id,preview=false) {
    const node=nodes.find(n=>n.id===id);
    const current=d3.zoomTransform(svg.node()).k;
    const readableMax=Math.min(4,Math.min(width,height)*.38/(2*node.r));
    const wanted=preview?1.4:Math.max(1.4,current*1.35);
    flyTo(node,Math.max(current,Math.min(wanted,readableMax)));
    if(!preview) $('graph-stage').scrollIntoView({block:'nearest',behavior:duration(1)?'smooth':'instant'});
  }
  function fit(ms=400) {
    if(!nodes.length)return;
    const x0=d3.min(nodes,d=>d.x-d.r-24),x1=d3.max(nodes,d=>d.x+d.r+24);
    const y0=d3.min(nodes,d=>d.y-d.r-12),y1=d3.max(nodes,d=>d.y+d.r+(d.kind==='module'?26:12));
    flyTo({x:(x0+x1)/2,y:(y0+y1)/2},Math.min(width/(x1-x0),height/(y1-y0),1.3),ms);
  }
  function detail(d) {
    selected=d.id;
    const box=$('detail-panel');box.replaceChildren();box.className='detail-content';
    const mark=add(box,'div','','detail-symbol');mark.innerHTML=icon(modules[d.group]?.[2]||'root');
    add(box,'h3',d.id==='root'?'设计知识库':d.label);
    add(box,'span',[kinds[d.kind],status(d.status)].filter(Boolean).join(' · '),'detail-tag');
    const details=[d.type,d.description].filter(Boolean);
    if(d.id==='root') details.splice(0,details.length,'沿八个模块浏览书籍、文献与研究记录。');
    if(d.expandable&&d.id!=='root') details.push('含 '+fmt(childIds(d.id).length)+' 个下级条目');
    add(box,'p',details.join('\n'));
    if(d.evidence) add(box,'blockquote',d.evidence,'evidence');
    const actions=add(box,'div','','detail-links');
    if(d.source||d.id==='root'){
      const a=add(actions,'a',d.source?'查看原文 ↗':'浏览仓库 ↗');
      a.href=d.source?REPO+'/blob/'+data.commit+'/'+d.source.split('/').map(encodeURIComponent).join('/'):REPO;
      a.target='_blank';a.rel='noopener';
    }
    if(d.expandable){const b=add(actions,'button',expanded.has(d.id)?'收起下级':'展开下级');b.onclick=()=>select(d);}
    document.querySelectorAll('.module-item').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===d.group)));
  }
  function select(d) {
    if(d.more){
      const limit=limits.get(d.parent)||8;
      limits.set(d.parent,limit+8);refresh();
      followNode(nodes.some(n=>n.id===d.id)?d.id:childIds(d.parent)[limit]);
      return;
    }
    highlight=null;
    if(d.expandable){if(expanded.has(d.id))expanded.delete(d.id);else expanded.add(d.id);refresh();}
    else circles.selectAll('.node').classed('is-highlight',false);
    detail(d);
    followNode(d.id);
  }
  function focus(id,preview=false) {
    let d=records.get(id);
    while(d.parent){
      expanded.add(d.parent);
      if(!pinned.has(d.parent)) pinned.set(d.parent,new Set());
      pinned.get(d.parent).add(d.id);d=records.get(d.parent);
    }
    highlight=id;refresh();detail(records.get(id));followNode(id,preview);
  }
  function renderIndexes(){
    for(const id of childIds('root')){
      const b=add($('module-list'),'button','','module-item');b.dataset.id=id;
      add(b,'i','').style.background=modules[id][0];add(b,'span',records.get(id).label);add(b,'small',String(childIds(id).length).padStart(2,'0'));
      b.onclick=()=>{expanded.add('root');select(records.get(id));};
    }
    const units=data.nodes.filter(n=>n.kind==='unit');
    const counts=d3.rollups(units,g=>g.length,n=>n.type||'未分类').sort((a,b)=>b[1]-a[1]).slice(0,5);
    counts.forEach(([name,total],i)=>{
      const row=add($('types'),'div','','type-row');add(row,'span',name);add(row,'b',fmt(total));
      const bar=add(add($('types'),'div','','track'),'i','');
      bar.style.width=100*total/counts[0][1]+'%';bar.style.background=['#9182d5','#b49ad9','#a5a7d9','#c19cc7','#a2becf'][i];
    });
    const sizes=d3.rollup(units,g=>g.length,n=>records.get(n.parent).parent);
    const max=d3.max(sizes.values());
    data.nodes.filter(n=>n.kind==='chapter').forEach(d=>{
      const b=add($('chapter-bars'),'button','');b.title=d.label+' · '+fmt(sizes.get(d.id)||0)+' 条记录';b.setAttribute('aria-label',b.title);
      add(b,'i','').style.height=8+92*(sizes.get(d.id)||0)/max+'%';
      b.onclick=()=>focus(d.id);
    });
  }
  function searchSetup(){
    const input=$('search'),list=$('search-results');
    let matches=[],active=0,timer;
    function close(){clearTimeout(timer);list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');}
    function choose(i){
      if(!matches[i])return;
      focus(matches[i].id);input.value=matches[i].label;close();input.focus();
    }
    function mark(){
      list.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-selected',String(i===active)));
      const el=list.querySelectorAll('button')[active];
      if(el){input.setAttribute('aria-activedescendant',el.id);el.scrollIntoView({block:'nearest'});}
    }
    function run(){
      const q=input.value.trim().toLocaleLowerCase();
      if(!q){close();return;}
      const hit=index.filter(o=>o.full.includes(q));
      const score=o=>o.title===q?0:o.title.startsWith(q)?1:o.title.includes(q)?2:3;
      hit.sort((a,b)=>score(a)-score(b)||a.title.length-b.title.length);
      matches=hit.slice(0,15).map(o=>o.node);active=0;list.replaceChildren();list.hidden=false;input.setAttribute('aria-expanded','true');
      if(!matches.length){add(list,'div','没有找到“'+input.value+'”，可试试“包豪斯”或“装饰艺术”。','search-empty');return;}
      matches.forEach((d,i)=>{
        const b=add(list,'button','','search-result');b.type='button';b.id='match-'+i;b.tabIndex=-1;b.setAttribute('role','option');
        add(b,'strong',short(d.label,85));add(b,'small',records.get(d.group).label+' · '+kinds[d.kind]);
        b.onmousedown=e=>e.preventDefault();b.onclick=()=>choose(i);
      });
      if(hit.length>matches.length)add(list,'div','共 '+fmt(hit.length)+' 条匹配，显示前 '+matches.length+' 条','search-empty');
      mark();focus(matches[0].id,true);
    }
    input.oninput=e=>{
      close();matches=[];highlight=null;circles.selectAll('.node').classed('is-highlight',false);
      if(!e.isComposing) timer=setTimeout(run,260);
    };
    input.oncompositionend=()=>{clearTimeout(timer);timer=setTimeout(run,260);};
    input.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){close();return;}
      if(e.key==='Enter'){e.preventDefault();if(!matches.length&&input.value.trim()){clearTimeout(timer);run();}if(!list.hidden)choose(active);}
      if(!list.hidden&&matches.length&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();active=(active+(e.key==='ArrowDown'?1:-1)+matches.length)%matches.length;mark();}
    };
    input.addEventListener('focusout',()=>{if(!list.contains(document.activeElement))close();});
    document.addEventListener('pointerdown',e=>{if(!$('search-wrap').contains(e.target))close();});
    if(/Mac/.test(navigator.platform))$('shortcut').textContent='⌘ K';
    document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();input.focus();input.select();}});
    return ()=>{input.value='';matches=[];close();};
  }
  function init(d){
    data=d;records=new Map(d.nodes.map(n=>[n.id,n]));children=d3.rollup(d.nodes.filter(n=>n.parent),ns=>ns.map(n=>n.id),n=>n.parent);
    index=d.nodes.filter(n=>n.parent).map(node=>({node,title:node.label.toLocaleLowerCase(),full:[node.label,node.type,node.description,node.evidence].filter(Boolean).join(' ').toLocaleLowerCase()}));
    gradients();renderIndexes();measure();resetAnchors();refresh();fit(0);detail(records.get('root'));
    const clearSearch=searchSetup();
    $('loading').hidden=true;$('sync-label').textContent='GitHub 资料快照';
    $('total-count').textContent=fmt(d.nodes.length);$('unit-count').textContent=fmt(d.stats.world_units);$('relation-count').textContent=fmt(d.stats.world_relations);
    $('snapshot-info').textContent='资料版本 ';const a=add($('snapshot-info'),'a',d.commit.slice(0,7));a.href=REPO+'/tree/'+d.commit;a.target='_blank';a.rel='noopener';
    $('reset').onclick=()=>{clearSearch();expanded=new Set(['root']);pinned.clear();limits.clear();highlight=null;resetAnchors();refresh({clear:true});detail(records.get('root'));fit();};
    document.querySelector('.brand').onclick=e=>{e.preventDefault();$('reset').click();window.scrollTo(0,0);};
    $('fit').onclick=()=>fit();
    for(const [id,k] of [['zoom-in',1.25],['zoom-out',.8]]) $(id).onclick=()=>{stopFollowing();svg.transition().duration(duration(220)).call(zoom.scaleBy,k);};
    new ResizeObserver(()=>{const box=$('graph-stage').getBoundingClientRect();if(Math.abs(box.width-width)+Math.abs(box.height-height)>1){measure();resetAnchors();refresh();fit(0);}}).observe($('graph-stage'));
  }
  async function load(){
    const read=async url=>{const r=await fetch(url);if(!r.ok)throw Error('HTTP '+r.status);return r;};
    const manifest=await (await read('./data/manifest.json')).json();
    const parts=await Promise.all(manifest.parts.map(async part=>(await read('./data/'+part)).arrayBuffer()));
    return new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  }
  load().then(init).catch(err=>{$('loading').hidden=true;$('graph-error').hidden=false;$('graph-error').textContent='图谱未能载入，请刷新后重试。'+err.message;$('sync-label').textContent='索引未载入';console.error(err);});
})();

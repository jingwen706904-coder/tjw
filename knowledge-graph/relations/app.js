(() => {
  'use strict';
  const {topics, bridges, evidence} = window.atlasRelations;
  const {assets, records} = window.atlasIllustrations || {};
  const kinds = {direct: '资料明确记载', compare: '对照辨析', pending: '待回查'};
  const $ = id => document.getElementById(id);
  const atlasURL = document.querySelector('.brand').href;
  const nodes = topics.flatMap(topic => topic.nodes.map(([id, label, type, description], index) =>
    ({id, label, type, description, index, topic: topic.id})));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const edges = topics.flatMap(topic => topic.edges.map(([a, b, type, kind, relation, difference, ...citations], i) =>
    ({id: topic.id + '-' + i, a: topic.nodes[a][0], b: topic.nodes[b][0], type, kind, relation, difference, citations})));
  for (const [i, bridge] of bridges.entries()) {
    const [[aTopic, a], [bTopic, b]] = [bridge.source, bridge.target];
    edges.push({...bridge, id: 'bridge-' + i, a: topics[aTopic].nodes[a][0], b: topics[bTopic].nodes[b][0]});
  }
  $('relation-counts').textContent = topics.length + ' 个主题 / ' + nodes.length + ' 个知识元 / ' + edges.length + ' 条关系';

  const svg = d3.select('#relation-graph');
  const viewport = svg.append('g');
  const dial = viewport.append('g');
  const groups = viewport.append('g');
  const wires = viewport.append('g');
  const marks = viewport.append('g');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let width, height, center, simulation, plotted, shownEdges;
  let topicId = null, selected = null, highlightedEdge = null;
  let nodeMarks, edgeMarks;
  const zoom = d3.zoom().scaleExtent([.025, 40]).clickDistance(4).on('start', event => {
    if (event.sourceEvent) svg.interrupt();
  }).on('zoom', event => {
    viewport.attr('transform', event.transform);
    $('zoom-level').textContent = Math.round(event.transform.k * 100) + '%';
  });
  svg.call(zoom).on('dblclick.zoom', null);

  function add(host, tag, content, className) {
    const element = document.createElement(tag);
    if (content) element.textContent = content;
    if (className) element.className = className;
    host.append(element);
    return element;
  }
  function button(host, label, onClick, className) {
    const control = add(host, 'button', label, className);
    control.type = 'button';
    control.addEventListener('click', onClick);
    return control;
  }
  function externalLink(host, label, url) {
    const link = add(host, 'a', label + ' ↗');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  function shape(node) {
    if (node.hub) return 'hub';
    if (node.group) return 'topic';
    return /建筑|作品|绘画|设计项目/.test(node.type) && !node.type.includes('宣言') ? 'artifact' : '';
  }
  function focus(x, y, targetScale) {
    const current = d3.zoomTransform(svg.node()).k;
    const k = targetScale ?? Math.max(current, Math.min(1.43, current * 1.17));
    const transform = d3.zoomIdentity.translate(center.x - k * x, center.y - k * y).scale(k);
    svg.interrupt();
    if (reduceMotion.matches) svg.call(zoom.transform, transform);
    else svg.transition().duration(450).call(zoom.transform, transform);
  }
  function keyboard(event, datum, activate) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      activate(datum);
    }
  }
  function showTopic(id) {
    topicId = id;
    selected = null;
    highlightedEdge = null;
    svg.interrupt().call(zoom.transform, d3.zoomIdentity);
    render();
  }

  const menu = $('topics');
  const overviewButton = button(menu, '关系总览', () => showTopic(null), 'topic-button');
  const topicButtons = new Map(topics.map(topic => [
    topic.id, button(menu, topic.title, () => showTopic(topic.id), 'topic-button')
  ]));

  function render() {
    const stage = $('graph-stage').getBoundingClientRect();
    width = stage.width;
    height = stage.height;
    center = {x: width / 2, y: height / 2 + 11};
    const radius = Math.max(50, Math.min(width * .414, (height - 121) / 2));
    svg.attr('viewBox', '0 0 ' + width + ' ' + height);
    drawAtlasDial(dial, {...center, radius});
    simulation?.stop();

    const topic = topics.find(item => item.id === topicId);
    $('graph-title').textContent = topic?.title || '关系总览';
    $('graph-caption').textContent = topic ? '点击连线查看联系、差异与出处' : '点击节点或连线，查看关系与证据';
    overviewButton.setAttribute('aria-pressed', String(!topic));
    for (const [id, control] of topicButtons) control.setAttribute('aria-pressed', String(id === topicId));

    const layout = [];
    const anchors = [];
    const hub = {id: 'hub', label: '设计史', hub: true, radius: width < 500 ? 18 : 28, x: center.x, y: center.y};
    layout.push(hub);
    const polar = (angle, distance) => ({
      x: center.x + Math.cos(angle) * distance, y: center.y + Math.sin(angle) * distance
    });
    const onMobile = width < 500;
    if (topic) {
      hub.label = topic.short;
      hub.radius = onMobile ? 23 : 35;
      const topicNodes = nodes.filter(node => node.topic === topicId);
      for (const node of topicNodes) {
        const angle = -Math.PI / 2 + 2 * Math.PI * node.index / topicNodes.length;
        const distance = radius * (node.index % 2 ? .74 : .58);
        layout.push({...node, ...polar(angle, distance), radius: onMobile ? 16 : 26});
        anchors.push({source: 'hub', target: node.id});
      }
    } else {
      for (const [index, item] of topics.entries()) {
        const angle = -.5 * Math.PI + 2 * Math.PI * index / topics.length;
        const localNodes = nodes.filter(node => node.topic === item.id);
        const labelRadius = onMobile ? 15 : 24;
        layout.push({id: item.id, label: item.short, group: true, radius: labelRadius, ...polar(angle, radius * .4)});
        anchors.push({source: 'hub', target: item.id, hub: true});
        for (const node of localNodes) {
          const spread = ((node.index + .5) / localNodes.length - .5) * 1.15;
          const distance = radius * ([.68, .85, .96][node.index % 3]);
          const size = (onMobile ? 8 : 13) + ((index + node.index * 3) % 7) * (onMobile ? 1 : 1.6);
          layout.push({...node, ...polar(angle + spread, distance), radius: size});
          anchors.push({source: item.id, target: node.id});
        }
      }
    }
    plotted = new Map(layout.map(node => [node.id, node]));
    shownEdges = edges.filter(edge => plotted.has(edge.a) && plotted.has(edge.b));
    const spokes = groups.selectAll('line').data(anchors, item => item.source + ':' + item.target).join('line')
      .attr('class', item => item.hub ? 'rel-group is-hub' : 'rel-group');
    edgeMarks = wires.selectAll('g').data(shownEdges, edge => edge.id).join(enter => {
      const group = enter.append('g').attr('role', 'button').attr('tabindex', 0);
      group.append('path').attr('class', 'rel-wire');
      group.append('path').attr('class', 'rel-hit');
      group.append('title');
      return group;
    }).attr('class', edge => 'relation-edge ' + edge.kind)
      .attr('aria-label', edge => byId.get(edge.a).label + ' / ' + byId.get(edge.b).label + ' / ' + edge.type)
      .on('click', (event, edge) => { event.stopPropagation(); chooseEdge(edge); })
      .on('keydown', (event, edge) => keyboard(event, edge, chooseEdge));
    edgeMarks.select('title').text(edge => edge.type);
    nodeMarks = marks.selectAll('g').data(layout, node => node.id).join(enter => {
      const group = enter.append('g').attr('role', 'button').attr('tabindex', 0);
      group.append('circle').attr('class', 'bubble');
      group.append('text').attr('class', 'rel-label');
      group.append('title');
      return group;
    }).attr('class', node => 'rel-node ' + shape(node))
      .attr('aria-label', node => node.label)
      .on('click', (event, node) => { event.stopPropagation(); if (!event.defaultPrevented) chooseNode(node); })
      .on('keydown', (event, node) => keyboard(event, node, chooseNode));
    nodeMarks.select('title').text(node => node.label);
    nodeMarks.select('circle').attr('r', node => node.radius);
    nodeMarks.select('text').classed('external', node => !node.hub && !node.group)
      .attr('y', node => node.hub || node.group ? 0 : node.radius + 10);
    nodeMarks.call(d3.drag().clickDistance(4).on('start', (event, node) => {
      svg.interrupt();
      if (!event.active) simulation.alphaTarget(.18).restart();
      node.fx = node.x;
      node.fy = node.y;
    }).on('drag', (event, node) => {
      node.fx = event.x;
      node.fy = event.y;
    }).on('end', (event, node) => {
      if (!event.active) simulation.alphaTarget(0);
      node.fx = null;
      node.fy = null;
    }));

    function draw() {
      spokes.attr('x1', item => plotted.get(item.source).x).attr('y1', item => plotted.get(item.source).y)
        .attr('x2', item => plotted.get(item.target).x).attr('y2', item => plotted.get(item.target).y);
      edgeMarks.selectAll('path').attr('d', function () {
        const edge = this.parentNode.__data__;
        const a = plotted.get(edge.a), b = plotted.get(edge.b);
        const bend = topic ? .14 : .73;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        return 'M' + a.x + ' ' + a.y + ' Q' +
          (mx + (center.x - mx) * bend) + ' ' + (my + (center.y - my) * bend) + ' ' + b.x + ' ' + b.y;
      });
      nodeMarks.attr('transform', node => 'translate(' + node.x + ',' + node.y + ')');
    }
    simulation = d3.forceSimulation(layout).stop()
      .force('x', d3.forceX(node => node.x).strength(.24))
      .force('y', d3.forceY(node => node.y).strength(.24))
      .force('collide', d3.forceCollide(node => node.radius + (onMobile ? 3 : 6)).iterations(4));
    simulation.tick(65);
    draw();
    simulation.on('tick', draw);
    updateInspector();
  }

  function chooseNode(node, move = true) {
    if (node.hub || node.group) {
      showTopic(node.hub ? null : node.id);
      return;
    }
    if (!plotted.has(node.id)) showTopic(null);
    const visible = plotted.get(node.id);
    selected = node.id;
    highlightedEdge = null;
    updateInspector();
    if (move) focus(visible.x, visible.y);
  }
  function chooseEdge(edge) {
    if (!shownEdges.some(item => item.id === edge.id)) showTopic(null);
    selected = null;
    highlightedEdge = edge.id;
    updateInspector();
    const a = plotted.get(edge.a), b = plotted.get(edge.b);
    focus((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(1.05, d3.zoomTransform(svg.node()).k));
  }
  function updateInspector() {
    const node = byId.get(selected);
    const chosen = edges.find(edge => edge.id === highlightedEdge);
    const linked = node ? edges.filter(edge => edge.a === selected || edge.b === selected) : shownEdges;
    const neighbours = new Set(chosen ? [chosen.a, chosen.b] : [selected]);
    if (node) for (const edge of linked) { neighbours.add(edge.a); neighbours.add(edge.b); }
    edgeMarks.classed('is-dim', edge => chosen ? edge.id !== highlightedEdge : node && edge.a !== selected && edge.b !== selected)
      .classed('is-selected', edge => edge.id === highlightedEdge);
    nodeMarks.classed('is-dim', item => !!(node || chosen) && !neighbours.has(item.id) && !item.hub)
      .classed('is-selected', item => item.id === selected || (chosen && neighbours.has(item.id)));
    nodeMarks.select('text').text(item => topicId || item.hub || item.group || neighbours.has(item.id) ? item.label : '');
    const panel = $('relation-detail');
    panel.replaceChildren();
    $('details-jump').hidden = !(node || chosen);

    if (chosen) {
      add(panel, 'div', kinds[chosen.kind], 'relation-state ' + chosen.kind);
      add(panel, 'h2', chosen.type);
      const endpoints = add(panel, 'div', '', 'relation-endpoints');
      for (const id of [chosen.a, chosen.b]) {
        const item = byId.get(id);
        button(endpoints, item.label, () => chooseNode(item), 'endpoint');
      }
      add(panel, 'h3', '联系');
      add(panel, 'p', chosen.relation);
      add(panel, 'h3', '区别');
      add(panel, 'p', chosen.difference);
      add(panel, 'h3', '资料出处');
      const sources = add(panel, 'div', '', 'relation-sources');
      for (const citation of chosen.citations) {
        const {title, url} = evidence(citation);
        externalLink(sources, title + ' · 行 ' + url.split('#L')[1], url);
      }
    } else if (node) {
      add(panel, 'div', node.type, 'relation-state');
      add(panel, 'h2', node.label);
      add(panel, 'p', node.description);
      const imageKey = records?.[node.id]?.images?.[0];
      const image = assets?.[imageKey];
      if (image) {
        const preview = add(panel, 'figure', '', 'relation-figure');
        const img = add(preview, 'img');
        const path = image.path.split('/').map(encodeURIComponent).join('/');
        img.src = window.atlasImagePreviews?.[imageKey] || '../../' + path;
        img.alt = image.caption;
        img.addEventListener('error', () => preview.remove(), {once: true});
        add(preview, 'figcaption', image.caption);
        const source = image.source.split('/').map(encodeURIComponent).join('/');
        const sourceURL = 'https://github.com/jingwen706904-coder/tjw/blob/9ddc60d38a986c5a69e3de347652cab5b906ba77/' + source;
        externalLink(add(preview, 'div', '', 'relation-sources'), image.credit + ' · 图注', sourceURL + '?plain=1#L' + image.line);
      }
      const url = new URL(atlasURL);
      url.searchParams.set('node', node.id);
      const link = add(add(panel, 'p'), 'a', '在知识星图中定位 ↗', 'inspector-link');
      link.href = url;
    } else {
      const topic = topics.find(item => item.id === topicId);
      add(panel, 'div', '关系详情', 'relation-state');
      add(panel, 'h2', topic?.title || '从一条关系开始');
      add(panel, 'p', topic?.summary || '在图中点选知识元或连线，也可以从下方列表查看证据与辨析。');
    }

    const list = $('edge-list');
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const edge of linked) {
      const control = button(list, '', () => chooseEdge(edge), 'edge-button');
      if (edge.id === highlightedEdge) control.setAttribute('aria-current', 'true');
      add(control, 'i', '', 'legend-line ' + edge.kind);
      const label = add(control, 'span');
      add(label, 'strong', edge.type);
      add(label, 'small', byId.get(edge.a).label + ' / ' + byId.get(edge.b).label);
    }
    list.scrollTop = chosen ? scroll : 0;
  }
  $('reset').addEventListener('click', () => showTopic(topicId));
  $('zoom-in').addEventListener('click', () => svg.interrupt().call(zoom.scaleBy, 1.25));
  $('zoom-out').addEventListener('click', () => svg.interrupt().call(zoom.scaleBy, .8));
  $('details-jump').addEventListener('click', () => $('relation-inspector').scrollIntoView({
    behavior: reduceMotion.matches ? 'instant' : 'smooth'
  }));
  svg.on('click.camera', event => {
    if (event.defaultPrevented || event.target.closest('.rel-node, .relation-edge')) return;
    const [x, y] = d3.zoomTransform(svg.node()).invert(d3.pointer(event, svg.node()));
    focus(x, y);
  });

  const requested = byId.get(new URLSearchParams(location.search).get('node'));
  topicId = requested?.topic || null;
  render();
  if (requested) chooseNode(requested, false);
  let frame;
  new ResizeObserver(() => {
    if (width === $('graph-stage').clientWidth && height === $('graph-stage').clientHeight) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { svg.interrupt().call(zoom.transform, d3.zoomIdentity); render(); });
  }).observe($('graph-stage'));
})();


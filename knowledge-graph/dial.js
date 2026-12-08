(() => {
  'use strict';
  window.drawAtlasDial = (layer, {x, y, radius}) => {
    layer.attr('class', 'radial-dial').attr('transform', `translate(${x},${y})`)
      .attr('aria-hidden', 'true');
    const svg = d3.select(layer.node().ownerSVGElement);
    let defs = svg.select('defs.dial-defs');
    if (defs.empty()) {
      defs = svg.append('defs').attr('class', 'dial-defs');
      const glow = defs.append('radialGradient').attr('id', 'dial-luminance');
      glow.append('stop').attr('stop-color', '#b8f5d1').attr('stop-opacity', .43);
      glow.append('stop').attr('offset', '38%').attr('stop-color', '#77ceb0').attr('stop-opacity', .11);
      glow.append('stop').attr('offset', '100%').attr('stop-color', '#77ceb0').attr('stop-opacity', 0);
    }
    const polar = (angle, distance) => [Math.sin(angle) * distance, -Math.cos(angle) * distance];
    const angles = d3.range(80).map(index => ({index, angle: index * Math.PI / 40}));
    layer.selectAll('circle.dial-glow').data([radius * .55]).join('circle')
      .attr('class', 'dial-glow').attr('r', d => d);
    layer.selectAll('line.dial-axis').data(angles.filter(d => d.index % 10 === 0)).join('line')
      .attr('class', 'dial-axis').attr('x2', d => polar(d.angle, radius)[0]).attr('y2', d => polar(d.angle, radius)[1]);
    layer.selectAll('circle.dial-ring').data([.23, .42, .62, .8, 1]).join('circle')
      .attr('class', d => d === 1 ? 'dial-ring is-outer' : 'dial-ring').attr('r', d => d * radius);
    layer.selectAll('line.dial-tick').data(angles).join('line')
      .attr('class', d => 'dial-tick' + (d.index % 5 === 0 ? ' is-major' : ''))
      .attr('x1', d => polar(d.angle, radius)[0]).attr('y1', d => polar(d.angle, radius)[1])
      .attr('x2', d => polar(d.angle, radius + (d.index % 5 === 0 ? 8 : 3))[0])
      .attr('y2', d => polar(d.angle, radius + (d.index % 5 === 0 ? 8 : 3))[1]);
    layer.selectAll('text.dial-number').data(angles.filter(d => d.index % 5 === 0)).join('text')
      .attr('class', 'dial-number')
      .attr('x', d => polar(d.angle, radius + 19)[0]).attr('y', d => polar(d.angle, radius + 19)[1])
      .text(d => Math.round(d.index * 4.5) + '°');
  };
})();


// src/render.js
// Canvas 2D Neon Renderer for AURORA DRIFT (Enriched)

class Renderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mCanvas = minimapCanvas;
    this.mCtx = minimapCanvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  render(world) {
    let ctx = this.ctx;
    let p = world.player;
    let wWidth = world.width;
    let wHeight = world.height;
    let cW = this.canvas.width;
    let cH = this.canvas.height;

    // Camera translation centered on player
    let camX = cW / 2 - p.x;
    let camY = cH / 2 - p.y;

    // Clear base
    ctx.fillStyle = '#05050a';
    ctx.fillRect(0, 0, cW, cH);

    ctx.save();
    ctx.translate(camX, camY);

    // Viewport bounds for culling
    let viewLeft = p.x - cW / 2 - 200;
    let viewRight = p.x + cW / 2 + 200;
    let viewTop = p.y - cH / 2 - 200;
    let viewBottom = p.y + cH / 2 + 200;

    // 1. Draw Biome Ground & Grid
    this.drawBiomeAndGrid(ctx, p.x, p.y, wWidth, wHeight, viewLeft, viewTop, viewRight, viewBottom, world.beacons);

    // 2. Draw Beacons
    for (let b of world.beacons) {
      if (b.x < viewLeft || b.x > viewRight || b.y < viewTop || b.y > viewBottom) continue;
      this.drawBeacon(ctx, b);
    }

    // 3. Draw Decorative Props
    for (let prop of world.props) {
      if (prop.x < viewLeft || prop.x > viewRight || prop.y < viewTop || prop.y > viewBottom) continue;
      this.drawProp(ctx, prop);
    }

    // 4. Draw Ruins
    for (let r of world.ruins) {
      if (r.x + r.w < viewLeft || r.x > viewRight || r.y + r.h < viewTop || r.y > viewBottom) continue;
      this.drawRuin(ctx, r);
    }

    // 5. Draw Energy Cores
    for (let c of world.cores) {
      if (c.collected) continue;
      if (c.x < viewLeft || c.x > viewRight || c.y < viewTop || c.y > viewBottom) continue;
      this.drawCore(ctx, c);
    }

    // 6. Draw Projectiles
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#00f0ff';
    for (let proj of world.projectiles) {
      if (proj.x < viewLeft || proj.x > viewRight || proj.y < viewTop || proj.y > viewBottom) continue;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // 7. Draw Drones
    for (let d of world.drones) {
      if (d.x < viewLeft || d.x > viewRight || d.y < viewTop || d.y > viewBottom) continue;
      this.drawDrone(ctx, d, p);
    }

    // 8. Draw Particles (Additive Glow)
    ctx.globalCompositeOperation = 'lighter';
    for (let pt of world.particles) {
      if (pt.x < viewLeft || pt.x > viewRight || pt.y < viewTop || pt.y > viewBottom) continue;
      ctx.fillStyle = pt.color || '#00f0ff';
      ctx.fillRect(pt.x, pt.y, 3, 3);
    }
    ctx.globalCompositeOperation = 'source-over';

    // 9. Draw Player Hover-Rig
    this.drawPlayer(ctx, p);

    ctx.restore();

    // 10. Day-Night Tint Overlay & Vignette
    this.drawAtmosphere(ctx, world.timeOfDay, cW, cH);

    // 11. Render Minimap
    this.renderMinimap(world);
  }

  drawBiomeAndGrid(ctx, px, py, w, h, l, t, r, b, beacons) {
    // Large soft biome patches & filled biome base colors varying smoothly by region
    let tileSize = 500;
    let startTileX = Math.max(0, Math.floor(l / tileSize) * tileSize);
    let endTileX = Math.min(w, Math.ceil(r / tileSize) * tileSize);
    let startTileY = Math.max(0, Math.floor(t / tileSize) * tileSize);
    let endTileY = Math.min(h, Math.ceil(b / tileSize) * tileSize);

    const biomeBases = [
      'rgba(12, 18, 28, 0.95)',   // deep teal-slate
      'rgba(22, 12, 28, 0.95)',   // dark violet-plum
      'rgba(28, 16, 12, 0.95)',   // dark rust-amber
      'rgba(10, 26, 20, 0.95)'    // dark emerald
    ];
    const biomeAccents = [
      'rgba(0, 180, 220, 0.18)', 'rgba(180, 50, 220, 0.18)',
      'rgba(220, 140, 0, 0.15)', 'rgba(0, 220, 140, 0.18)'
    ];
    
    for (let tx = startTileX; tx < endTileX; tx += tileSize) {
      for (let ty = startTileY; ty < endTileY; ty += tileSize) {
        let hash = Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453;
        let baseIdx = Math.abs(Math.floor(hash * 7)) % biomeBases.length;
        
        // Filled biome base color varying smoothly by region
        ctx.fillStyle = biomeBases[baseIdx];
        ctx.fillRect(tx, ty, tileSize, tileSize);

        // Soft gradient overlay
        let grad = ctx.createRadialGradient(tx + tileSize/2, ty + tileSize/2, 50, tx + tileSize/2, ty + tileSize/2, tileSize * 0.8);
        grad.addColorStop(0, biomeAccents[baseIdx]);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(tx, ty, tileSize, tileSize);

        // Deterministic speckles / dots and short strokes per tile (hash from tile coords)
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.15)';
        ctx.lineWidth = 1;
        let numSpeckles = 6;
        for (let i = 0; i < numSpeckles; i++) {
          let h1 = Math.sin(tx * (i + 1.1) + ty * (i + 2.3)) * 10000;
          let h2 = Math.cos(tx * (i + 3.3) + ty * (i + 1.7)) * 10000;
          let sx = tx + Math.abs(h1 % (tileSize - 20)) + 10;
          let sy = ty + Math.abs(h2 % (tileSize - 20)) + 10;
          
          if (i % 2 === 0) {
            ctx.beginPath();
            ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.beginPath();
            let len = 6 + (Math.abs(h1) % 10);
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + len, sy + len * 0.5);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // Faint glowing road lines connecting beacons (dashed, low alpha) & map center
    if (beacons && beacons.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.15)';
      ctx.fillStyle = 'rgba(0, 240, 255, 0.05)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 12]);
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 6;

      let centerX = w / 2;
      let centerY = h / 2;

      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      for (let b of beacons) {
        ctx.lineTo(b.x, b.y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fill();

      // Inter-beacon connection web
      ctx.beginPath();
      for (let i = 0; i < beacons.length; i++) {
        let b1 = beacons[i];
        let b2 = beacons[(i + 1) % beacons.length];
        ctx.moveTo(b1.x, b1.y);
        ctx.lineTo(b2.x, b2.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.04)';
    ctx.lineWidth = 1;
    let gridSize = 100;
    let gStartX = Math.floor(l / gridSize) * gridSize;
    let gEndX = Math.ceil(r / gridSize) * gridSize;
    let gStartY = Math.floor(t / gridSize) * gridSize;
    let gEndY = Math.ceil(b / gridSize) * gridSize;

    for (let x = gStartX; x <= gEndX; x += gridSize) {
      if (x < 0 || x > w) continue;
      ctx.beginPath();
      ctx.moveTo(x, Math.max(0, t));
      ctx.lineTo(x, Math.min(h, b));
      ctx.stroke();
    }
    for (let y = gStartY; y <= gEndY; y += gridSize) {
      if (y < 0 || y > h) continue;
      ctx.beginPath();
      ctx.moveTo(Math.max(0, l), y);
      ctx.lineTo(Math.min(w, r), y);
      ctx.stroke();
    }
  }

  drawBeacon(ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);

    let alpha = b.visited ? 0.5 : 1.0;
    ctx.globalAlpha = alpha;

    // Filled translucent ring disc
    let ringGrad = ctx.createRadialGradient(0, 0, 5, 0, 0, b.radius);
    ringGrad.addColorStop(0, b.visited ? 'rgba(50, 50, 70, 0.4)' : 'rgba(0, 240, 255, 0.25)');
    ringGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();

    // Ground ring
    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.visited ? 1.5 : 3;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = b.visited ? 6 : 22;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating dashed outer ring
    if (!b.visited) {
      ctx.save();
      let rotTime = Date.now() * 0.001;
      ctx.rotate(rotTime);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Brighter pillar (vertical gradient)
    let pillarGrad = ctx.createLinearGradient(0, -350, 0, 0);
    pillarGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
    pillarGrad.addColorStop(0.15, b.color);
    pillarGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pillarGrad;
    ctx.fillRect(-18, -350, 36, 350);

    // Beacon base core
    ctx.fillStyle = b.visited ? '#333344' : b.color;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    // Label with dark pill background
    let labelText = b.visited ? `${b.name} [ACTIVE]` : b.name;
    ctx.font = '12px monospace';
    let textWidth = ctx.measureText(labelText).width;
    
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(10, 10, 20, 0.85)';
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 1;
    let pillY = -b.radius - 22;
    let pillH = 20;
    let pillW = textWidth + 16;
    ctx.beginPath();
    ctx.roundRect(-pillW / 2, pillY - pillH / 2, pillW, pillH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = b.visited ? '#9999aa' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 0, pillY);

    ctx.restore();
  }

  drawProp(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.rot);

    // Prop drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(3, prop.size * 0.5, prop.size * 0.4, prop.size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    if (prop.type === 'crystal') {
      // Filled crystal with facet lines & gradient
      let grad = ctx.createLinearGradient(0, -prop.size, 0, prop.size);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.3, prop.color);
      grad.addColorStop(1, '#050510');

      ctx.fillStyle = grad;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.shadowColor = prop.color;
      ctx.shadowBlur = 14;

      ctx.beginPath();
      ctx.moveTo(0, -prop.size);
      ctx.lineTo(prop.size * 0.5, 0);
      ctx.lineTo(0, prop.size);
      ctx.lineTo(-prop.size * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crystal facet lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -prop.size);
      ctx.lineTo(0, prop.size);
      ctx.moveTo(-prop.size * 0.5, 0);
      ctx.lineTo(prop.size * 0.5, 0);
      ctx.stroke();
    } else if (prop.type === 'rock') {
      ctx.fillStyle = 'rgba(25, 25, 38, 0.95)';
      ctx.strokeStyle = prop.color;
      ctx.lineWidth = 2;
      ctx.shadowColor = prop.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      let s = prop.size * 0.6;
      ctx.moveTo(-s, -s * 0.5);
      ctx.lineTo(s * 0.8, -s);
      ctx.lineTo(s, s * 0.7);
      ctx.lineTo(-s * 0.6, s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (prop.type === 'cactus') {
      ctx.fillStyle = 'rgba(0, 255, 136, 0.15)';
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#00ff88';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(0, prop.size * 0.6);
      ctx.lineTo(0, -prop.size * 0.6);
      ctx.moveTo(-prop.size * 0.4, -prop.size * 0.2);
      ctx.lineTo(0, -prop.size * 0.4);
      ctx.lineTo(prop.size * 0.4, -prop.size * 0.5);
      ctx.stroke();
    } else if (prop.type === 'ruin-pillar') {
      ctx.fillStyle = 'rgba(15, 15, 25, 0.95)';
      ctx.strokeStyle = prop.color;
      ctx.lineWidth = 2;
      ctx.shadowColor = prop.color;
      ctx.shadowBlur = 12;
      ctx.fillRect(-prop.size * 0.3, -prop.size * 0.5, prop.size * 0.6, prop.size);
      ctx.strokeRect(-prop.size * 0.3, -prop.size * 0.5, prop.size * 0.6, prop.size);
    }

    ctx.restore();
  }

  drawRuin(ctx, r) {
    ctx.save();
    // Drop shadow offset
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(r.x + 12, r.y + 12, r.w, r.h);

    // Main ruin body with gradient fill
    let ruinGrad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    ruinGrad.addColorStop(0, '#151528');
    ruinGrad.addColorStop(1, '#080812');
    ctx.fillStyle = ruinGrad;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = r.color;
    ctx.shadowBlur = 16;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeRect(r.x, r.y, r.w, r.h);

    // Inner courtyard lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.shadowBlur = 0;
    ctx.strokeRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16);
    
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x + r.w, r.y + r.h);
    ctx.moveTo(r.x + r.w, r.y);
    ctx.lineTo(r.x, r.y + r.h);
    ctx.stroke();

    // Corner lights
    ctx.fillStyle = r.color;
    ctx.shadowColor = r.color;
    ctx.shadowBlur = 10;
    let dotOffset = 4;
    ctx.fillRect(r.x - dotOffset, r.y - dotOffset, 8, 8);
    ctx.fillRect(r.x + r.w - dotOffset, r.y - dotOffset, 8, 8);
    ctx.fillRect(r.x - dotOffset, r.y + r.h - dotOffset, 8, 8);
    ctx.fillRect(r.x + r.w - dotOffset, r.y + r.h - dotOffset, 8, 8);

    ctx.restore();
  }

  drawCore(ctx, c) {
    c.pulseOffset += 0.05;
    let glow = 14 + Math.sin(c.pulseOffset) * 10;
    ctx.save();
    ctx.translate(c.x, c.y);

    // Light pool on ground below core
    ctx.save();
    ctx.globalAlpha = 0.35 + Math.sin(c.pulseOffset) * 0.15;
    let lightPool = ctx.createRadialGradient(0, 0, 5, 0, 0, c.radius * 3.5);
    lightPool.addColorStop(0, 'rgba(240, 255, 0, 0.5)');
    lightPool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lightPool;
    ctx.beginPath();
    ctx.arc(0, 0, c.radius * 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.rotate(c.pulseOffset * 0.5);

    // Outer ring
    ctx.strokeStyle = 'rgba(240, 255, 0, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#f0ff00';
    ctx.shadowBlur = glow;
    ctx.beginPath();
    ctx.arc(0, 0, c.radius * 1.5, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating diamond core (bigger filled diamond)
    let dSize = c.radius * 1.6;
    let coreGrad = ctx.createLinearGradient(0, -dSize, 0, dSize);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.5, '#f0ff00');
    coreGrad.addColorStop(1, '#ff8800');

    ctx.fillStyle = coreGrad;
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -dSize);
    ctx.lineTo(dSize, 0);
    ctx.lineTo(0, dSize);
    ctx.lineTo(-dSize, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  drawDrone(ctx, d, p) {
    ctx.save();
    ctx.translate(d.x, d.y);
    let angleToPlayer = Math.atan2(p.y - d.y, p.x - d.x);
    ctx.rotate(angleToPlayer);

    // Drone drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(4, 10, 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bigger filled angular bodies
    let droneGrad = ctx.createLinearGradient(-18, 0, 22, 0);
    droneGrad.addColorStop(0, '#251528');
    droneGrad.addColorStop(0.5, '#151522');
    droneGrad.addColorStop(1, '#ff007f');

    ctx.fillStyle = droneGrad;
    ctx.strokeStyle = '#ff007f';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#ff007f';
    ctx.shadowBlur = 16;

    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-14, -14);
    ctx.lineTo(-6, -2);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-6, 2);
    ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glow eye (bigger, brighter)
    ctx.fillStyle = '#ff2222';
    ctx.shadowColor = '#ff0000';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(6, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Health arc above
    let hpPercent = Math.max(0, d.health / 30);
    ctx.strokeStyle = 'rgba(255, 0, 127, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 22, -Math.PI * hpPercent, Math.PI * hpPercent);
    ctx.stroke();

    ctx.restore();
  }

  drawPlayer(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);

    // Stronger hover shadow ellipse beneath rig
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.beginPath();
    ctx.ellipse(0, 16, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Headlight cone in facing direction (stronger additive blend)
    ctx.save();
    ctx.rotate(p.angle);
    ctx.globalCompositeOperation = 'lighter';
    let lightGrad = ctx.createRadialGradient(0, 0, 15, 0, 0, 320);
    lightGrad.addColorStop(0, 'rgba(0, 240, 255, 0.45)');
    lightGrad.addColorStop(0.5, 'rgba(255, 0, 127, 0.15)');
    lightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lightGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 320, -0.45, 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.rotate(p.angle);

    // Glow shadow
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 24;

    // Player rig ~2.2x bigger (scale factor ~2.2 compared to base ~10-14 size, here vertex coordinates scaled)
    let bodyGrad = ctx.createLinearGradient(-30, 0, 35, 0);
    bodyGrad.addColorStop(0, '#ff007f');
    bodyGrad.addColorStop(0.4, '#201530');
    bodyGrad.addColorStop(1, '#00f0ff');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2.5;

    // Wings & Body polygon (~2.2x larger)
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(-26, -28);
    ctx.lineTo(-12, -8);
    ctx.lineTo(-32, 0);
    ctx.lineTo(-12, 8);
    ctx.lineTo(-26, 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Thruster flames when boosting / speed high
    let isBoosting = p.boosting || (p.vx * p.vx + p.vy * p.vy > 150);
    if (isBoosting) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      let flameLen = 25 + Math.random() * 15;
      let flameGrad = ctx.createLinearGradient(-32, 0, -32 - flameLen, 0);
      flameGrad.addColorStop(0, '#ffffff');
      flameGrad.addColorStop(0.3, '#00ffff');
      flameGrad.addColorStop(1, 'rgba(255, 0, 127, 0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-32, -10);
      ctx.lineTo(-32 - flameLen, 0);
      ctx.lineTo(-32, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Side thrusters
    ctx.fillStyle = '#ff007f';
    ctx.fillRect(-22, -32, 12, 6);
    ctx.fillRect(-22, 26, 12, 6);

    // Cockpit highlight dome
    let cockpitGrad = ctx.createRadialGradient(6, 0, 1, 6, 0, 10);
    cockpitGrad.addColorStop(0, '#ffffff');
    cockpitGrad.addColorStop(0.5, '#00ffff');
    cockpitGrad.addColorStop(1, '#004488');
    ctx.fillStyle = cockpitGrad;
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(6, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawAtmosphere(ctx, timeOfDay, w, h) {
    // timeOfDay 0..1: dawn amber, noon clear, dusk magenta, night deep blue
    let r = 0, g = 0, b = 0, a = 0.15;
    if (timeOfDay < 0.25) {
      // Dawn (amber)
      r = 255; g = 140; b = 40; a = 0.2;
    } else if (timeOfDay < 0.5) {
      // Noon (clear / subtle warm sun)
      r = 255; g = 255; b = 240; a = 0.05;
    } else if (timeOfDay < 0.75) {
      // Dusk (magenta)
      r = 200; g = 40; b = 150; a = 0.25;
    } else {
      // Night (deep blue)
      r = 10; g = 20; b = 60; a = 0.4;
    }

    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a})`;
    ctx.fillRect(0, 0, w, h);

    // Vignette overlay
    let vig = ctx.createRadialGradient(w/2, h/2, Math.min(w,h)*0.3, w/2, h/2, Math.max(w,h)*0.7);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  renderMinimap(world) {
    let mCtx = this.mCtx;
    let mw = this.mCanvas.width;
    let mh = this.mCanvas.height;
    mCtx.clearRect(0, 0, mw, mh);

    // Minimap dark background & border
    mCtx.fillStyle = 'rgba(10, 10, 20, 0.9)';
    mCtx.fillRect(0, 0, mw, mh);
    mCtx.strokeStyle = '#00f0ff';
    mCtx.lineWidth = 1.5;
    mCtx.strokeRect(0, 0, mw, mh);

    let scaleX = mw / world.width;
    let scaleY = mh / world.height;

    // Draw Ruins
    mCtx.fillStyle = 'rgba(0, 240, 255, 0.15)';
    for (let r of world.ruins) {
      mCtx.fillRect(r.x * scaleX, r.y * scaleY, Math.max(1, r.w * scaleX), Math.max(1, r.h * scaleY));
    }

    // Draw Beacons (visited filled white center)
    for (let b of world.beacons) {
      mCtx.fillStyle = b.color;
      mCtx.beginPath();
      mCtx.arc(b.x * scaleX, b.y * scaleY, 3.5, 0, Math.PI * 2);
      mCtx.fill();
      if (b.visited) {
        mCtx.fillStyle = '#ffffff';
        mCtx.beginPath();
        mCtx.arc(b.x * scaleX, b.y * scaleY, 1.5, 0, Math.PI * 2);
        mCtx.fill();
      }
    }

    // Draw Cores (yellow dots)
    mCtx.fillStyle = '#f0ff00';
    for (let c of world.cores) {
      if (!c.collected) {
        mCtx.fillRect(c.x * scaleX - 1.5, c.y * scaleY - 1.5, 3, 3);
      }
    }

    // Draw Drones
    mCtx.fillStyle = '#ff007f';
    for (let d of world.drones) {
      mCtx.fillRect(d.x * scaleX - 1, d.y * scaleY - 1, 2, 2);
    }

    // Draw Player (white triangle oriented)
    mCtx.save();
    let px = world.player.x * scaleX;
    let py = world.player.y * scaleY;
    mCtx.translate(px, py);
    mCtx.rotate(world.player.angle);
    mCtx.fillStyle = '#ffffff';
    mCtx.beginPath();
    mCtx.moveTo(5, 0);
    mCtx.lineTo(-4, -3);
    mCtx.lineTo(-2, 0);
    mCtx.lineTo(-4, 3);
    mCtx.closePath();
    mCtx.fill();
    mCtx.restore();
  }
}

// src/world.js
// Procedural world generation and entities for AURORA DRIFT

class World {
  constructor() {
    this.width = 6000;
    this.height = 6000;
    this.timeOfDay = 0;
    this.score = 0;
    this.kills = 0;
    this.beaconsVisited = 0;
    this.ruins = [];
    this.cores = [];
    this.drones = [];
    this.projectiles = [];
    this.particles = [];
    this.beacons = [];
    this.props = [];
    this.player = {
      x: 3000,
      y: 3000,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      maxSpeed: 6,
      boostSpeed: 11,
      accel: 0.15,
      friction: 0.96,
      turnRate: 0.04,
      health: 100,
      maxHealth: 100,
      coresCollected: 0,
      level: 1,
      upgradePoints: 0,
      weaponLevel: 1,
      armorLevel: 1,
      pulseCooldown: 0,
      fireCooldown: 0
    };
    this.questState = {
      totalCores: 12,
      description: "Secure 12 Energy Cores across the 6000x6000 wasteland and activate the 8 beacons."
    };
    this.generate();
  }

  generate() {
    // Deterministic seeded RNG (mulberry32, seed 20261224)
    let seed = 20261224;
    let random = () => {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };

    // 8 Named Landmarks / Beacons spread out
    const beaconNames = [
      "Neon Spire", "Crystal Hollow", "Rust Cathedral", "Aurora Gate",
      "Sunken Relay", "Glass Dunes", "Ember Vault", "Silent Observatory"
    ];
    const beaconColors = ['#00f0ff', '#ff007f', '#f0ff00', '#00ff88', '#ff8800', '#aa00ff', '#00ffff', '#ff00aa'];
    
    for (let i = 0; i < 8; i++) {
      // Spread across quadrants avoiding immediate center
      let angle = (i / 8) * Math.PI * 2;
      let dist = 1400 + random() * 1600;
      this.beacons.push({
        name: beaconNames[i],
        x: 3000 + Math.cos(angle) * dist,
        y: 3000 + Math.sin(angle) * dist,
        color: beaconColors[i],
        radius: 90,
        visited: false
      });
    }

    // Generate ~350 decorative props avoiding center spawn
    const propTypes = ['crystal', 'rock', 'cactus', 'ruin-pillar'];
    const propColors = ['#00f0ff', '#ff007f', '#f0ff00', '#555577', '#334455'];
    for (let i = 0; i < 350; i++) {
      let px, py, distToCenter;
      do {
        px = random() * (this.width - 400) + 200;
        py = random() * (this.height - 400) + 200;
        distToCenter = Math.hypot(px - 3000, py - 3000);
      } while (distToCenter < 500);

      this.props.push({
        type: propTypes[Math.floor(random() * propTypes.length)],
        x: px,
        y: py,
        size: 15 + random() * 35,
        rot: random() * Math.PI * 2,
        color: propColors[Math.floor(random() * propColors.length)]
      });
    }

    // Generate ~70 cyberpunk ruins / obstacles with varied colors
    const ruinColors = ['#00f0ff', '#ff007f', '#f0ff00', '#9900ff', '#00ffaa', '#ff5500'];
    for (let i = 0; i < 70; i++) {
      let rx, ry, distToCenter;
      do {
        rx = random() * (this.width - 600) + 300;
        ry = random() * (this.height - 600) + 300;
        distToCenter = Math.hypot(rx - 3000, ry - 3000);
      } while (distToCenter < 400);

      this.ruins.push({
        x: rx,
        y: ry,
        w: 60 + random() * 120,
        h: 60 + random() * 120,
        color: ruinColors[Math.floor(random() * ruinColors.length)],
        health: 50
      });
    }

    // Generate 24 energy cores to collect
    for (let i = 0; i < this.questState.totalCores; i++) {
      this.cores.push({
        id: i,
        x: random() * (this.width - 600) + 300,
        y: random() * (this.height - 600) + 300,
        radius: 16,
        collected: false,
        pulseOffset: random() * Math.PI * 2
      });
    }

    // Generate 26 hostile rogue drones
    for (let i = 0; i < 26; i++) {
      this.drones.push({
        x: random() * (this.width - 400) + 200,
        y: random() * (this.height - 400) + 200,
        vx: 0,
        vy: 0,
        speed: 1.5 + random() * 1.5,
        radius: 14,
        health: 30,
        state: 'patrol',
        targetX: 3000,
        targetY: 3000,
        timer: random() * 100
      });
    }
  }

  update(input, dt) {
    let p = this.player;

    // Time of day: full cycle ~4 minutes at 60fps (14400 frames), wrap 0..1
    this.timeOfDay = (this.timeOfDay + 1 / 14400) % 1;

    // Engine trail particles when speed > 1 (more/brighter when boosting, cyan/magenta, life ~25)
    if (p.speed > 1) {
      let isBoosting = (input.boost || input.touchBoost) && ((input.up || input.touchUp) || p.speed > p.maxSpeed);
      let count = isBoosting ? 3 : 1;
      let backX = p.x - Math.cos(p.angle) * 18;
      let backY = p.y - Math.sin(p.angle) * 18;
      for (let i = 0; i < count; i++) {
        let color = (Math.random() < 0.5) ? '#00f0ff' : '#ff007f';
        this.particles.push({
          x: backX + (Math.random() - 0.5) * 6,
          y: backY + (Math.random() - 0.5) * 6,
          vx: -p.vx * 0.2 + (Math.random() - 0.5) * (isBoosting ? 2 : 1),
          vy: -p.vy * 0.2 + (Math.random() - 0.5) * (isBoosting ? 2 : 1),
          life: 25,
          color: color
        });
      }
    }

    // Turning
    let turn = 0;
    if (input.left || input.touchLeft) turn -= 1;
    if (input.right || input.touchRight) turn += 1;
    p.angle += turn * p.turnRate * (p.speed / p.maxSpeed || 0.5);

    // Acceleration & Braking / Reverse
    let throttle = 0;
    if (input.up || input.touchUp) throttle = 1;
    if (input.down || input.touchDown) throttle = -0.5;

    let isBoosting = (input.boost || input.touchBoost) && throttle > 0;
    let currentMax = isBoosting ? p.boostSpeed : p.maxSpeed;

    if (throttle > 0) {
      p.speed += p.accel * (isBoosting ? 1.8 : 1);
    } else if (throttle < 0) {
      p.speed -= p.accel * 0.7;
    } else {
      p.speed *= p.friction;
    }

    if (p.speed > currentMax) p.speed = currentMax;
    if (p.speed < -p.maxSpeed * 0.4) p.speed = -p.maxSpeed * 0.4;

    // Velocity vector based on angle
    p.vx = Math.cos(p.angle) * p.speed;
    p.vy = Math.sin(p.angle) * p.speed;

    p.x += p.vx;
    p.y += p.vy;

    // World bounds collision
    p.x = Math.max(50, Math.min(this.width - 50, p.x));
    p.y = Math.max(50, Math.min(this.height - 50, p.y));

    // Beacon detection
    for (let b of this.beacons) {
      if (!b.visited && Math.hypot(p.x - b.x, p.y - b.y) < b.radius) {
        b.visited = true;
        this.beaconsVisited++;
        this.score += 500;
        p.upgradePoints += 3;
        p.health = Math.min(p.maxHealth, p.health + 25);
        this.questState.description = `${b.name} activated! Beacons ${this.beaconsVisited}/8, Cores ${p.coresCollected}/${this.questState.totalCores}.`;
        
        // Burst particles in beacon color
        for (let i = 0; i < 40; i++) {
          let a = (i / 40) * Math.PI * 2;
          let spd = 2 + Math.random() * 4;
          this.particles.push({
            x: b.x, y: b.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 40,
            color: b.color
          });
        }
      }
    }

    // Weapons / Fire
    if (p.fireCooldown > 0) p.fireCooldown--;
    if ((input.fire || input.touchFire) && p.fireCooldown === 0) {
      p.fireCooldown = 15 - p.weaponLevel * 2;
      let bx = p.x + Math.cos(p.angle) * 20;
      let by = p.y + Math.sin(p.angle) * 20;
      this.projectiles.push({
        x: bx,
        y: by,
        vx: Math.cos(p.angle) * 12 + p.vx * 0.5,
        vy: Math.sin(p.angle) * 12 + p.vy * 0.5,
        life: 60,
        faction: 'player'
      });
    }

    // Pulse ability (clear nearby bullets/drones)
    if (p.pulseCooldown > 0) p.pulseCooldown--;
    if (input.pulse && p.pulseCooldown === 0) {
      p.pulseCooldown = 180; // 3 sec at 60fps
      // Spawn shockwave particles
      for (let i = 0; i < 30; i++) {
        let a = (i / 30) * Math.PI * 2;
        this.particles.push({
          x: p.x, y: p.y,
          vx: Math.cos(a) * 6, vy: Math.sin(a) * 6,
          life: 30, color: '#f0ff00'
        });
      }
      // Push drones back
      for (let d of this.drones) {
        let dist = Math.hypot(d.x - p.x, d.y - p.y);
        if (dist < 180) {
          d.vx += (d.x - p.x) / dist * 8;
          d.vy += (d.y - p.y) / dist * 8;
          d.health -= 20;
        }
      }
    }

    // Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      let proj = this.projectiles[i];
      proj.x += proj.vx;
      proj.y += proj.vy;
      proj.life--;

      // Check collision with ruins
      for (let r of this.ruins) {
        if (proj.x > r.x && proj.x < r.x + r.w && proj.y > r.y && proj.y < r.y + r.h) {
          proj.life = 0;
          break;
        }
      }

      // Check collision with drones if player proj
      if (proj.faction === 'player') {
        for (let d of this.drones) {
          if (Math.hypot(proj.x - d.x, proj.y - d.y) < d.radius + 4) {
            d.health -= 15 * p.weaponLevel;
            proj.life = 0;
            break;
          }
        }
      }

      if (proj.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }

    // Update Drones
    for (let i = this.drones.length - 1; i >= 0; i--) {
      let d = this.drones[i];
      let distToPlayer = Math.hypot(p.x - d.x, p.y - d.y);

      if (distToPlayer < 400) {
        d.state = 'attack';
        let angleToP = Math.atan2(p.y - d.y, p.x - d.x);
        d.vx += Math.cos(angleToP) * 0.2;
        d.vy += Math.sin(angleToP) * 0.2;
      } else {
        d.state = 'patrol';
        d.timer--;
        if (d.timer <= 0) {
          d.targetX = d.x + (Math.random() - 0.5) * 400;
          d.targetY = d.y + (Math.random() - 0.5) * 400;
          d.timer = 150;
        }
        let angleToT = Math.atan2(d.targetY - d.y, d.targetX - d.x);
        d.vx += Math.cos(angleToT) * 0.1;
        d.vy += Math.sin(angleToT) * 0.1;
      }

      d.vx *= 0.92;
      d.vy *= 0.92;
      d.x += d.vx;
      d.y += d.vy;

      // Drone collision with player
      if (distToPlayer < d.radius + 12) {
        p.health -= 0.5 / p.armorLevel;
      }

      if (d.health <= 0) {
        // Drop particles
        for (let k = 0; k < 10; k++) {
          this.particles.push({
            x: d.x, y: d.y,
            vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5,
            life: 25, color: '#ff007f'
          });
        }
        this.score += 100;
        this.kills++;
        p.upgradePoints += 1;
        this.drones.splice(i, 1);
      }
    }

    // Check Core pickups
    for (let c of this.cores) {
      if (!c.collected && Math.hypot(p.x - c.x, p.y - c.y) < c.radius + 12) {
        c.collected = true;
        p.coresCollected++;
        this.score += 250;
        p.upgradePoints += 2;
        if (p.coresCollected >= this.questState.totalCores) {
          this.questState.description = "All Cores Secured! Sector Purged. Ready for next jump.";
        } else {
          this.questState.description = `Cores: ${p.coresCollected}/${this.questState.totalCores} secured. Keep exploring.`;
        }
      }
    }

    // Check Ruins collision for player
    for (let r of this.ruins) {
      if (p.x > r.x - 12 && p.x < r.x + r.w + 12 && p.y > r.y - 12 && p.y < r.y + r.h + 12) {
        p.speed *= -0.5;
        p.health -= 0.2 / p.armorLevel;
      }
    }

    // Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      let pt = this.particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.life--;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }
}

// src/game.js
// Game controller and state machine for AURORA DRIFT (Enriched)

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.minimap = document.getElementById('minimap');
    this.world = null;
    this.renderer = null;
    this.state = 'start'; // 'start', 'playing', 'paused', 'victory', 'gameover'
    
    // Tracking elapsed seconds while playing
    this.elapsedSeconds = 0;
    this._timeAccumulator = 0;

    // Banner queue / management
    this._bannerTimer = null;

    this.input = {
      up: false,
      down: false,
      left: false,
      right: false,
      boost: false,
      fire: false,
      pulse: false,
      touchUp: false,
      touchDown: false,
      touchLeft: false,
      touchRight: false,
      touchBoost: false,
      touchFire: false
    };

    // Expose window.__game for debugging (as required)
    window.__game = this;

    this.initDOM();
    this.checkDemoParams();
  }

  initDOM() {
    this.overlay = document.getElementById('overlay');
    this.ovTitle = document.getElementById('ov-title');
    this.ovSub = document.getElementById('ov-sub');
    this.startBtn = document.getElementById('start-btn');
    this.banner = document.getElementById('banner');

    this.hudHealth = document.getElementById('hud-health');
    this.hudCores = document.getElementById('hud-cores');
    this.hudLevel = document.getElementById('hud-level');
    this.hudSpeed = document.getElementById('hud-speed');
    this.hudQuest = document.getElementById('hud-quest');

    this.startBtn.addEventListener('click', () => {
      if (this.state === 'victory' || this.state === 'gameover') {
        this.restart();
      } else {
        this.start();
      }
    });

    window.addEventListener('keydown', (e) => this.handleKey(e, true));
    window.addEventListener('keyup', (e) => this.handleKey(e, false));

    // Touch controls setup
    document.querySelectorAll('.t-btn').forEach(btn => {
      let action = btn.dataset.touch;
      if (!action) return;
      let mapKey = 'touch' + action.charAt(0).toUpperCase() + action.slice(1);

      ['pointerdown', 'touchstart'].forEach(evt => {
        btn.addEventListener(evt, (e) => {
          e.preventDefault();
          this.input[mapKey] = true;
          btn.classList.add('active');
        });
      });

      ['pointerup', 'pointercancel', 'touchend'].forEach(evt => {
        btn.addEventListener(evt, (e) => {
          e.preventDefault();
          this.input[mapKey] = false;
          btn.classList.remove('active');
        });
      });
    });
  }

  checkDemoParams() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot) {
      // Auto-start without overlay for demo mode
      this.start();
      let p = this.world.player;
      let targetBeacon = this.world.beacons[0];

      if (shot === '1') {
        // 1: near a beacon with cores/drones nearby, timeOfDay dawn (~0.1)
        this.world.timeOfDay = 0.1;
        targetBeacon = this.world.beacons[1] || this.world.beacons[0];
        p.x = targetBeacon.x + 80;
        p.y = targetBeacon.y + 80;
      } else if (shot === '2') {
        // 2: boosting through props/ruins, noon (~0.35), speed high, particles
        this.world.timeOfDay = 0.35;
        p.speed = p.boostSpeed;
        p.x = 3000 + 400;
        p.y = 3000 + 400;
        this.input.up = true;
        this.input.boost = true;
      } else if (shot === '3') {
        // 3: night near Crystal Hollow beacon, drones close, firing
        this.world.timeOfDay = 0.85;
        let crystalBeacon = this.world.beacons.find(b => b.name === 'Crystal Hollow') || this.world.beacons[1];
        if (crystalBeacon) {
          p.x = crystalBeacon.x + 60;
          p.y = crystalBeacon.y + 60;
        }
        for (let i = 0; i < 3; i++) {
          if (this.world.drones[i]) {
            this.world.drones[i].x = p.x + (i - 1) * 50;
            this.world.drones[i].y = p.y - 60;
          }
        }
        this.input.fire = true;
      } else if (shot === '4') {
        // 4: dusk, several cores collected HUD, banner showing beacon activated
        this.world.timeOfDay = 0.65;
        p.coresCollected = 10;
        p.upgradePoints = 8;
        this.showBanner("SUNKEN RELAY ACTIVATED");
      }

      this._isAutopilot = true;
    }
  }

  handleKey(e, isDown) {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp': this.input.up = isDown; break;
      case 'KeyS':
      case 'ArrowDown': this.input.down = isDown; break;
      case 'KeyA':
      case 'ArrowLeft': this.input.left = isDown; break;
      case 'KeyD':
      case 'ArrowRight': this.input.right = isDown; break;
      case 'ShiftLeft':
      case 'ShiftRight': this.input.boost = isDown; break;
      case 'Space':
        if (isDown && this.state === 'playing') this.input.pulse = true;
        else if (!isDown) this.input.pulse = false;
        break;
      case 'KeyE':
        if (isDown && this.state === 'playing') this.tryUpgrade();
        break;
      case 'KeyP':
        if (isDown) this.togglePause();
        break;
    }
  }

  start() {
    this.world = new World();
    this.renderer = new Renderer(this.canvas, this.minimap);
    this.state = 'playing';
    this.elapsedSeconds = 0;
    this._timeAccumulator = 0;
    this.overlay.style.display = 'none';
    this.showBanner("SECTOR 1: INITIALIZED");
    requestAnimationFrame(() => this.loop());
  }

  restart() {
    this.start();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.ovTitle.textContent = "PAUSED";
      this.ovSub.textContent = "System suspended. Press P to resume.";
      this.startBtn.textContent = "RESUME ENGINE";
      this.overlay.style.display = 'flex';
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.overlay.style.display = 'none';
    }
  }

  tryUpgrade() {
    let p = this.world.player;
    let nearBeacon = false;
    for (let b of this.world.beacons) {
      if (Math.hypot(p.x - b.x, p.y - b.y) <= 140) {
        nearBeacon = true;
        break;
      }
    }

    if (!nearBeacon) {
      this.showBanner('Find a beacon to upgrade');
      return;
    }

    if (p.upgradePoints >= 2) {
      p.upgradePoints -= 2;
      p.weaponLevel++;
      p.armorLevel++;
      p.maxHealth += 25;
      p.health = p.maxHealth;
      this.showBanner(`RIG UPGRADED! (Weapon Lvl ${p.weaponLevel})`);
    } else {
      this.showBanner(`Near beacon: Need 2 upgrade points (Have ${p.upgradePoints})`);
    }
  }

  showBanner(text) {
    if (this._bannerTimer) {
      clearTimeout(this._bannerTimer);
      this._bannerTimer = null;
    }
    this.banner.textContent = text;
    this.banner.classList.add('show');
    this._bannerTimer = setTimeout(() => {
      this.banner.classList.remove('show');
      this._bannerTimer = null;
    }, 2500);
  }

  loop() {
    if (this.state !== 'playing') return;

    this._timeAccumulator += 1;
    if (this._timeAccumulator >= 60) {
      this.elapsedSeconds += Math.floor(this._timeAccumulator / 60);
      this._timeAccumulator %= 60;
    }

    if (this._isAutopilot) {
      this.input.up = true;
      this.input.boost = true;
      this.input.left = Math.sin(Date.now() * 0.002) > 0;
      this.input.right = Math.sin(Date.now() * 0.002) <= 0;
      if (Math.random() < 0.02) this.input.fire = !this.input.fire;
    }

    this.world.update(this.input, 1);
    this.renderer.render(this.world);

    let p = this.world.player;

    this.hudLevel.textContent = `Lvl: ${p.level} / Pts: ${p.upgradePoints} (E)`;
    this.hudCores.textContent = `Cores: ${p.coresCollected}/${this.world.questState.totalCores}`;
    this.hudQuest.textContent = `Status: ${this.world.questState.description} | Score: ${this.world.score}`;
    this.hudSpeed.textContent = `${Math.round(Math.abs(p.speed) * 20)} KM/H`;

    let currentHp = Math.max(0, Math.round(p.health));
    this.hudHealth.textContent = `HP: ${currentHp}/${p.maxHealth}`;
    if (currentHp < 30) {
      this.hudHealth.style.borderColor = '#ff007f';
      this.hudHealth.style.color = '#ff007f';
      this.hudHealth.style.boxShadow = '0 0 15px rgba(255,0,127,0.5)';
    } else {
      this.hudHealth.style.borderColor = '';
      this.hudHealth.style.color = '';
      this.hudHealth.style.boxShadow = '';
    }

    if (p.coresCollected >= 12 && this.world.beaconsVisited >= 4) {
      this.state = 'victory';
      this.ovTitle.textContent = "VICTORY ACHIEVED";
      this.ovSub.textContent = `Sector secured! Score: ${this.world.score} | Kills: ${this.world.kills} | Time: ${this.elapsedSeconds}s`;
      this.startBtn.textContent = "REPLAY SECTOR";
      this.overlay.style.display = 'flex';
      return;
    }

    if (p.health <= 0) {
      this.state = 'gameover';
      this.ovTitle.textContent = "RIG DESTROYED";
      this.ovSub.textContent = `Your vehicle succumbed to wasteland hazards. Final Score: ${this.world.score}`;
      this.startBtn.textContent = "REBOOT ENGINE";
      this.overlay.style.display = 'flex';
      return;
    }

    requestAnimationFrame(() => this.loop());
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__gameInstance = new Game();
});

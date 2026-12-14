(function (root) {
  const { GAME_CONFIG, getMapById } = root.CaminaMaps;
  const { drawCharacter, drawGuardian, drawObstacle, roundRectPath } = root.GameSprites;

  class ArenaRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.camY = GAME_CONFIG.ARENA_HEIGHT - 640;
      this.turnRatio = 0;
      this.laserFlashes = [];
      this.slapBursts = [];
      this.groundCache = null;
      this.groundCacheMapId = null;
      this.particles = Array.from({ length: 30 }, () => ({
        x: Math.random() * GAME_CONFIG.ARENA_WIDTH,
        y: Math.random() * GAME_CONFIG.ARENA_HEIGHT,
        size: 1.6 + Math.random() * 2.2,
        speed: 0.4 + Math.random() * 0.85,
        drift: (Math.random() - 0.5) * 0.45
      }));

      this._onResize = () => {
        this._syncCanvasSize();
      };
      window.addEventListener('resize', this._onResize);
      if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
        this._resizeObs = new ResizeObserver(this._onResize);
        this._resizeObs.observe(this.canvas.parentElement);
      }
    }

    _syncCanvasSize() {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.max(320, Math.round(rect.width * dpr));
      const targetH = Math.max(320, Math.round(rect.height * dpr));
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
    }

    resetForNewMatch() {
      this.camY = GAME_CONFIG.ARENA_HEIGHT - 640;
      this.turnRatio = 0;
      this.laserFlashes = [];
      this.slapBursts = [];
    }

    triggerCaughtLaser(player) {
      this.laserFlashes.push({
        x: player.x,
        y: player.y,
        createdAt: performance.now()
      });
    }

    triggerSlapEffect(x, y, hit) {
      this.slapBursts.push({
        x,
        y,
        hit,
        createdAt: performance.now()
      });
    }

    _ensureGroundCache(mapDef) {
      if (this.groundCache && this.groundCacheMapId === mapDef.id) {
        return this.groundCache;
      }

      const off = document.createElement('canvas');
      off.width = GAME_CONFIG.ARENA_WIDTH;
      off.height = GAME_CONFIG.ARENA_HEIGHT;
      const gctx = off.getContext('2d');
      const { skyTop, skyBottom, groundA, groundB, groundPattern, wallColor, accent, finishColor } =
        mapDef.palette;

      // Horizon sky backdrop above finish line
      const skyGrad = gctx.createLinearGradient(0, 0, 0, 175);
      skyGrad.addColorStop(0, skyTop);
      skyGrad.addColorStop(1, skyBottom);
      gctx.fillStyle = skyGrad;
      gctx.fillRect(0, 0, GAME_CONFIG.ARENA_WIDTH, 180);

      // Arena base ground
      gctx.fillStyle = groundA;
      gctx.fillRect(0, 170, GAME_CONFIG.ARENA_WIDTH, GAME_CONFIG.ARENA_HEIGHT - 170);

      // Patterned ground stripes / tiles (rendered once into cache!)
      if (groundPattern === 'pitch') {
        gctx.fillStyle = groundB;
        for (let y = 190; y < GAME_CONFIG.ARENA_HEIGHT; y += 110) {
          gctx.fillRect(0, y, GAME_CONFIG.ARENA_WIDTH, 55);
        }
        gctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        gctx.lineWidth = 3;
        gctx.strokeRect(24, 190, GAME_CONFIG.ARENA_WIDTH - 48, GAME_CONFIG.ARENA_HEIGHT - 220);
        gctx.beginPath();
        gctx.arc(GAME_CONFIG.ARENA_WIDTH / 2, 780, 95, 0, Math.PI * 2);
        gctx.stroke();
        gctx.beginPath();
        gctx.moveTo(24, 780);
        gctx.lineTo(GAME_CONFIG.ARENA_WIDTH - 24, 780);
        gctx.stroke();
      } else if (groundPattern === 'cyber_grid' || groundPattern === 'studio_grid') {
        gctx.strokeStyle =
          groundPattern === 'cyber_grid' ? 'rgba(6, 182, 212, 0.2)' : 'rgba(168, 85, 247, 0.22)';
        gctx.lineWidth = 1.5;
        for (let x = 0; x <= GAME_CONFIG.ARENA_WIDTH; x += 64) {
          gctx.beginPath();
          gctx.moveTo(x, 170);
          gctx.lineTo(x, GAME_CONFIG.ARENA_HEIGHT);
          gctx.stroke();
        }
        for (let y = 170; y <= GAME_CONFIG.ARENA_HEIGHT; y += 64) {
          gctx.beginPath();
          gctx.moveTo(0, y);
          gctx.lineTo(GAME_CONFIG.ARENA_WIDTH, y);
          gctx.stroke();
        }
      } else if (groundPattern === 'cobble' || groundPattern === 'stone_tiles') {
        gctx.fillStyle = groundB;
        for (let y = 190; y < GAME_CONFIG.ARENA_HEIGHT; y += 60) {
          for (let x = y % 120 === 0 ? 0 : 40; x < GAME_CONFIG.ARENA_WIDTH; x += 80) {
            gctx.fillRect(x + 2, y + 2, 74, 54);
          }
        }
      } else if (groundPattern === 'snow') {
        gctx.fillStyle = groundB;
        for (let y = 210; y < GAME_CONFIG.ARENA_HEIGHT; y += 140) {
          gctx.beginPath();
          gctx.ellipse(220, y, 160, 26, 0, 0, Math.PI * 2);
          gctx.ellipse(720, y + 50, 180, 30, 0, 0, Math.PI * 2);
          gctx.fill();
        }
      } else if (groundPattern === 'upside_down') {
        gctx.strokeStyle = 'rgba(225, 29, 72, 0.28)';
        gctx.lineWidth = 2;
        for (let y = 240; y < GAME_CONFIG.ARENA_HEIGHT; y += 180) {
          gctx.beginPath();
          gctx.moveTo(60, y);
          gctx.lineTo(280, y + 40);
          gctx.lineTo(440, y - 15);
          gctx.lineTo(860, y + 55);
          gctx.stroke();
        }
      } else {
        gctx.fillStyle = groundB;
        for (let y = 220; y < GAME_CONFIG.ARENA_HEIGHT; y += 130) {
          gctx.fillRect(28, y, GAME_CONFIG.ARENA_WIDTH - 56, 36);
        }
      }

      // Subtle map accent wash
      gctx.fillStyle = accent;
      gctx.globalAlpha = 0.04;
      gctx.fillRect(0, 170, GAME_CONFIG.ARENA_WIDTH, GAME_CONFIG.ARENA_HEIGHT - 170);
      gctx.globalAlpha = 1;

      // Safe start zone (below START_LINE_Y: guardian cannot catch players here)
      const sy = GAME_CONFIG.START_LINE_Y;
      gctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
      gctx.fillRect(16, sy, GAME_CONFIG.ARENA_WIDTH - 32, GAME_CONFIG.ARENA_HEIGHT - sy);

      // Start line
      gctx.fillStyle = '#ffffff';
      gctx.fillRect(16, sy - 4, GAME_CONFIG.ARENA_WIDTH - 32, 8);
      gctx.fillStyle = 'rgba(6, 78, 59, 0.9)';
      roundRectPath(gctx, GAME_CONFIG.ARENA_WIDTH / 2 - 145, sy + 10, 290, 22, 7);
      gctx.fill();
      gctx.fillStyle = '#a7f3d0';
      gctx.font = 'bold 11px system-ui, sans-serif';
      gctx.textAlign = 'center';
      gctx.textBaseline = 'middle';
      gctx.fillText('🛡️ ZONA SEGURA · LÍNIA DE SORTIDA', GAME_CONFIG.ARENA_WIDTH / 2, sy + 21);

      // Finish line checkered band
      const fy = GAME_CONFIG.FINISH_LINE_Y;
      const square = 24;
      for (let x = 16; x < GAME_CONFIG.ARENA_WIDTH - 16; x += square) {
        const idx = Math.floor(x / square);
        gctx.fillStyle = idx % 2 === 0 ? '#ffffff' : finishColor;
        gctx.fillRect(x, fy - 12, Math.min(square, GAME_CONFIG.ARENA_WIDTH - 16 - x), 12);
        gctx.fillStyle = idx % 2 === 1 ? '#ffffff' : finishColor;
        gctx.fillRect(x, fy, Math.min(square, GAME_CONFIG.ARENA_WIDTH - 16 - x), 12);
      }

      gctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      roundRectPath(gctx, GAME_CONFIG.ARENA_WIDTH / 2 - 72, fy - 34, 144, 22, 6);
      gctx.fill();
      gctx.fillStyle = '#fde047';
      gctx.font = 'bold 12px system-ui, sans-serif';
      gctx.fillText('🏁 LÍNIA DE META', GAME_CONFIG.ARENA_WIDTH / 2, fy - 23);

      // Side containment walls
      gctx.fillStyle = wallColor;
      gctx.fillRect(0, 165, 16, GAME_CONFIG.ARENA_HEIGHT - 165);
      gctx.fillRect(GAME_CONFIG.ARENA_WIDTH - 16, 165, 16, GAME_CONFIG.ARENA_HEIGHT - 165);

      this.groundCache = off;
      this.groundCacheMapId = mapDef.id;
      return off;
    }

    _drawSidelineExtensions(ctx, mapDef, viewWidthWorld, viewHeightWorld, offsetX) {
      if (offsetX <= 1) return;
      const { skyBottom, wallColor, groundB, accent } = mapDef.palette;
      const horizonScreenY = 175 - this.camY;

      // Left & right full-bleed thematic sidelines outside [0..960]
      const drawWing = (wingX, wingW) => {
        ctx.fillStyle = wallColor;
        ctx.fillRect(wingX, 0, wingW + 1, viewHeightWorld);

        if (horizonScreenY > 0) {
          ctx.fillStyle = skyBottom;
          ctx.fillRect(wingX, 0, wingW + 1, horizonScreenY);
        }

        // Subtle stepped stadium/perimeter bands aligned with world scroll
        ctx.fillStyle = groundB;
        ctx.globalAlpha = 0.28;
        const step = 120;
        const firstY = Math.floor(this.camY / step) * step;
        for (let wy = firstY; wy < this.camY + viewHeightWorld + step; wy += step) {
          if (wy < 175) continue;
          ctx.fillRect(wingX, wy - this.camY, wingW + 1, 52);
        }
        ctx.globalAlpha = 1;

        // Crisp accent edge rail separating sideline from playable lane
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.35;
        const railX = wingX === 0 ? offsetX - 4 : offsetX + GAME_CONFIG.ARENA_WIDTH;
        ctx.fillRect(railX, Math.max(0, horizonScreenY), 4, viewHeightWorld);
        ctx.globalAlpha = 1;
      };

      drawWing(0, offsetX);
      drawWing(offsetX + GAME_CONFIG.ARENA_WIDTH, viewWidthWorld - (offsetX + GAME_CONFIG.ARENA_WIDTH));
    }

    render(state, layout, myPlayerId, now, followPlayerId = null) {
      if (!state || !layout) return;

      this._syncCanvasSize();
      const ctx = this.ctx;
      const targetW = this.canvas.width;
      const targetH = this.canvas.height;
      if (!targetW || !targetH) return;

      // Uniform 1:1 scaling that fills width & guarantees comfortable vertical sightlines
      const minVisibleWorldH = 650;
      const scale = Math.min(
        targetW / GAME_CONFIG.ARENA_WIDTH,
        Math.max(targetW / 1280, targetH / minVisibleWorldH)
      );
      const viewWidthWorld = targetW / scale;
      const viewHeightWorld = targetH / scale;
      const offsetX = Math.max(0, (viewWidthWorld - GAME_CONFIG.ARENA_WIDTH) / 2);

      const mapDef = getMapById(layout.mapId || state.mapId);
      const groundCanvas = this._ensureGroundCache(mapDef);

      // Update guardian turn ratio smoothly (twitch slightly during pre-turn warning!)
      const isWarning = state.light === 'GREEN' && Boolean(state.warningRed);
      const targetTurn =
        state.light === 'RED' ? 1 : isWarning ? 0.22 + Math.sin(now * 0.03) * 0.07 : 0;
      this.turnRatio += (targetTurn - this.turnRatio) * 0.24;

      // Follow local player (or spectated target) smoothly, clamped so start & finish zones are never cut off
      const targetId = followPlayerId || myPlayerId;
      const focusPlayer =
        state.players.find((p) => p.id === targetId) ||
        state.players.find((p) => p.id === myPlayerId) ||
        state.players[0];
      if (focusPlayer) {
        const maxCamY = Math.max(0, GAME_CONFIG.ARENA_HEIGHT - viewHeightWorld);
        const desiredCamY = focusPlayer.y - viewHeightWorld * 0.62;
        const clampedCamY = Math.max(0, Math.min(maxCamY, desiredCamY));
        this.camY += (clampedCamY - this.camY) * 0.18;
      }

      ctx.save();
      ctx.scale(scale, scale);

      // Fill full-bleed sidelines if viewport is wider than 960 world units
      this._drawSidelineExtensions(ctx, mapDef, viewWidthWorld, viewHeightWorld, offsetX);

      // Draw visible slice of cached static arena centered at offsetX
      const srcY = Math.max(0, Math.floor(this.camY));
      const srcH = Math.min(GAME_CONFIG.ARENA_HEIGHT - srcY, Math.ceil(viewHeightWorld) + 2);
      ctx.drawImage(
        groundCanvas,
        0,
        srcY,
        GAME_CONFIG.ARENA_WIDTH,
        srcH,
        offsetX,
        srcY - this.camY,
        GAME_CONFIG.ARENA_WIDTH,
        srcH
      );

      // World transform for dynamic entities
      ctx.save();
      ctx.translate(offsetX, -this.camY);

      // Subtle red overlay only during RED light across entire visible stage
      if (state.light === 'RED') {
        const pulse = 0.09 + 0.04 * Math.sin(now * 0.012);
        ctx.fillStyle = `rgba(220, 38, 38, ${pulse})`;
        ctx.fillRect(-offsetX, this.camY, viewWidthWorld, viewHeightWorld);
      }

      // Draw Guardian if visible in current viewport
      if (this.camY < 260) {
        drawGuardian(
          ctx,
          layout.guardian.x,
          layout.guardian.y,
          layout.guardian.id,
          this.turnRatio,
          1.25,
          now
        );

        ctx.fillStyle =
          state.light === 'RED'
            ? 'rgba(153, 27, 27, 0.92)'
            : isWarning
              ? 'rgba(180, 83, 9, 0.95)'
              : 'rgba(15, 23, 42, 0.85)';
        roundRectPath(ctx, layout.guardian.x - 95, layout.guardian.y + 40, 190, 22, 8);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          isWarning ? '⚠️ ES GIRA!' : layout.guardian.nom,
          layout.guardian.x,
          layout.guardian.y + 51
        );
      }

      // Depth-sorted visible obstacles + players (viewport culled for 60fps!)
      const viewTop = this.camY - 90;
      const viewBot = this.camY + viewHeightWorld + 90;
      this._drawTerrainZones(ctx, layout, viewTop, viewBot, now);
      const drawables = [];

      for (const obs of layout.obstacles) {
        if (obs.y + obs.h < viewTop || obs.y > viewBot) continue;
        drawables.push({
          sortY: obs.y + obs.h,
          draw: () => drawObstacle(ctx, obs, mapDef.id, now)
        });
      }

      for (const p of state.players) {
        const isCaught = p.lastCaughtAt && Date.now() - p.lastCaughtAt < 900;
        const isStunned = Number(p.stunnedRemainingMs) > 0;
        const isFinished = p.finishedAt !== null && p.finishedAt !== undefined;
        drawables.push({
          sortY: p.y + 14,
          draw: () =>
            drawCharacter(ctx, p.x, p.y, p, {
              isMe: p.id === myPlayerId,
              time: now,
              isCaught,
              isStunned,
              isFinished,
              terrainEffect: p.terrainEffect || null
            })
        });
      }

      drawables.sort((a, b) => a.sortY - b.sortY);
      for (const item of drawables) {
        item.draw();
      }

      this._drawScanningAndLasers(ctx, layout, state.light, now);
      this._drawParticles(ctx, mapDef, viewTop, viewBot, now);

      ctx.restore(); // End world transform

      // Show in-canvas Guardian PiP only on narrow screens without the PC Side Dock
      const hasSideDock = window.innerWidth >= 960;
      if (!hasSideDock && this.camY > 110) {
        this._drawGuardianInset(ctx, layout, state.light, isWarning, now);
      }

      this._drawMinimap(
        ctx,
        state.players,
        myPlayerId,
        followPlayerId,
        viewWidthWorld,
        viewHeightWorld,
        mapDef
      );

      // Subtle screen border pulse according to light / warning
      ctx.strokeStyle =
        state.light === 'RED'
          ? 'rgba(239, 68, 68, 0.78)'
          : isWarning
            ? 'rgba(250, 204, 21, 0.8)'
            : 'rgba(16, 185, 129, 0.52)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, viewWidthWorld - 6, viewHeightWorld - 6);

      ctx.restore();
    }

    renderGuardianCam(guardianCanvas, state, layout, now) {
      if (!guardianCanvas || !state || !layout) return;
      const ctx = guardianCanvas.getContext('2d');
      const w = guardianCanvas.width;
      const h = guardianCanvas.height;
      const mapDef = getMapById(layout.mapId || state.mapId);
      const isRed = state.light === 'RED';
      const isWarning = !isRed && Boolean(state.warningRed);

      ctx.clearRect(0, 0, w, h);

      // Thematic sky + ground backdrop inside the Guardian Cam
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, mapDef.palette.skyTop);
      grad.addColorStop(0.72, mapDef.palette.skyBottom);
      grad.addColorStop(1, mapDef.palette.groundA);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      if (isRed) {
        ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
        ctx.fillRect(0, 0, w, h);
      } else if (isWarning) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
        ctx.fillRect(0, 0, w, h);
      }

      drawGuardian(ctx, w / 2, h * 0.72, layout.guardian.id, this.turnRatio, 1.15, now);

      if (isWarning) {
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚠️ ES GIRA!', w / 2, 18);
      }
    }

    _drawTerrainZones(ctx, layout, viewTop, viewBot, now) {
      if (!layout || !Array.isArray(layout.zones)) return;
      for (const z of layout.zones) {
        if (z.y + z.h < viewTop || z.y > viewBot) continue;
        ctx.save();
        if (z.type === 'slippery') {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
          roundRectPath(ctx, z.x, z.y, z.w, z.h, 18);
          ctx.fill();

          ctx.strokeStyle = 'rgba(186, 230, 253, 0.8)';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Glossy ice sheen streaks
          ctx.save();
          ctx.clip();
          const sweep = ((now * 0.045) % (z.w + 80)) - 40;
          ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
          ctx.beginPath();
          ctx.moveTo(z.x + sweep, z.y);
          ctx.lineTo(z.x + sweep + 26, z.y);
          ctx.lineTo(z.x + sweep - 10, z.y + z.h);
          ctx.lineTo(z.x + sweep - 36, z.y + z.h);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('❄️ LLISCA', z.x + z.w / 2, z.y + z.h / 2);
        } else {
          // Sticky tar / resin goo puddle
          ctx.fillStyle = 'rgba(120, 53, 15, 0.62)';
          roundRectPath(ctx, z.x, z.y, z.w, z.h, 22);
          ctx.fill();

          ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
          ctx.lineWidth = 2.2;
          ctx.stroke();

          // Subtle animated viscous bubbles
          ctx.fillStyle = 'rgba(251, 191, 36, 0.36)';
          for (let i = 0; i < 4; i++) {
            const bx = z.x + 22 + ((i * 29) % Math.max(24, z.w - 44));
            const by = z.y + 18 + ((i * 19) % Math.max(20, z.h - 36));
            const br = 4 + Math.sin(now * 0.004 + i * 1.7) * 1.8;
            ctx.beginPath();
            ctx.arc(bx, by, Math.max(2, br), 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = 'rgba(254, 243, 199, 0.92)';
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🍯 ENGANXÓS', z.x + z.w / 2, z.y + z.h / 2);
        }
        ctx.restore();
      }
    }

    _drawScanningAndLasers(ctx, layout, light, now) {
      if (light === 'RED') {
        const sweep = Math.sin(now * 0.004) * 180;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
        ctx.beginPath();
        ctx.moveTo(layout.guardian.x, layout.guardian.y - 25);
        ctx.lineTo(layout.guardian.x - 250 + sweep, GAME_CONFIG.START_LINE_Y);
        ctx.lineTo(layout.guardian.x + 250 + sweep, GAME_CONFIG.START_LINE_Y);
        ctx.closePath();
        ctx.fill();
      }

      const perfNow = performance.now();
      this.laserFlashes = this.laserFlashes.filter((f) => perfNow - f.createdAt < 750);
      for (const flash of this.laserFlashes) {
        const alpha = 1 - (perfNow - flash.createdAt) / 750;
        ctx.save();
        ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(layout.guardian.x, layout.guardian.y - 30);
        ctx.lineTo(flash.x, flash.y - 18);
        ctx.stroke();

        ctx.fillStyle = `rgba(239, 68, 68, ${alpha * 0.6})`;
        ctx.beginPath();
        ctx.arc(flash.x, flash.y - 14, 28 * (1.2 - alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      this.slapBursts = this.slapBursts.filter((b) => perfNow - b.createdAt < 450);
      for (const burst of this.slapBursts) {
        const t = (perfNow - burst.createdAt) / 450;
        const alpha = 1 - t;
        ctx.save();
        ctx.strokeStyle = burst.hit
          ? `rgba(250, 204, 21, ${alpha})`
          : `rgba(148, 163, 184, ${alpha * 0.6})`;
        ctx.lineWidth = burst.hit ? 4 : 2.5;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y - 10, 18 + t * 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawParticles(ctx, mapDef, viewTop, viewBot, now) {
      const style = mapDef.palette.particle;
      if (style === 'snow') ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      else if (style === 'spores') ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
      else if (style === 'neon') ctx.fillStyle = 'rgba(34, 211, 238, 0.6)';
      else if (style === 'embers') ctx.fillStyle = 'rgba(251, 146, 60, 0.6)';
      else if (style === 'confetti') ctx.fillStyle = 'rgba(250, 204, 21, 0.5)';
      else ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';

      for (const pt of this.particles) {
        pt.y += pt.speed;
        pt.x += pt.drift + Math.sin(now * 0.002 + pt.y * 0.02) * 0.25;
        if (pt.y > GAME_CONFIG.ARENA_HEIGHT) pt.y = 0;
        if (pt.x < 0) pt.x = GAME_CONFIG.ARENA_WIDTH;
        if (pt.x > GAME_CONFIG.ARENA_WIDTH) pt.x = 0;
        if (pt.y < viewTop || pt.y > viewBot) continue;

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawGuardianInset(ctx, layout, light, isWarning, now) {
      ctx.save();
      const boxX = 18;
      const boxY = 18;
      const boxW = 148;
      const boxH = 126;

      ctx.fillStyle =
        light === 'RED'
          ? 'rgba(69, 10, 10, 0.92)'
          : isWarning
            ? 'rgba(120, 53, 15, 0.94)'
            : 'rgba(15, 23, 42, 0.88)';
      roundRectPath(ctx, boxX, boxY, boxW, boxH, 12);
      ctx.fill();

      ctx.strokeStyle = light === 'RED' ? '#ef4444' : isWarning ? '#facc15' : '#10b981';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      roundRectPath(ctx, boxX + 2, boxY + 2, boxW - 4, boxH - 28, 10);
      ctx.clip();
      drawGuardian(ctx, boxX + boxW / 2, boxY + 70, layout.guardian.id, this.turnRatio, 0.85, now);
      ctx.restore();

      ctx.fillStyle = isWarning ? '#fef08a' : '#f8fafc';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isWarning ? '⚠️ ES GIRA!' : layout.guardian.nom,
        boxX + boxW / 2,
        boxY + boxH - 13
      );
      ctx.restore();
    }

    _drawMinimap(ctx, players, myPlayerId, followPlayerId, viewWidthWorld, viewHeightWorld, mapDef) {
      const x = viewWidthWorld - 38;
      const top = 22;
      const trackH = Math.min(220, viewHeightWorld - 48);

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      roundRectPath(ctx, x - 12, top - 10, 34, trackH + 20, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.strokeStyle = mapDef.palette.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 5, top + 6);
      ctx.lineTo(x + 5, top + trackH - 6);
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.fillRect(x - 3, top + 4, 16, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x - 3, top + trackH - 7, 16, 3);

      for (const p of players) {
        const ratio = Math.max(0, Math.min(1, p.progres / 100));
        const py = top + trackH - 8 - ratio * (trackH - 16);
        const isMe = p.id === myPlayerId;
        const isSpec = Boolean(followPlayerId && p.id === followPlayerId && !isMe);
        ctx.fillStyle = isMe ? '#34d399' : isSpec ? '#facc15' : '#f8fafc';
        ctx.beginPath();
        ctx.arc(x + 5, py, isMe || isSpec ? 5.5 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        if (isMe || isSpec) {
          ctx.strokeStyle = isMe ? '#022c22' : '#422006';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  root.ArenaRenderer = ArenaRenderer;
})(window);

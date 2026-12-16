(function (root) {
  const { CHARACTER_OPTIONS } = root.CaminaMaps;

  function findOption(list, id, fallbackIndex = 0) {
    return list.find((item) => item.id === id) || list[fallbackIndex];
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawCharacter(ctx, x, y, player, opts = {}) {
    const scale = opts.scale || 1;
    const time = opts.time || 0;
    const showLabel = opts.showLabel !== false;
    const isMe = Boolean(opts.isMe);
    const char = player.personatge || {};

    const suit = findOption(CHARACTER_OPTIONS.suitColors, char.suitColor);
    const hairColor = findOption(CHARACTER_OPTIONS.hairColors, char.hairColor);
    const skin = findOption(CHARACTER_OPTIONS.skinTones, char.skinTone);
    const dorsal = String(char.dorsal || '001').padStart(3, '0');
    const walking = Boolean(player.walking);
    // Suavitza l'animació en parar: l'amplitud baixa a poc a poc en lloc de saltar a zero.
    const walkAmp = opts.walkAmp !== undefined ? opts.walkAmp : walking ? 1 : 0;
    const isCaught = opts.isCaught || false;
    const isStunned = opts.isStunned || false;
    const isFinished = opts.isFinished || false;
    const terrainEffect = opts.terrainEffect || null;
    const hasShield = Boolean(opts.hasShield);
    const hasBoost = Boolean(opts.hasBoost);
    const inCover = Boolean(opts.inCover);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Shadow
    ctx.fillStyle = isMe ? 'rgba(16, 185, 129, 0.35)' : 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 17, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isMe) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 14, 21, 9.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (terrainEffect === 'slippery') {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-8, 16, 7, 0.2, Math.PI * 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, 16, 7, 0.2, Math.PI * 0.9);
      ctx.stroke();
    } else if (terrainEffect === 'sticky') {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, 15, 19, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const walkPhase = time * 0.015;
    const walkSwing = Math.sin(walkPhase) * 4.5 * walkAmp;
    const bob = Math.abs(Math.cos(walkPhase)) * 2.2 * walkAmp;

    // Legs
    ctx.fillStyle = '#0f172a';
    roundRectPath(ctx, -9, 2 + walkSwing * 0.5, 7, 13, 3);
    ctx.fill();
    roundRectPath(ctx, 2, 2 - walkSwing * 0.5, 7, 13, 3);
    ctx.fill();

    // Shoes
    ctx.fillStyle = '#f8fafc';
    roundRectPath(ctx, -10, 12 + walkSwing * 0.5, 8, 4, 2);
    ctx.fill();
    roundRectPath(ctx, 2, 12 - walkSwing * 0.5, 8, 4, 2);
    ctx.fill();

    ctx.translate(0, -bob);

    // Arms
    ctx.fillStyle = suit.primary;
    roundRectPath(ctx, -16, -15 - walkSwing * 0.4, 6, 16, 3);
    ctx.fill();
    roundRectPath(ctx, 10, -15 + walkSwing * 0.4, 6, 16, 3);
    ctx.fill();

    // Torso (Tracksuit two-tone shading without per-frame gradient allocation)
    ctx.fillStyle = suit.primary;
    roundRectPath(ctx, -12, -18, 24, 24, 6);
    ctx.fill();
    ctx.fillStyle = suit.secondary;
    roundRectPath(ctx, -12, -18, 24, 11, 5);
    ctx.fill();

    // Tracksuit white stripes on sleeves/zipper
    ctx.fillStyle = suit.trim;
    ctx.fillRect(-1.5, -17, 3, 21);
    ctx.fillRect(-15, -13 - walkSwing * 0.4, 2, 12);
    ctx.fillRect(13, -13 + walkSwing * 0.4, 2, 12);

    // Dorsal patch
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, -9, -11, 18, 11, 2.5);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 8.5px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dorsal, 0, -5.2);

    // Scarf accessory (around neck)
    if (char.accessory === 'bufanda') {
      ctx.fillStyle = '#e11d48';
      roundRectPath(ctx, -11, -20, 22, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#be123c';
      roundRectPath(ctx, 3, -17, 6, 13, 2);
      ctx.fill();
    }

    // Head
    ctx.fillStyle = skin.hex;
    ctx.beginPath();
    ctx.arc(0, -28, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Eyes (subtle front view / preview)
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-4, -27.5, 1.5, 0, Math.PI * 2);
    ctx.arc(4, -27.5, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Hair styles
    drawHair(ctx, char.hairStyle, hairColor.hex);

    // Head accessories
    drawAccessory(ctx, char.accessory);

    if (isCaught) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -14, 24, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isStunned) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -14, 24, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const ang = time * 0.009 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(ang) * 14;
        const sy = -43 + Math.sin(ang) * 4;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (isFinished) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -14, 23, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (hasShield) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -14, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (hasBoost) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-14, 6);
      ctx.lineTo(-18, 17);
      ctx.moveTo(14, 6);
      ctx.lineTo(18, 17);
      ctx.stroke();
    }

    if (inCover) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.8)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, -14, 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();

    // Floating nickname tag
    if (showLabel && player.nom) {
      ctx.save();
      ctx.translate(x, y - 47 * scale);
      ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
      const label = player.isMaster ? `👑 ${player.nom}` : player.nom;
      const metrics = ctx.measureText(label);
      const padX = 7;
      const boxW = metrics.width + padX * 2;
      ctx.fillStyle = isMe ? 'rgba(6, 78, 59, 0.92)' : 'rgba(15, 23, 42, 0.82)';
      roundRectPath(ctx, -boxW / 2, -10, boxW, 18, 6);
      ctx.fill();
      if (isMe) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -1);
      ctx.restore();
    }
  }

  function drawHair(ctx, style, color) {
    ctx.fillStyle = color;
    switch (style) {
      case 'rapat':
        ctx.beginPath();
        ctx.arc(0, -29.5, 11.4, Math.PI, Math.PI * 2);
        ctx.fill();
        break;
      case 'punxes':
        ctx.beginPath();
        ctx.moveTo(-11, -30);
        ctx.lineTo(-9, -43);
        ctx.lineTo(-3, -38);
        ctx.lineTo(0, -46);
        ctx.lineTo(4, -38);
        ctx.lineTo(9, -43);
        ctx.lineTo(11, -30);
        ctx.arc(0, -29, 11, 0, Math.PI, true);
        ctx.fill();
        break;
      case 'llarg':
        roundRectPath(ctx, -13, -39, 26, 20, 9);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -31, 12, Math.PI, 0);
        ctx.fill();
        break;
      case 'arrissat':
        for (const [cx, cy, r] of [
          [-9, -35, 5.5],
          [-3, -39, 6],
          [4, -39, 6],
          [9, -35, 5.5],
          [0, -37, 5.5]
        ]) {
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'cua':
        ctx.beginPath();
        ctx.arc(0, -30, 11.6, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, -42, 4.5, 6.5, 0.25, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'curt':
      default:
        ctx.beginPath();
        ctx.arc(0, -30, 11.8, Math.PI * 0.92, Math.PI * 2.08);
        ctx.fill();
        break;
    }
  }

  function drawAccessory(ctx, accessory) {
    if (accessory === 'gorra') {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, -33, 12, Math.PI, 0);
      ctx.fill();
      roundRectPath(ctx, -10, -35, 22, 4, 2);
      ctx.fill();
    } else if (accessory === 'ulleres') {
      ctx.fillStyle = '#09090b';
      roundRectPath(ctx, -9, -30.5, 7.5, 5, 1.5);
      ctx.fill();
      roundRectPath(ctx, 1.5, -30.5, 7.5, 5, 1.5);
      ctx.fill();
      ctx.fillRect(-1.5, -29, 3, 1.6);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(-7.5, -29.5, 3, 1.2);
      ctx.fillRect(3, -29.5, 3, 1.2);
    } else if (accessory === 'cinta') {
      ctx.fillStyle = '#facc15';
      roundRectPath(ctx, -11.5, -35, 23, 4.2, 2);
      ctx.fill();
    } else if (accessory === 'auriculars') {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -29, 13.5, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      roundRectPath(ctx, -15.5, -32, 4.5, 9, 2);
      ctx.fill();
      roundRectPath(ctx, 11, -32, 4.5, 9, 2);
      ctx.fill();
    }
  }

  /**
   * Draws the thematic Guardian figure at (x, y).
   * turnRatio: 0 = facing away (GREEN light), 1 = facing players (RED light)
   */
  function drawGuardian(ctx, x, y, vigilantId, turnRatio, scale = 1, time = 0) {
    const facingFront = turnRatio >= 0.5;
    const squeezeX = Math.max(0.25, Math.abs(Math.cos(turnRatio * Math.PI)));

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Pedestal shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 32, 34, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Red scanning aura when facing front
    if (facingFront) {
      const pulse = 0.7 + 0.3 * Math.sin(time * 0.01);
      ctx.fillStyle = `rgba(239, 68, 68, ${0.22 * pulse})`;
      ctx.beginPath();
      ctx.arc(0, -16, 48, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.scale(squeezeX, 1);

    switch (vigilantId) {
      case 'mbappe':
        drawGuardianHuman(ctx, {
          suitTop: '#f8fafc',
          suitBottom: '#1e3a8a',
          accent: '#3b82f6',
          skin: '#9a5b32',
          hair: '#18181b',
          hairType: 'fade',
          badge: '9',
          facingFront
        });
        break;
      case 'sanchez':
        drawGuardianHuman(ctx, {
          suitTop: '#1e293b',
          suitBottom: '#0f172a',
          accent: '#dc2626',
          skin: '#f2c19d',
          hair: '#3f3f46',
          hairType: 'suave',
          tie: '#dc2626',
          facingFront
        });
        break;
      case 'eren':
        drawGuardianHuman(ctx, {
          suitTop: '#166534',
          suitBottom: '#3f2e21',
          accent: '#e2e8f0',
          skin: '#f4c7a5',
          hair: '#3b2416',
          hairType: 'eren',
          cloak: true,
          facingFront
        });
        break;
      case 'thegrefg':
        drawGuardianHuman(ctx, {
          suitTop: '#dc2626',
          suitBottom: '#18181b',
          accent: '#f8fafc',
          skin: '#f1c19d',
          hair: '#1c1917',
          hairType: 'creador',
          ringLight: true,
          facingFront
        });
        break;
      case 'pare_noel':
        drawGuardianSanta(ctx, facingFront);
        break;
      case 'demogorgon':
        drawGuardianDemogorgon(ctx, facingFront, time);
        break;
      case 'aria_ia':
        drawGuardianAria(ctx, facingFront, time);
        break;
      case 'younghee':
      default:
        drawGuardianYoungHee(ctx, facingFront);
        break;
    }

    ctx.restore();
  }

  function drawGuardianHuman(ctx, cfg) {
    // Legs
    ctx.fillStyle = cfg.suitBottom;
    roundRectPath(ctx, -14, 6, 11, 24, 4);
    ctx.fill();
    roundRectPath(ctx, 3, 6, 11, 24, 4);
    ctx.fill();

    // Ring light behind TheGrefg
    if (cfg.ringLight) {
      ctx.strokeStyle = cfg.facingFront ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -28, 30, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Torso / Cloak
    ctx.fillStyle = cfg.suitTop;
    roundRectPath(ctx, -20, -26, 40, 35, 8);
    ctx.fill();

    if (cfg.cloak && !cfg.facingFront) {
      // Wings of freedom emblem on Eren's back
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(-7, -14);
      ctx.lineTo(0, -2);
      ctx.lineTo(7, -14);
      ctx.closePath();
      ctx.fill();
    }

    if (cfg.facingFront && cfg.tie) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-7, -26);
      ctx.lineTo(7, -26);
      ctx.lineTo(0, -8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = cfg.tie;
      ctx.fillRect(-2.5, -24, 5, 19);
    }

    if (!cfg.facingFront && cfg.badge) {
      ctx.fillStyle = cfg.accent;
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(cfg.badge, 0, -5);
    }

    // Head
    ctx.fillStyle = cfg.skin;
    ctx.beginPath();
    ctx.arc(0, -40, 16, 0, Math.PI * 2);
    ctx.fill();

    // Hair
    ctx.fillStyle = cfg.hair;
    if (!cfg.facingFront) {
      ctx.beginPath();
      ctx.arc(0, -40, 16.5, 0, Math.PI * 2);
      ctx.fill();
      if (cfg.hairType === 'eren') {
        roundRectPath(ctx, -16, -42, 32, 22, 8);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(0, -43, 16.2, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();
      if (cfg.hairType === 'eren') {
        roundRectPath(ctx, -17, -45, 7, 22, 3);
        ctx.fill();
        roundRectPath(ctx, 10, -45, 7, 22, 3);
        ctx.fill();
      }
      // Piercing red-lit eyes when watching
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-5.5, -39, 2.4, 0, Math.PI * 2);
      ctx.arc(5.5, -39, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-5.5, -39, 1.1, 0, Math.PI * 2);
      ctx.arc(5.5, -39, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGuardianYoungHee(ctx, facingFront) {
    // Legs + white socks
    ctx.fillStyle = '#f8fafc';
    roundRectPath(ctx, -12, 10, 9, 18, 3);
    ctx.fill();
    roundRectPath(ctx, 3, 10, 9, 18, 3);
    ctx.fill();

    // Yellow sleeves
    ctx.fillStyle = '#facc15';
    roundRectPath(ctx, -22, -23, 44, 15, 6);
    ctx.fill();

    // Iconic orange dress
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(-15, -20);
    ctx.lineTo(15, -20);
    ctx.lineTo(22, 12);
    ctx.lineTo(-22, 12);
    ctx.closePath();
    ctx.fill();

    // Pigtails
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(-19, -36, 5, 11, 0.2, 0, Math.PI * 2);
    ctx.ellipse(19, -36, 5, 11, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(-19, -42, 4, 3);
    ctx.fillRect(15, -42, 4, 3);

    // Head
    ctx.fillStyle = '#fde0c2';
    ctx.beginPath();
    ctx.arc(0, -40, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#18181b';
    if (!facingFront) {
      ctx.beginPath();
      ctx.arc(0, -40, 16.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, -43, 16.5, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-5.5, -38, 2.7, 0, Math.PI * 2);
      ctx.arc(5.5, -38, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-5.5, -38, 1.2, 0, Math.PI * 2);
      ctx.arc(5.5, -38, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGuardianSanta(ctx, facingFront) {
    // Boots
    ctx.fillStyle = '#18181b';
    roundRectPath(ctx, -14, 12, 11, 17, 4);
    ctx.fill();
    roundRectPath(ctx, 3, 12, 11, 17, 4);
    ctx.fill();

    // Red coat
    ctx.fillStyle = '#dc2626';
    roundRectPath(ctx, -22, -26, 44, 40, 10);
    ctx.fill();

    // White fur trim & belt
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-22, 8, 44, 6);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-22, -4, 44, 6);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-5, -5, 10, 8);

    // Head
    ctx.fillStyle = '#fbd3b8';
    ctx.beginPath();
    ctx.arc(0, -40, 15, 0, Math.PI * 2);
    ctx.fill();

    // Hat
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-16, -45);
    ctx.lineTo(2, -68);
    ctx.lineTo(18, -45);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    roundRectPath(ctx, -17, -48, 34, 7, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(3, -68, 5, 0, Math.PI * 2);
    ctx.fill();

    if (facingFront) {
      // Big fluffy beard
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -30, 15, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-5, -40, 2.2, 0, Math.PI * 2);
      ctx.arc(5, -40, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, -38, 15.5, 0, Math.PI);
      ctx.fill();
    }
  }

  function drawGuardianDemogorgon(ctx, facingFront, time) {
    // Tall dark organic limbs
    ctx.fillStyle = '#3f3f46';
    roundRectPath(ctx, -13, 4, 9, 27, 4);
    ctx.fill();
    roundRectPath(ctx, 4, 4, 9, 27, 4);
    ctx.fill();
    roundRectPath(ctx, -17, -28, 34, 35, 10);
    ctx.fill();

    // Ribbed torso marks
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, -18);
    ctx.lineTo(9, -18);
    ctx.moveTo(-7, -10);
    ctx.lineTo(7, -10);
    ctx.stroke();

    if (!facingFront) {
      ctx.fillStyle = '#52525b';
      ctx.beginPath();
      ctx.arc(0, -44, 15, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 5-petal open mouth!
      const open = 22 + Math.sin(time * 0.015) * 2.5;
      for (let i = 0; i < 5; i++) {
        const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.save();
        ctx.translate(0, -44);
        ctx.rotate(ang);
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-9, -open);
        ctx.lineTo(0, -open - 7);
        ctx.lineTo(9, -open);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fef2f2';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(0, -44, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGuardianAria(ctx, facingFront, time) {
    // Cybernetic chassis
    ctx.fillStyle = '#1e293b';
    roundRectPath(ctx, -14, 6, 10, 24, 4);
    ctx.fill();
    roundRectPath(ctx, 4, 6, 10, 24, 4);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    roundRectPath(ctx, -20, -27, 40, 36, 9);
    ctx.fill();
    ctx.strokeStyle = facingFront ? '#ef4444' : '#06b6d4';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Core energy ring
    ctx.fillStyle = facingFront ? '#ef4444' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(0, -10, 6 + Math.sin(time * 0.01) * 1.2, 0, Math.PI * 2);
    ctx.fill();

    // Android helmet
    ctx.fillStyle = '#cbd5e1';
    roundRectPath(ctx, -16, -56, 32, 28, 12);
    ctx.fill();

    if (facingFront) {
      ctx.fillStyle = '#020617';
      roundRectPath(ctx, -13, -47, 26, 10, 4);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-10, -43.5, 20, 3.5);
    } else {
      ctx.fillStyle = '#334155';
      roundRectPath(ctx, -10, -49, 20, 14, 4);
      ctx.fill();
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-6, -43, 12, 3);
    }
  }

  /**
   * Renders a detailed 2.5D realistic obstacle with depth extrusion and theme accents.
   */
  function drawBaseBox(ctx, x, topY, frontY, w, topH, depth, topColor, frontColor) {
    ctx.fillStyle = frontColor;
    roundRectPath(ctx, x, frontY - 2, w, depth + 2, 4);
    ctx.fill();

    ctx.fillStyle = topColor;
    roundRectPath(ctx, x, topY, w, topH, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  /**
   * Renders a distinct, recognizable 2.5D thematic obstacle for every map.
   */
  function drawObstacle(ctx, obs, mapId, time = 0) {
    const { x, y, w, h, style } = obs;
    const depth = Math.min(20, Math.max(12, Math.round(h * 0.36)));
    const topY = y - 6;
    const topH = Math.max(14, h - depth + 6);
    const frontY = y + h - depth;

    ctx.save();

    // Ground drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    roundRectPath(ctx, x + 4, y + 5, w, h, 5);
    ctx.fill();

    switch (style) {
      // --- 1. FUTBOL ---
      case 'goal': {
        // White goalpost frame + net mesh + football
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        roundRectPath(ctx, x + 4, topY, w - 8, h + 2, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1;
        for (let nx = x + 12; nx < x + w - 8; nx += 12) {
          ctx.beginPath();
          ctx.moveTo(nx, topY);
          ctx.lineTo(nx, y + h);
          ctx.stroke();
        }
        for (let ny = topY + 8; ny < y + h; ny += 10) {
          ctx.beginPath();
          ctx.moveTo(x + 4, ny);
          ctx.lineTo(x + w - 4, ny);
          ctx.stroke();
        }
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(x + 3, y + h);
        ctx.lineTo(x + 3, topY + 2);
        ctx.lineTo(x + w - 3, topY + 2);
        ctx.lineTo(x + w - 3, y + h);
        ctx.stroke();
        // Ball inside goal
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h * 0.55, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h * 0.55, 2.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'mannequins': {
        drawBaseBox(ctx, x + 4, frontY - 4, frontY, w - 8, 8, depth, '#334155', '#0f172a');
        for (let i = 0; i < 3; i++) {
          const mx = x + 18 + i * ((w - 36) / 2);
          ctx.fillStyle = '#ea580c';
          roundRectPath(ctx, mx - 9, topY + 4, 18, topH + 4, 5);
          ctx.fill();
          ctx.fillStyle = '#fdba74';
          ctx.beginPath();
          ctx.arc(mx, topY - 2, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'crates_ball': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#1e3a8a', '#172554');
        // Soccer balls + orange cones
        for (let i = 0; i < 2; i++) {
          const bx = x + 18 + i * 24;
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(bx, topY + topH * 0.52, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(bx, topY + topH * 0.52, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(x + w - 14, topY - 2);
        ctx.lineTo(x + w - 6, topY + topH - 2);
        ctx.lineTo(x + w - 22, topY + topH - 2);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'ledger': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#0f172a', '#020617');
        const pulse = 0.6 + 0.4 * Math.sin(time * 0.006 + x);
        ctx.fillStyle = '#22c55e';
        ctx.globalAlpha = pulse;
        ctx.fillRect(x + 8, frontY + 3, w - 16, 4);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + 12, topY + 5, w - 24, 3);
        ctx.globalAlpha = 1;
        break;
      }

      case 'bench': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#1e293b', '#0f172a');
        ctx.fillStyle = 'rgba(148, 163, 184, 0.32)';
        ctx.fillRect(x + 6, topY + 3, w - 12, 6);
        for (let sx = x + 12; sx < x + w - 16; sx += 24) {
          ctx.fillStyle = '#dc2626';
          roundRectPath(ctx, sx, topY + topH - 11, 16, 9, 2);
          ctx.fill();
        }
        break;
      }

      // --- 2. POLÍTICA ---
      case 'podium': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#78350f', '#451a03');
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(x + w / 2, frontY + depth * 0.45, 6, 0, Math.PI * 2);
        ctx.fill();
        // Twin microphones
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.35, topY + 6);
        ctx.lineTo(x + w * 0.42, topY - 4);
        ctx.moveTo(x + w * 0.65, topY + 6);
        ctx.lineTo(x + w * 0.58, topY - 4);
        ctx.stroke();
        break;
      }

      case 'marble_pillar': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#f1f5f9', '#cbd5e1');
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        for (let fx = x + 12; fx < x + w - 8; fx += 12) {
          ctx.beginPath();
          ctx.moveTo(fx, frontY);
          ctx.lineTo(fx, y + h - 2);
          ctx.stroke();
        }
        break;
      }

      case 'stone_block': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#cbd5e1', '#64748b');
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(x + 8, topY + topH * 0.38, w - 16, 6);
        break;
      }

      case 'planter': {
        drawBaseBox(ctx, x, topY + 6, frontY, w, topH - 4, depth, '#94a3b8', '#475569');
        for (let bx = x + 14; bx < x + w - 10; bx += 20) {
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.arc(bx, topY + 6, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.arc(bx - 3, topY + 4, 2.5, 0, Math.PI * 2);
          ctx.arc(bx + 4, topY + 6, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      // --- 3. ANIME ---
      case 'stone_wall': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#a8a29e', '#57534e');
        ctx.strokeStyle = 'rgba(28, 25, 23, 0.45)';
        ctx.lineWidth = 1.4;
        for (let bx = x + 22; bx < x + w - 8; bx += 24) {
          ctx.beginPath();
          ctx.moveTo(bx, topY);
          ctx.lineTo(bx, y + h);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(x, frontY + depth * 0.5);
        ctx.lineTo(x + w, frontY + depth * 0.5);
        ctx.stroke();
        break;
      }

      case 'wood_cart': {
        drawBaseBox(ctx, x + 6, topY, frontY, w - 12, topH, depth, '#d6b88c', '#78350f');
        // Wheels
        for (const wx of [x + 14, x + w - 14]) {
          ctx.fillStyle = '#451a03';
          ctx.beginPath();
          ctx.arc(wx, y + h - 2, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        break;
      }

      case 'spiked_barricade': {
        drawBaseBox(ctx, x, frontY - 4, frontY, w, 10, depth, '#78350f', '#451a03');
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 4;
        for (let sx = x + 14; sx < x + w - 10; sx += 24) {
          ctx.beginPath();
          ctx.moveTo(sx - 8, y + h - 2);
          ctx.lineTo(sx + 8, topY);
          ctx.moveTo(sx + 8, y + h - 2);
          ctx.lineTo(sx - 8, topY);
          ctx.stroke();
        }
        break;
      }

      case 'supply_crates': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#b45309', '#78350f');
        ctx.fillStyle = '#cbd5e1';
        roundRectPath(ctx, x + 10, topY + 4, 18, topH - 8, 4);
        ctx.fill();
        roundRectPath(ctx, x + w - 28, topY + 4, 18, topH - 8, 4);
        ctx.fill();
        break;
      }

      case 'lantern_pillar': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#78716c', '#44403c');
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(x + w / 2, topY + topH * 0.48, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(x + w / 2, topY + topH * 0.48, 4.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      // --- 4. YOUTUBE ---
      case 'stream_desk': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#1e1b4b', '#090d16');
        // Dual monitors + RGB underglow
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + 14, topY + 4, (w - 36) / 2, topH - 12);
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(x + 22 + (w - 36) / 2, topY + 4, (w - 36) / 2, topH - 12);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(x + 10, frontY + 4, w - 20, 3);
        break;
      }

      case 'acoustic_wall': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#312e81', '#1e1b4b');
        ctx.fillStyle = '#7c3aed';
        for (let wx = x + 8; wx < x + w - 12; wx += 18) {
          ctx.beginPath();
          ctx.moveTo(wx, topY + topH - 4);
          ctx.lineTo(wx + 7, topY + 4);
          ctx.lineTo(wx + 14, topY + topH - 4);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }

      case 'studio_light': {
        drawBaseBox(ctx, x, frontY - 4, frontY, w, 10, depth, '#334155', '#0f172a');
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(x + w / 2, topY + 12, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      }

      case 'cardboard_stack': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#d97706', '#92400e');
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(x + w / 2 - 4, topY, 8, topH);
        // YouTube Play badge
        ctx.fillStyle = '#ef4444';
        roundRectPath(ctx, x + 10, frontY + 2, 18, 12, 3);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(x + 17, frontY + 5);
        ctx.lineTo(x + 23, frontY + 8);
        ctx.lineTo(x + 17, frontY + 11);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'chroma_barrier': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#22c55e', '#15803d');
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 4, topY + 3, w - 8, topH - 6);
        break;
      }

      // --- 5. EL JOC DEL CALAMAR ---
      case 'concrete_wall': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#9ca3af', '#4b5563');
        ctx.strokeStyle = 'rgba(17, 24, 39, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.28, topY + 3);
        ctx.lineTo(x + w * 0.34, y + h - 4);
        ctx.moveTo(x + w * 0.7, topY + 5);
        ctx.lineTo(x + w * 0.65, y + h - 3);
        ctx.stroke();
        break;
      }

      case 'squid_monolith': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#18181b', '#09090b');
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(x + w * 0.26, topY + topH * 0.5, 6.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, topY + 6);
        ctx.lineTo(x + w * 0.59, topY + topH - 6);
        ctx.lineTo(x + w * 0.41, topY + topH - 6);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeRect(x + w * 0.68, topY + 7, 12, 12);
        break;
      }

      case 'squid_box': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#18181b', '#09090b');
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(x + w / 2 - 4, topY, 8, h + 6);
        ctx.fillRect(x, topY + topH * 0.42, w, 6);
        break;
      }

      case 'camera_pillar': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#78716c', '#3f3f46');
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(x + w / 2, topY + topH * 0.5, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ec4899';
        ctx.beginPath();
        ctx.arc(x + w / 2, topY + topH * 0.5, 4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      // --- 6. NADAL ---
      case 'xmas_tree': {
        // Trunk base + 3 layered snow-tipped pine tiers + ornaments + star
        ctx.fillStyle = '#78350f';
        roundRectPath(ctx, x + w / 2 - 7, frontY + 2, 14, depth, 3);
        ctx.fill();
        const cx = x + w / 2;
        for (let t = 0; t < 3; t++) {
          const ty = topY - 16 + t * 14;
          const halfW = (w * 0.28) + t * 10;
          ctx.fillStyle = t % 2 === 0 ? '#15803d' : '#166534';
          ctx.beginPath();
          ctx.moveTo(cx, ty);
          ctx.lineTo(cx + halfW, ty + 22);
          ctx.lineTo(cx - halfW, ty + 22);
          ctx.closePath();
          ctx.fill();
        }
        // Ornaments
        for (const [ox, oy, col] of [
          [cx - 10, topY + 12, '#ef4444'],
          [cx + 11, topY + 18, '#38bdf8'],
          [cx - 15, topY + 28, '#facc15'],
          [cx + 14, topY + 30, '#ef4444']
        ]) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(ox, oy, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
        // Star
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(cx, topY - 17, 5.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'gift_box': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#ef4444', '#b91c1c');
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + w / 2 - 4, topY, 8, h + 6);
        ctx.fillRect(x, topY + topH * 0.42, w, 6);
        ctx.beginPath();
        ctx.arc(x + w / 2 - 6, topY + topH * 0.44, 5, 0, Math.PI * 2);
        ctx.arc(x + w / 2 + 6, topY + topH * 0.44, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'sleigh': {
        drawBaseBox(ctx, x + 6, topY, frontY - 4, w - 12, topH, depth - 2, '#dc2626', '#7f1d1d');
        // Gold runners
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + h);
        ctx.lineTo(x + w - 4, y + h);
        ctx.quadraticCurveTo(x + w + 2, y + h - 8, x + w - 6, y + h - 10);
        ctx.stroke();
        // Gift sacks inside
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.arc(x + w * 0.35, topY + topH * 0.45, 9, 0, Math.PI * 2);
        ctx.arc(x + w * 0.62, topY + topH * 0.5, 8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'ice_wall': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#bae6fd', '#0284c7');
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.fillRect(x + 8, topY + 4, w * 0.34, 4);
        ctx.fillRect(x + w * 0.54, topY + 8, w * 0.28, 3);
        break;
      }

      case 'candy_fence': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#f8fafc', '#cbd5e1');
        ctx.fillStyle = '#dc2626';
        for (let sx = x + 6; sx < x + w - 8; sx += 16) {
          ctx.fillRect(sx, topY + 2, 7, topH - 4);
          ctx.fillRect(sx, frontY + 2, 7, depth - 4);
        }
        break;
      }

      // --- 7. STRANGER THINGS ---
      case 'police_car': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#f8fafc', '#1e293b');
        ctx.fillStyle = '#38bdf8';
        roundRectPath(ctx, x + 26, topY + 5, w - 52, Math.max(8, topH - 10), 3);
        ctx.fill();
        const siren = Math.floor(time / 220) % 2 === 0;
        ctx.fillStyle = siren ? '#ef4444' : '#3b82f6';
        ctx.fillRect(x + w / 2 - 12, topY + 2, 11, 5);
        ctx.fillStyle = siren ? '#3b82f6' : '#ef4444';
        ctx.fillRect(x + w / 2 + 1, topY + 2, 11, 5);
        break;
      }

      case 'hazard_barrels': {
        for (let i = 0; i < 2; i++) {
          const bx = x + w * (0.28 + i * 0.44);
          ctx.fillStyle = '#eab308';
          roundRectPath(ctx, bx - 15, topY + 2, 30, h + 2, 7);
          ctx.fill();
          ctx.fillStyle = '#18181b';
          ctx.beginPath();
          ctx.ellipse(bx, topY + 9, 13, 6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(bx - 15, frontY + 2, 30, 5);
        }
        break;
      }

      case 'vine_mass': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#3b0764', '#1e0536');
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x + 6, topY + 6);
        ctx.quadraticCurveTo(x + w * 0.35, topY + topH, x + w * 0.6, topY + 6);
        ctx.quadraticCurveTo(x + w * 0.8, topY + topH, x + w - 6, topY + 8);
        ctx.stroke();
        break;
      }

      case 'arcade_cabs': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#312e81', '#1e1b4b');
        for (const ax of [x + 10, x + w / 2 + 4]) {
          ctx.fillStyle = '#ec4899';
          ctx.fillRect(ax, topY + 4, w * 0.36, 4);
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(ax + 3, frontY + 3, w * 0.3, 8);
        }
        break;
      }

      // --- 8. NEO-ESPORTS & IA ---
      case 'server_rack': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#1e293b', '#020617');
        const leds = Math.max(2, Math.floor((w - 20) / 22));
        for (let i = 0; i < leds; i++) {
          ctx.fillStyle = (i + Math.floor(time / 280)) % 2 === 0 ? '#22d3ee' : '#ec4899';
          ctx.fillRect(x + 10 + i * 22, frontY + 4, 10, 3);
        }
        break;
      }

      case 'holo_barrier': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, 'rgba(6, 182, 212, 0.45)', 'rgba(8, 145, 178, 0.82)');
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(x + 4, topY + 3, 8, h);
        ctx.fillRect(x + w - 12, topY + 3, 8, h);
        break;
      }

      case 'gaming_pod': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#0f172a', '#020617');
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 8, topY + 4, w - 16, topH - 8);
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(x + 14, topY + 8, w - 28, 5);
        break;
      }

      case 'quantum_core': {
        drawBaseBox(ctx, x, topY + 4, frontY, w, topH - 4, depth, '#1e293b', '#090d16');
        const rPulse = 10 + Math.sin(time * 0.008) * 2;
        ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
        ctx.beginPath();
        ctx.arc(x + w / 2, topY + topH * 0.48, rPulse + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath();
        ctx.arc(x + w / 2, topY + topH * 0.48, rPulse * 0.7, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'led_monolith': {
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, '#0f172a', '#020617');
        for (let bx = x + 12; bx < x + w - 16; bx += 14) {
          const barH = 4 + Math.abs(Math.sin(time * 0.007 + bx)) * (depth - 6);
          ctx.fillStyle = bx % 28 === 0 ? '#ec4899' : '#22d3ee';
          ctx.fillRect(bx, frontY + depth - barH - 2, 8, barH);
        }
        break;
      }

      case 'metal_barrier':
      case 'rust_fence':
      default: {
        const isRust = style === 'rust_fence';
        drawBaseBox(ctx, x, topY, frontY, w, topH, depth, isRust ? '#78350f' : '#94a3b8', isRust ? '#451a03' : '#475569');
        ctx.fillStyle = isRust ? '#facc15' : '#e2e8f0';
        for (let sx = x + 8; sx < x + w - 10; sx += 18) {
          ctx.fillRect(sx, topY + 3, 5, topH - 6);
        }
        break;
      }
    }

    ctx.restore();
  }

  root.GameSprites = {
    drawCharacter,
    drawGuardian,
    drawObstacle,
    roundRectPath
  };
})(window);

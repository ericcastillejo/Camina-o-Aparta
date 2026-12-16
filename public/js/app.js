(function () {
  const {
    CHARACTER_OPTIONS,
    DIFFICULTIES,
    MAPS,
    MYSTERY_ITEMS,
    getMapById,
    getDifficultyConfig,
    stepRunnerPhysics
  } = window.CaminaMaps;
  const { drawCharacter, drawGuardian } = window.GameSprites;

  const FOOTER_SLOGANS = [
    "Només un pot creuar la meta sense que l'enxampin",
    "Un sol pas en vermell et fa tornar a l'inici",
    'Repta els teus amics i demostra qui té més sang freda',
    'Paciència en verd, gel a les venes en vermell'
  ];

  const socket = io();
  const audio = new window.GameAudio();

  const appState = {
    screen: 'home',
    myId: null,
    roomCode: null,
    partidaId: null,
    isMaster: false,
    selectedMapId: MAPS[0].id,
    selectedDifficulty: 'mitja',
    lobby: null,
    layout: null,
    gameState: null,
    lastLight: 'GREEN',
    lastCountdownSec: null,
    spectatePlayerId: null,
    spectatorAutoPicked: false,
    character: {
      suitColor: CHARACTER_OPTIONS.suitColors[0].id,
      dorsal: String(Math.floor(Math.random() * 456) + 1).padStart(3, '0'),
      hairStyle: CHARACTER_OPTIONS.hairStyles[0].id,
      hairColor: CHARACTER_OPTIONS.hairColors[0].id,
      accessory: 'cap',
      skinTone: CHARACTER_OPTIONS.skinTones[0].id
    },
    keys: { up: false, down: false, left: false, right: false },
    dpad: { up: false, down: false, left: false, right: false },
    lastSentInput: { dx: 0, dy: 0 },
    inputSeq: 0,
    lastInputChangedAt: 0,
    stopAckSeq: 0,
    stopAckSentAt: 0,
    localPred: {
      initialized: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      progres: 0,
      terrainEffect: null,
      walking: false,
      lastCaughtAt: 0,
      wasStunned: false,
      corrX: 0,
      corrY: 0,
      history: []
    },
    dpadVisible: true
  };

  // DOM References
  const screens = {
    home: document.getElementById('screen-home'),
    lobby: document.getElementById('screen-lobby'),
    game: document.getElementById('screen-game'),
    podium: document.getElementById('screen-podium')
  };

  const els = {
    previewCanvas: document.getElementById('preview-canvas'),
    previewDorsalLabel: document.getElementById('preview-dorsal-label'),
    inputNickname: document.getElementById('input-nickname'),
    inputDorsal: document.getElementById('input-dorsal'),
    btnRandomDorsal: document.getElementById('btn-random-dorsal'),
    btnRandomChar: document.getElementById('btn-random-char'),
    swatchesSuit: document.getElementById('swatches-suit'),
    swatchesHair: document.getElementById('swatches-hair'),
    swatchesSkin: document.getElementById('swatches-skin'),
    selectHairStyle: document.getElementById('select-hair-style'),
    selectAccessory: document.getElementById('select-accessory'),
    btnCreateRoom: document.getElementById('btn-create-room'),
    btnJoinRoom: document.getElementById('btn-join-room'),
    inputRoomCode: document.getElementById('input-room-code'),
    homeError: document.getElementById('home-error'),
    homeMapsStrip: document.getElementById('home-maps-strip'),

    lobbyRoomCode: document.getElementById('lobby-room-code'),
    btnCopyCode: document.getElementById('btn-copy-code'),
    btnLeaveLobby: document.getElementById('btn-leave-lobby'),
    lobbyPlayerCount: document.getElementById('lobby-player-count'),
    lobbyPlayersList: document.getElementById('lobby-players-list'),
    btnBotsOn: document.getElementById('btn-bots-on'),
    btnBotsOff: document.getElementById('btn-bots-off'),
    lobbyBotsHint: document.getElementById('lobby-bots-hint'),
    lobbyBotsList: document.getElementById('lobby-bots-list'),
    lobbyDifficultyGroup: document.getElementById('lobby-difficulty-group'),
    lobbyDiffDesc: document.getElementById('lobby-diff-desc'),
    lobbyMapsGrid: document.getElementById('lobby-maps-grid'),
    lobbyMapRoleHint: document.getElementById('lobby-map-role-hint'),
    btnStartMatch: document.getElementById('btn-start-match'),
    lobbyWaitingHint: document.getElementById('lobby-waiting-hint'),

    statusBanner: document.getElementById('status-banner'),
    statusCommand: document.getElementById('status-command'),
    statusSubtext: document.getElementById('status-subtext'),
    hudDifficulty: document.getElementById('hud-difficulty'),
    hudProgress: document.getElementById('hud-progress'),
    hudFaults: document.getElementById('hud-faults'),
    hudTimer: document.getElementById('hud-timer'),
    btnToggleDpad: document.getElementById('btn-toggle-dpad'),
    btnLeaveGame: document.getElementById('btn-leave-game'),
    gameCanvas: document.getElementById('game-canvas'),
    countdownOverlay: document.getElementById('countdown-overlay'),
    countdownMapName: document.getElementById('countdown-map-name'),
    countdownNumber: document.getElementById('countdown-number'),
    warningBanner: document.getElementById('warning-banner'),
    warningBarFill: document.getElementById('warning-bar-fill'),
    powerBanner: document.getElementById('power-banner'),
    powerBannerText: document.getElementById('power-banner-text'),
    powerBarFill: document.getElementById('power-bar-fill'),
    gameToast: document.getElementById('game-toast'),
    spectatorBar: document.getElementById('spectator-bar'),
    spectatorTargetName: document.getElementById('spectator-target-name'),
    btnSpecPrev: document.getElementById('btn-spec-prev'),
    btnSpecNext: document.getElementById('btn-spec-next'),
    btnSpecMe: document.getElementById('btn-spec-me'),
    btnSabotage: document.getElementById('btn-sabotage'),
    touchDpad: document.getElementById('touch-dpad'),
    btnSlap: document.getElementById('btn-slap'),
    btnUseItem: document.getElementById('btn-use-item'),
    dockControlsCard: document.getElementById('dock-controls-card'),
    guardianCamCanvas: document.getElementById('guardian-cam-canvas'),
    dockMapName: document.getElementById('dock-map-name'),
    dockGuardianName: document.getElementById('dock-guardian-name'),
    dockGuardianState: document.getElementById('dock-guardian-state'),
    dockRaceList: document.getElementById('dock-race-list'),

    podiumWinnerTitle: document.getElementById('podium-winner-title'),
    podiumMatchMeta: document.getElementById('podium-match-meta'),
    podiumSteps: document.getElementById('podium-steps'),
    podiumRankingBody: document.getElementById('podium-ranking-body'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnBackLobby: document.getElementById('btn-back-lobby'),
    btnExitHome: document.getElementById('btn-exit-home'),

    btnTutorial: document.getElementById('btn-tutorial'),
    tutorialModal: document.getElementById('tutorial-modal'),
    btnCloseTutorial: document.getElementById('btn-close-tutorial'),
    btnTutorialOk: document.getElementById('btn-tutorial-ok'),
    btnSoundGlobal: document.getElementById('btn-sound-global'),
    footerSlogan: document.getElementById('footer-slogan')
  };

  const renderer = new window.ArenaRenderer(els.gameCanvas);
  let toastTimeout = null;

  function showScreen(name) {
    appState.screen = name;
    document.body.classList.toggle('in-home', name === 'home');
    document.body.classList.toggle('in-lobby', name === 'lobby');
    document.body.classList.toggle('in-game', name === 'game');
    document.body.classList.toggle('in-podium', name === 'podium');
    Object.entries(screens).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
  }

  function formatClock(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function showHomeError(msg) {
    if (!msg) {
      els.homeError.classList.add('hidden');
      els.homeError.textContent = '';
      return;
    }
    els.homeError.textContent = msg;
    els.homeError.classList.remove('hidden');
  }

  function showGameToast(msg) {
    els.gameToast.textContent = msg;
    els.gameToast.classList.remove('hidden');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      els.gameToast.classList.add('hidden');
    }, 2200);
  }

  function createAvatarCanvas(player, size = 54) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    drawCharacter(ctx, size / 2, size * 0.78, player, {
      scale: size / 66,
      showLabel: false,
      time: 0
    });
    return c;
  }

  function createGuardianThumb(vigilantId, size = 56) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    drawGuardian(ctx, size / 2, size * 0.72, vigilantId, 1, size / 98, 0);
    return c;
  }

  function initCustomizerControls() {
    els.inputDorsal.value = appState.character.dorsal;
    els.previewDorsalLabel.textContent = appState.character.dorsal;

    // Suit swatches
    CHARACTER_OPTIONS.suitColors.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.style.background = `linear-gradient(135deg, ${c.secondary}, ${c.primary})`;
      btn.title = c.nom;
      btn.dataset.val = c.id;
      btn.addEventListener('click', () => {
        appState.character.suitColor = c.id;
        syncCustomizerUI();
      });
      els.swatchesSuit.appendChild(btn);
    });

    // Hair colors
    CHARACTER_OPTIONS.hairColors.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.style.backgroundColor = c.hex;
      btn.title = c.nom;
      btn.dataset.val = c.id;
      btn.addEventListener('click', () => {
        appState.character.hairColor = c.id;
        syncCustomizerUI();
      });
      els.swatchesHair.appendChild(btn);
    });

    // Skin tones
    CHARACTER_OPTIONS.skinTones.forEach((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.style.backgroundColor = s.hex;
      btn.title = s.id;
      btn.dataset.val = s.id;
      btn.addEventListener('click', () => {
        appState.character.skinTone = s.id;
        syncCustomizerUI();
      });
      els.swatchesSkin.appendChild(btn);
    });

    // Hair styles
    CHARACTER_OPTIONS.hairStyles.forEach((h) => {
      const opt = document.createElement('option');
      opt.value = h.id;
      opt.textContent = h.nom;
      els.selectHairStyle.appendChild(opt);
    });

    // Accessories
    CHARACTER_OPTIONS.accessories.forEach((a) => {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = a.nom;
      els.selectAccessory.appendChild(opt);
    });

    els.selectHairStyle.addEventListener('change', () => {
      appState.character.hairStyle = els.selectHairStyle.value;
    });
    els.selectAccessory.addEventListener('change', () => {
      appState.character.accessory = els.selectAccessory.value;
    });

    els.inputDorsal.addEventListener('input', () => {
      const digits = els.inputDorsal.value.replace(/\D/g, '').slice(0, 3);
      els.inputDorsal.value = digits;
      const padded = (digits || '001').padStart(3, '0');
      appState.character.dorsal = padded;
      els.previewDorsalLabel.textContent = padded;
    });

    els.inputDorsal.addEventListener('blur', () => {
      const num = parseInt(els.inputDorsal.value || '1', 10);
      const valid = Number.isNaN(num) || num < 1 ? 1 : Math.min(999, num);
      const padded = String(valid).padStart(3, '0');
      els.inputDorsal.value = padded;
      appState.character.dorsal = padded;
      els.previewDorsalLabel.textContent = padded;
    });

    els.btnRandomDorsal.addEventListener('click', () => {
      const padded = String(Math.floor(Math.random() * 999) + 1).padStart(3, '0');
      els.inputDorsal.value = padded;
      appState.character.dorsal = padded;
      els.previewDorsalLabel.textContent = padded;
    });

    els.btnRandomChar.addEventListener('click', () => {
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      appState.character.suitColor = pick(CHARACTER_OPTIONS.suitColors).id;
      appState.character.hairStyle = pick(CHARACTER_OPTIONS.hairStyles).id;
      appState.character.hairColor = pick(CHARACTER_OPTIONS.hairColors).id;
      appState.character.accessory = pick(CHARACTER_OPTIONS.accessories).id;
      appState.character.skinTone = pick(CHARACTER_OPTIONS.skinTones).id;
      appState.character.dorsal = String(Math.floor(Math.random() * 999) + 1).padStart(3, '0');
      syncCustomizerUI();
    });

    syncCustomizerUI();
  }

  function syncCustomizerUI() {
    const c = appState.character;
    els.inputDorsal.value = c.dorsal;
    els.previewDorsalLabel.textContent = c.dorsal;
    els.selectHairStyle.value = c.hairStyle;
    els.selectAccessory.value = c.accessory;

    els.swatchesSuit.querySelectorAll('.swatch-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === c.suitColor);
    });
    els.swatchesHair.querySelectorAll('.swatch-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === c.hairColor);
    });
    els.swatchesSkin.querySelectorAll('.swatch-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === c.skinTone);
    });
  }

  let homeGuardianThumbs = [];

  function renderHomeMapsStrip() {
    els.homeMapsStrip.innerHTML = '';
    homeGuardianThumbs = [];
    MAPS.forEach((m, idx) => {
      const card = document.createElement('div');
      card.className = 'map-mini-card';
      card.style.setProperty('--map-accent', m.palette.accent);
      card.style.setProperty('--map-sky', m.palette.skyBottom);

      const top = document.createElement('div');
      top.className = 'map-mini-top';

      const info = document.createElement('div');
      info.innerHTML = `<strong>${m.nom}</strong><small>${m.subtitol}</small>`;
      top.appendChild(info);

      const thumb = createGuardianThumb(m.vigilant.id, 42);
      top.appendChild(thumb);
      homeGuardianThumbs.push({ canvas: thumb, vigilantId: m.vigilant.id, idx });

      const vig = document.createElement('div');
      vig.className = 'map-vigilant-tag';
      vig.textContent = m.vigilant.nom;

      card.appendChild(top);
      card.appendChild(vig);
      els.homeMapsStrip.appendChild(card);
    });
  }

  function getPlayerPayload() {
    return {
      nom: els.inputNickname.value.trim() || `Jugador${appState.character.dorsal}`,
      personatge: { ...appState.character },
      mapId: appState.selectedMapId,
      dificultat: appState.selectedDifficulty
    };
  }

  function renderLobby(lobby) {
    appState.lobby = lobby;
    appState.roomCode = lobby.code;
    appState.selectedMapId = lobby.mapId;
    appState.selectedDifficulty = lobby.dificultat || 'mitja';
    appState.isMaster = lobby.masterId === appState.myId;

    // Difficulty selector
    const activeDiff = getDifficultyConfig(appState.selectedDifficulty);
    els.lobbyDiffDesc.textContent = activeDiff.descripcio;
    els.lobbyDifficultyGroup.innerHTML = '';
    Object.values(DIFFICULTIES).forEach((diff) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = diff.id === activeDiff.id;
      btn.className = `diff-btn diff-${diff.id} ${isSelected ? 'selected' : ''}`;
      btn.disabled = !appState.isMaster;
      btn.innerHTML = `<span>${diff.badge}</span><span>${diff.nom}</span>`;
      btn.addEventListener('click', () => {
        if (!appState.isMaster) return;
        socket.emit('room:select_difficulty', { dificultat: diff.id });
      });
      els.lobbyDifficultyGroup.appendChild(btn);
    });

    els.lobbyRoomCode.textContent = lobby.code;
    const humans = lobby.players.filter((p) => !p.isBot);
    const bots = lobby.players.filter((p) => p.isBot);
    const humanLabel = `${humans.length} ${humans.length === 1 ? 'jugador' : 'jugadors'}`;
    els.lobbyPlayerCount.textContent = bots.length > 0 ? `${humanLabel} · ${bots.length} bots` : humanLabel;

    // Human players list (nom + silueta/avatar net)
    els.lobbyPlayersList.innerHTML = '';
    humans.forEach((p) => {
      const row = document.createElement('div');
      row.className = `lobby-player-item ${p.id === appState.myId ? 'is-me' : ''}`;
      row.appendChild(createAvatarCanvas(p, 46));

      const meta = document.createElement('div');
      meta.className = 'lobby-player-meta';
      const you = p.id === appState.myId ? ' (Tu)' : '';
      meta.innerHTML = `<strong>${escapeHtml(p.nom)}${you}</strong>`;
      row.appendChild(meta);
      els.lobbyPlayersList.appendChild(row);
    });

    // Bots preview list right below the toggle buttons (nom + silueta/avatar net)
    els.lobbyBotsList.innerHTML = '';
    if (bots.length > 0) {
      els.lobbyBotsList.classList.remove('hidden');
      bots.forEach((b) => {
        const chip = document.createElement('div');
        chip.className = 'lobby-bot-chip';
        chip.appendChild(createAvatarCanvas(b, 38));
        const info = document.createElement('div');
        info.className = 'lobby-bot-meta';
        info.innerHTML = `<strong>${escapeHtml(b.nom)}</strong>`;
        chip.appendChild(info);
        els.lobbyBotsList.appendChild(chip);
      });
    } else {
      els.lobbyBotsList.classList.add('hidden');
    }

    // Maps selector
    els.lobbyMapsGrid.innerHTML = '';
    MAPS.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lobby-map-card ${m.id === lobby.mapId ? 'selected' : ''}`;
      btn.disabled = !appState.isMaster;

      btn.appendChild(createGuardianThumb(m.vigilant.id, 52));
      const info = document.createElement('div');
      info.className = 'lobby-map-info';
      info.innerHTML = `
        <strong>${m.nom}</strong>
        <small>${m.subtitol}</small>
        <div class="vigilant-line">👁️ ${m.vigilant.nom}</div>
      `;
      btn.appendChild(info);

      btn.addEventListener('click', () => {
        if (!appState.isMaster) return;
        socket.emit('room:select_map', { mapId: m.id });
      });

      els.lobbyMapsGrid.appendChild(btn);
    });

    els.lobbyMapRoleHint.textContent = appState.isMaster
      ? 'Ets el master: escull el mapa'
      : 'Només el master pot canviar el mapa';

    const fillBots = Boolean(lobby.completarBots);
    els.btnBotsOn.classList.toggle('active', fillBots);
    els.btnBotsOff.classList.toggle('active', !fillBots);
    els.btnBotsOn.disabled = !appState.isMaster;
    els.btnBotsOff.disabled = !appState.isMaster;
    els.lobbyBotsHint.textContent = fillBots
      ? `${bots.length} bots aleatoris preparats`
      : 'Només jugaran les persones connectades';

    els.btnStartMatch.classList.toggle('hidden', !appState.isMaster);
    els.lobbyWaitingHint.classList.toggle('hidden', appState.isMaster);
  }

  function updateGameHUD(state) {
    const mapDef = getMapById(state.mapId);
    const diffCfg = getDifficultyConfig(state.dificultat);
    const isRed = state.light === 'RED';
    const isWarning = !isRed && Boolean(state.warningRed);

    els.statusBanner.classList.toggle('light-red', isRed);
    els.statusBanner.classList.toggle('light-green', !isRed);
    els.statusBanner.classList.toggle('light-warning', isWarning);
    els.statusCommand.textContent = isRed ? 'QUIET!' : isWarning ? 'ATURA\'T! ⚠️' : 'CORRE!';
    els.statusSubtext.textContent = isRed
      ? `${mapDef.vigilant.nom}: ${mapDef.vigilant.fraseVermella}`
      : isWarning
        ? `⚠️ ${mapDef.vigilant.nom} s'està girant! Llum vermella imminent!`
        : `${mapDef.vigilant.nom}: ${mapDef.vigilant.fraseVerda}`;
    els.hudDifficulty.textContent = `${diffCfg.badge} ${diffCfg.nom}`;

    if (isWarning && state.state === 'PLAYING') {
      const total = Math.max(1, state.warningTotalMs || diffCfg.warningMs || 1200);
      const pct = Math.max(0, Math.min(100, (state.warningRemainingMs / total) * 100));
      els.warningBarFill.style.width = `${pct}%`;
      els.warningBanner.classList.remove('hidden');
    } else {
      els.warningBanner.classList.add('hidden');
    }

    if (state.mapPower && state.state === 'PLAYING') {
      const pDur = Math.max(1, state.mapPower.durationMs || 3500);
      const pPct = Math.max(0, Math.min(100, (state.mapPower.remainingMs / pDur) * 100));
      els.powerBannerText.textContent = `${state.mapPower.nom} — ${state.mapPower.descripcio}`;
      els.powerBarFill.style.width = `${pPct}%`;
      els.powerBanner.classList.remove('hidden');
    } else {
      els.powerBanner.classList.add('hidden');
    }

    const me = state.players.find((p) => p.id === appState.myId);
    const isFinishedSpectating = Boolean(me && me.finishedAt != null && state.state === 'PLAYING');
    if (me) {
      els.hudProgress.textContent = `${me.progres}%`;
      els.hudFaults.textContent = String(me.faltes);

      if (me.finishedAt != null) {
        els.statusCommand.textContent = `🏁 META (#${me.finishOrder})`;
        els.statusSubtext.textContent =
          'Mode espectador: canvia de jugador amb ◀ ▶, A/D, fletxes o clicant el rànquing.';
      } else if (me.stunnedRemainingMs > 0) {
        els.statusCommand.textContent = `💫 NOQUEJAT (${(me.stunnedRemainingMs / 1000).toFixed(1)}s)`;
        els.statusSubtext.textContent = 'T’han clavat una colleja!';
      } else if (Number(me.shieldRemainingMs) > 0) {
        els.statusSubtext.textContent = `🛡️ Escut anti-vermell actiu (${(me.shieldRemainingMs / 1000).toFixed(1)}s)!`;
      } else if (isRed && me.inCover) {
        els.statusSubtext.textContent = '🧱 Cobert darrere obstacle! Et pots moure una mica sense detecció.';
      } else if (!isRed && !isWarning && me.terrainEffect === 'slippery') {
        els.statusSubtext.textContent = '❄️ Zona que rellisca! Costa frenar en sec en vermell!';
      } else if (!isRed && !isWarning && me.terrainEffect === 'sticky') {
        els.statusSubtext.textContent = '🍯 Zona enganxosa! Velocitat reduïda mentre hi passes!';
      }

      if (els.btnSlap) {
        const cd = Number(me.slapCooldownRemainingMs || 0);
        const blocked = me.finishedAt != null || me.stunnedRemainingMs > 0 || state.state !== 'PLAYING';
        els.btnSlap.disabled = blocked || cd > 0;
        els.btnSlap.classList.toggle('cooldown', cd > 0);
        els.btnSlap.textContent = cd > 0 ? `⏳ Colleja (${(cd / 1000).toFixed(1)}s)` : '👋 Colleja (Espai)';
      }

      if (els.btnUseItem) {
        const itemDef = me.item ? MYSTERY_ITEMS[me.item] : null;
        const blocked = me.finishedAt != null || me.stunnedRemainingMs > 0 || state.state !== 'PLAYING';
        els.btnUseItem.disabled = blocked || !itemDef;
        els.btnUseItem.classList.toggle('has-item', Boolean(itemDef && !blocked));
        els.btnUseItem.textContent = itemDef ? `${itemDef.icon} ${itemDef.nom.split(' ')[0]} (E)` : '🎁 Cap ítem (E)';
      }
    }

    if (isFinishedSpectating) {
      const candidates = getSpectatablePlayers(state);
      if (!appState.spectatorAutoPicked) {
        appState.spectatorAutoPicked = true;
        const firstActive = candidates.find((p) => p.finishedAt == null);
        appState.spectatePlayerId = firstActive ? firstActive.id : appState.myId;
      }
      if (
        appState.spectatePlayerId &&
        !state.players.some((p) => p.id === appState.spectatePlayerId)
      ) {
        appState.spectatePlayerId = candidates[0] ? candidates[0].id : appState.myId;
      }
      const target =
        state.players.find((p) => p.id === (appState.spectatePlayerId || appState.myId)) || me;
      const targetCleanName = target ? target.nom.replace(' 🤖', '') : '---';
      els.spectatorTargetName.textContent =
        target && target.id === appState.myId
          ? 'Tu (Meta)'
          : `${targetCleanName} (${target.finishedAt != null ? 'META' : `${target.progres}%`})`;

      if (els.btnSabotage && me) {
        const sabCd = Number(me.sabotageCooldownRemainingMs || 0);
        const hasActiveRunner = state.players.some((p) => p.finishedAt == null);
        els.btnSabotage.disabled = sabCd > 0 || !hasActiveRunner;
        els.btnSabotage.textContent = sabCd > 0 ? `⏳ ${Math.ceil(sabCd / 1000)}s` : '💣 Sabotatge';
      }
      els.spectatorBar.classList.remove('hidden');
    } else {
      appState.spectatePlayerId = null;
      appState.spectatorAutoPicked = false;
      els.spectatorBar.classList.add('hidden');
    }

    if (state.state === 'COUNTDOWN') {
      const sec = Math.max(1, Math.ceil(state.countdownRemainingMs / 1000));
      els.countdownMapName.textContent = `${mapDef.nom} · ${diffCfg.nom} · Vigilant: ${mapDef.vigilant.nom}`;
      els.countdownNumber.textContent = String(sec);
      els.countdownOverlay.classList.remove('hidden');
      if (appState.lastCountdownSec !== sec) {
        appState.lastCountdownSec = sec;
        audio.playCountdownTick(false);
      }
    } else {
      if (appState.lastCountdownSec !== null) {
        appState.lastCountdownSec = null;
        audio.playCountdownTick(true);
      }
      els.countdownOverlay.classList.add('hidden');
    }

    const remMs = state.remainingMs != null ? state.remainingMs : diffCfg.matchDurationMs;
    els.hudTimer.textContent = formatClock(remMs);
    els.hudTimer.classList.toggle('urgent', state.state === 'PLAYING' && remMs <= 15000);

    // Side Command Dock updates
    els.dockMapName.textContent = mapDef.nom;
    els.dockGuardianName.textContent = mapDef.vigilant.nom;
    els.dockGuardianState.className = `dock-state-pill ${
      isRed ? 'state-red' : isWarning ? 'state-warning' : 'state-green'
    }`;
    els.dockGuardianState.textContent = isRed ? 'VIGILANT!' : isWarning ? 'ES GIRA!' : 'NO MIRA';

    const ranked = [...state.players].sort((a, b) => {
      const aFin = a.finishedAt != null;
      const bFin = b.finishedAt != null;
      if (aFin && bFin) return a.finishOrder - b.finishOrder;
      if (aFin) return -1;
      if (bFin) return 1;
      return b.progres - a.progres || a.faltes - b.faltes;
    });
    els.dockRaceList.innerHTML = '';
    els.dockRaceList.classList.toggle('single-col', ranked.length <= 5);
    const activeSpectateId = isFinishedSpectating ? appState.spectatePlayerId || appState.myId : null;
    ranked.forEach((p, idx) => {
      const row = document.createElement('div');
      const isSpecTarget = Boolean(activeSpectateId && p.id === activeSpectateId);
      row.className = `dock-race-row ${p.id === appState.myId ? 'is-me' : ''} ${
        isFinishedSpectating ? 'spectatable' : ''
      } ${isSpecTarget ? 'is-spectating' : ''}`;
      if (isFinishedSpectating) {
        row.title = `Observar ${p.nom.replace(' 🤖', '')}`;
        row.addEventListener('click', () => {
          appState.spectatePlayerId = p.id;
          appState.spectatorAutoPicked = true;
          updateGameHUD(appState.gameState);
        });
      }
      const nameEl = document.createElement('span');
      nameEl.className = 'dock-race-name';
      const finIcon = p.finishedAt != null ? '🏁' : '';
      const cleanName = p.nom.replace(' 🤖', '');
      nameEl.textContent = `${idx + 1}.${finIcon}${cleanName}`;
      const metaEl = document.createElement('span');
      metaEl.className = 'dock-race-meta';
      metaEl.textContent = p.finishedAt != null ? 'META' : `${p.progres}%`;
      row.appendChild(nameEl);
      row.appendChild(metaEl);
      els.dockRaceList.appendChild(row);
    });
  }

  function getSpectatablePlayers(state) {
    if (!state || !Array.isArray(state.players)) return [];
    const active = state.players
      .filter((p) => p.finishedAt == null)
      .sort((a, b) => b.progres - a.progres);
    const othersFinished = state.players.filter(
      (p) => p.finishedAt != null && p.id !== appState.myId
    );
    const list = [...active, ...othersFinished];
    if (list.length > 0) return list;
    return state.players;
  }

  function cycleSpectator(delta) {
    const state = appState.gameState;
    if (!state) return;
    const me = state.players.find((p) => p.id === appState.myId);
    if (!me || me.finishedAt == null) return;
    const candidates = getSpectatablePlayers(state);
    if (!candidates.length) return;

    const currentIdx = candidates.findIndex((p) => p.id === appState.spectatePlayerId);
    const nextIdx =
      currentIdx === -1
        ? delta >= 0
          ? 0
          : candidates.length - 1
        : (currentIdx + delta + candidates.length) % candidates.length;
    appState.spectatePlayerId = candidates[nextIdx].id;
    appState.spectatorAutoPicked = true;
    updateGameHUD(state);
  }

  async function showPodium(fallbackResult) {
    let result = fallbackResult;
    try {
      const resp = await fetch(`/api/partides/${encodeURIComponent(fallbackResult.partidaId)}/resultat`);
      if (resp.ok) {
        result = await resp.json();
      }
    } catch {
      // Fallback to socket payload if offline hiccup
    }

    const diffCfg = getDifficultyConfig(result.dificultat);
    const winners = Array.isArray(result.guanyadors)
      ? result.guanyadors
      : result.guanyador
        ? [result.guanyador]
        : [];
    if (winners.length > 0) {
      els.podiumWinnerTitle.textContent =
        winners.length === 1
          ? `🏆 Guanyador: ${winners[0].nom} (#${winners[0].dorsal})`
          : `🏆 Guanyadors (${winners.length}): 1r ${winners[0].nom} (#${winners[0].dorsal})`;
    } else {
      els.podiumWinnerTitle.textContent = '⏰ Temps esgotat! Ningú ha arribat a la meta';
    }
    els.podiumMatchMeta.textContent = `Mapa: ${result.mapa.nom} (${result.mapa.vigilant}) · Dificultat: ${diffCfg.nom} · Durada: ${formatClock(result.tempsTotalMs)}`;

    // Build top 3 visual podium in order 2nd, 1st, 3rd
    els.podiumSteps.innerHTML = '';
    const top3 = result.ranquing.slice(0, 3);
    const displayOrder = [top3[1], top3[0], top3[2]].filter(Boolean);
    const medals = { 1: '🥇 1r', 2: '🥈 2n', 3: '🥉 3r' };

    displayOrder.forEach((entry) => {
      const step = document.createElement('div');
      step.className = `podium-step pos-${entry.posicio}`;
      step.appendChild(createAvatarCanvas(entry, 56));

      const ped = document.createElement('div');
      ped.className = 'podium-pedestal';
      const statusTxt = entry.creuatMeta ? '✅ Guanya' : '❌ Perd';
      ped.innerHTML = `
        <div>${medals[entry.posicio] || `#${entry.posicio}`}</div>
        <div>${escapeHtml(entry.nom)}</div>
        <small>#${escapeHtml(entry.dorsal)} · ${statusTxt} · ${entry.faltes}F</small>
      `;
      step.appendChild(ped);
      els.podiumSteps.appendChild(step);
    });

    // Full ranking table
    els.podiumRankingBody.innerHTML = '';
    result.ranquing.forEach((entry) => {
      const tr = document.createElement('tr');
      const timeStr = entry.tempsMs != null ? `${(entry.tempsMs / 1000).toFixed(2)}s` : '—';
      const statusBadge = entry.creuatMeta
        ? '<span class="badge-win">🏆 Guanya</span>'
        : '<span class="badge-lose">❌ Perd</span>';
      tr.innerHTML = `
        <td><strong>#${entry.posicio}</strong></td>
        <td>${escapeHtml(entry.nom)}</td>
        <td><code>#${escapeHtml(entry.dorsal)}</code></td>
        <td>${statusBadge}</td>
        <td>${entry.progres}%</td>
        <td>${entry.faltes}</td>
        <td>${timeStr}</td>
      `;
      els.podiumRankingBody.appendChild(tr);
    });

    const isMaster = appState.lobby && appState.lobby.masterId === appState.myId;
    els.btnPlayAgain.classList.toggle('hidden', !isMaster);
    els.btnBackLobby.classList.toggle('hidden', !isMaster);

    showScreen('podium');
  }

  function getActiveInputVector() {
    const up = appState.keys.up || appState.dpad.up;
    const down = appState.keys.down || appState.dpad.down;
    const left = appState.keys.left || appState.dpad.left;
    const right = appState.keys.right || appState.dpad.right;

    let dx = (right ? 1 : 0) - (left ? 1 : 0);
    let dy = (down ? 1 : 0) - (up ? 1 : 0);
    const mag = Math.hypot(dx, dy);
    if (mag > 0) {
      dx /= mag;
      dy /= mag;
    }
    return { dx, dy };
  }

  function resetLocalPrediction() {
    const lp = appState.localPred;
    lp.initialized = false;
    lp.x = 0;
    lp.y = 0;
    lp.vx = 0;
    lp.vy = 0;
    lp.progres = 0;
    lp.terrainEffect = null;
    lp.walking = false;
    lp.lastCaughtAt = 0;
    lp.wasStunned = false;
    lp.corrX = 0;
    lp.corrY = 0;
    lp.history = [];
    appState.inputSeq = 0;
    appState.lastInputChangedAt = 0;
    appState.lastSentInput = { dx: 0, dy: 0 };
    appState.stopAckSeq = 0;
    appState.stopAckSentAt = 0;
  }

  function reconcileLocalPrediction(state) {
    if (!state || !Array.isArray(state.players)) return;
    const serverMe = state.players.find((p) => p.id === appState.myId);
    if (!serverMe) return;

    const lp = appState.localPred;
    const caughtAt = serverMe.lastCaughtAt || 0;
    const isStunned = Number(serverMe.stunnedRemainingMs) > 0;
    const distFromServer = Math.hypot(serverMe.x - lp.x, serverMe.y - lp.y);

    // Només re-sincronitzem de cop davant discontinuïtats reals (ronda nova, falta, meta, teleport).
    if (
      !lp.initialized ||
      state.state !== 'PLAYING' ||
      caughtAt !== lp.lastCaughtAt ||
      serverMe.finishedAt != null ||
      distFromServer > 120
    ) {
      if (serverMe.finishedAt != null && lp.initialized) {
        resetAllInputs();
      }
      lp.initialized = true;
      lp.x = serverMe.x;
      lp.y = serverMe.y;
      lp.vx = serverMe.vx || 0;
      lp.vy = serverMe.vy || 0;
      lp.progres = serverMe.progres;
      lp.terrainEffect = serverMe.terrainEffect || null;
      lp.walking = Boolean(serverMe.walking);
      lp.lastCaughtAt = caughtAt;
      lp.wasStunned = isStunned;
      lp.corrX = 0;
      lp.corrY = 0;
      lp.history = [];
      return;
    }

    if (isStunned && !lp.wasStunned) {
      lp.vx = 0;
      lp.vy = 0;
      lp.walking = false;
      lp.history = [];
      appState.stopAckSeq = 0;
    }
    lp.wasStunned = isStunned;

    const now = performance.now();
    while (lp.history.length > 0 && now - lp.history[0].t > 600) {
      lp.history.shift();
    }

    const activeVec = getActiveInputVector();
    const isPressingInput = Math.hypot(activeVec.dx, activeVec.dy) > 0.05;

    // Finestra curta per no lluitar contra el servidor mentre encara rep l'input nou.
    if (
      isPressingInput &&
      (serverMe.lastInputSeq || 0) < appState.inputSeq &&
      now - appState.lastInputChangedAt < 120
    ) {
      return;
    }

    // En parar, esperem a que el servidor processi l'aturada abans de corregir:
    // si no, el servidor encara avança i la correcció faria lliscar el jugador enrere.
    const stopAcked =
      !isPressingInput &&
      appState.stopAckSeq > 0 &&
      (serverMe.lastInputSeq || 0) >= appState.stopAckSeq;
    if (
      !isPressingInput &&
      appState.stopAckSeq > 0 &&
      !stopAcked &&
      now - appState.lastInputChangedAt < 600
    ) {
      return;
    }

    // Quan estem parats no hi ha moviment a compensar: comparem amb la posició actual.
    // Quan ens movem, comparem amb la mostra predictiva més propera al snapshot del servidor.
    let baseX = lp.x;
    let baseY = lp.y;
    if (isPressingInput && !isStunned && lp.history.length > 0) {
      let best = null;
      let bestDist = Infinity;
      for (const h of lp.history) {
        const d = Math.hypot(serverMe.x - h.x, serverMe.y - h.y);
        if (d < bestDist) {
          bestDist = d;
          best = h;
        }
      }
      if (best) {
        baseX = best.x;
        baseY = best.y;
      }
    }

    const errX = serverMe.x - baseX;
    const errY = serverMe.y - baseY;
    const errMag = Math.hypot(errX, errY);

    // Un sol ajust en rebre l'ack de l'aturada: ni lliscament ni micro-salt en reprendre.
    if (stopAcked) {
      if (errMag > 2) {
        lp.x = serverMe.x;
        lp.y = serverMe.y;
        lp.vx = serverMe.vx || 0;
        lp.vy = serverMe.vy || 0;
        lp.progres = serverMe.progres;
      }
      lp.corrX = 0;
      lp.corrY = 0;
      lp.history = [];
      appState.stopAckSeq = 0;
      return;
    }

    // L'estat del servidor s'arrodoneix a 0.1px i arriba cada 40ms: ignorem el jitter insignificant.
    if (errMag < 1.5) {
      lp.corrX = 0;
      lp.corrY = 0;
      return;
    }

    // En parar, un empushó d'altre jugador/projectil es suavitza en lloc de fer un teleport.
    if (!isPressingInput && errMag > 70) {
      lp.x = serverMe.x;
      lp.y = serverMe.y;
      lp.vx = serverMe.vx || 0;
      lp.vy = serverMe.vy || 0;
      lp.progres = serverMe.progres;
      lp.corrX = 0;
      lp.corrY = 0;
      lp.history = [];
      return;
    }

    // Substituïm (mai acumulem) la correcció: els snapshots a 25Hz no s'han d'acumular.
    lp.corrX = errX;
    lp.corrY = errY;
  }

  function stepLocalPrediction(dt, now) {
    const state = appState.gameState;
    const layout = appState.layout;
    const lp = appState.localPred;
    if (!lp.initialized || !state || !layout) return;

    const serverMe = state.players.find((p) => p.id === appState.myId);
    if (!serverMe) return;

    if (
      state.state !== 'PLAYING' ||
      serverMe.finishedAt != null ||
      Number(serverMe.stunnedRemainingMs) > 0
    ) {
      const alpha = 1 - Math.exp(-20 * dt);
      lp.x += (serverMe.x - lp.x) * alpha;
      lp.y += (serverMe.y - lp.y) * alpha;
      lp.vx = 0;
      lp.vy = 0;
      lp.walking = false;
      lp.progres = serverMe.progres;
      lp.terrainEffect = serverMe.terrainEffect || null;
      lp.corrX = 0;
      lp.corrY = 0;
      return;
    }

    if (Math.abs(lp.corrX) > 0.25 || Math.abs(lp.corrY) > 0.25) {
      const recAlpha = 1 - Math.exp(-22 * dt);
      const stepX = lp.corrX * recAlpha;
      const stepY = lp.corrY * recAlpha;
      lp.x += stepX;
      lp.y += stepY;
      lp.corrX -= stepX;
      lp.corrY -= stepY;
    } else {
      lp.corrX = 0;
      lp.corrY = 0;
    }

    const diffCfg = getDifficultyConfig(state.dificultat);
    const { dx, dy } = getActiveInputVector();
    const isPressingInput = Math.hypot(dx, dy) > 0.05;

    if (!isPressingInput) {
      // No descartem la correcció pendent: s'aplica fins i tot estant parat per evitar el "slip" en reprendre.
      if (lp.terrainEffect !== 'slippery') {
        lp.vx = 0;
        lp.vy = 0;
        lp.walking = false;
      }
    }

    const allowInput = state.light === 'GREEN' || Boolean(serverMe.inCover);
    stepRunnerPhysics(lp, dx, dy, dt, layout, diffCfg, allowInput, {
      extraZones: state.sabotageZones,
      boostActive: Number(serverMe.boostRemainingMs) > 0,
      mapPower: state.light === 'GREEN' ? state.mapPower : null,
      speedScale: state.light === 'RED' && serverMe.inCover ? 0.52 : 1
    });

    if (isPressingInput) {
      lp.history.push({ t: now, x: lp.x, y: lp.y, seq: appState.inputSeq });
      if (lp.history.length > 48) {
        lp.history.shift();
      }
    }
  }

  function buildPredictedRenderState(state) {
    const lp = appState.localPred;
    if (!lp.initialized || !state || !Array.isArray(state.players)) return state;
    const players = state.players.map((p) => {
      if (p.id !== appState.myId || p.finishedAt != null) return p;
      return {
        ...p,
        x: lp.x,
        y: lp.y,
        walking: lp.walking,
        terrainEffect: lp.terrainEffect,
        progres: lp.progres
      };
    });
    return { ...state, players };
  }

  function computeAndSendInput() {
    if (appState.screen !== 'game') return;
    const { dx, dy } = getActiveInputVector();

    if (
      Math.abs(dx - appState.lastSentInput.dx) > 0.01 ||
      Math.abs(dy - appState.lastSentInput.dy) > 0.01
    ) {
      appState.inputSeq += 1;
      appState.lastInputChangedAt = performance.now();
      appState.lastSentInput = { dx, dy };
      socket.emit('player:input', { dx, dy, seq: appState.inputSeq });

      const isStopping = Math.hypot(dx, dy) <= 0.05;
      if (
        isStopping &&
        appState.gameState &&
        appState.gameState.state === 'PLAYING'
      ) {
        // Vigilància de l'ack: si el "stop" no arriba, el servidor podria seguir movent el jugador.
        appState.stopAckSeq = appState.inputSeq;
        appState.stopAckSentAt = performance.now();
      } else {
        appState.stopAckSeq = 0;
      }

      const lp = appState.localPred;
      if (
        lp.initialized &&
        appState.gameState &&
        appState.gameState.state === 'PLAYING'
      ) {
        if (isStopping && lp.terrainEffect !== 'slippery') {
          lp.vx = 0;
          lp.vy = 0;
          lp.walking = false;
        } else if (appState.gameState.light === 'GREEN') {
          const serverMe = appState.gameState.players.find((p) => p.id === appState.myId);
          if (serverMe && serverMe.finishedAt == null && Number(serverMe.stunnedRemainingMs) <= 0) {
            lp.walking = !isStopping || Math.hypot(lp.vx, lp.vy) > 18;
          }
        }
      }
    }
  }

  // Torna a enviar l'aturada fins que el servidor l'ackoregi (evita deriva per un paquet perdut).
  function ensureStopAcknowledged(now) {
    if (!appState.stopAckSeq || !appState.gameState || appState.gameState.state !== 'PLAYING') return;
    const me = appState.gameState.players.find((p) => p.id === appState.myId);
    if (me && (Number(me.stunnedRemainingMs) > 0 || me.finishedAt != null)) {
      appState.stopAckSeq = 0;
      return;
    }
    if (me && (me.lastInputSeq || 0) >= appState.stopAckSeq) {
      appState.stopAckSeq = 0;
      return;
    }
    if (now - appState.stopAckSentAt > 160) {
      appState.stopAckSentAt = now;
      socket.emit('player:input', { dx: 0, dy: 0, seq: appState.stopAckSeq });
    }
  }

  function resetAllInputs() {
    appState.stopAckSeq = 0;
    appState.keys = { up: false, down: false, left: false, right: false };
    appState.dpad = { up: false, down: false, left: false, right: false };
    els.touchDpad.querySelectorAll('.dpad-btn').forEach((b) => b.classList.remove('active'));

    const lp = appState.localPred;
    if (lp.initialized) {
      lp.vx = 0;
      lp.vy = 0;
      lp.walking = false;
      lp.corrX = 0;
      lp.corrY = 0;
      lp.history = [];
    }

    if (
      appState.lastSentInput.dx !== 0 ||
      appState.lastSentInput.dy !== 0 ||
      appState.screen === 'game'
    ) {
      appState.inputSeq += 1;
      appState.lastInputChangedAt = performance.now();
      appState.lastSentInput = { dx: 0, dy: 0 };
      socket.emit('player:input', { dx: 0, dy: 0, seq: appState.inputSeq });
    }
  }

  function bindInputEvents() {
    const keyMap = {
      ArrowUp: 'up',
      KeyW: 'up',
      ArrowDown: 'down',
      KeyS: 'down',
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right'
    };

    function triggerSlap() {
      if (appState.screen !== 'game') return;
      socket.emit('player:slap');
    }

    function triggerUseItem() {
      if (appState.screen !== 'game') return;
      socket.emit('player:use_item');
    }

    function triggerSabotage() {
      if (appState.screen !== 'game') return;
      socket.emit('player:sabotage');
    }

    window.addEventListener('keydown', (e) => {
      if (appState.screen !== 'game') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!els.tutorialModal.classList.contains('hidden')) return;
      const me =
        appState.gameState &&
        appState.gameState.players.find((p) => p.id === appState.myId);
      if (me && me.finishedAt != null && appState.gameState.state === 'PLAYING') {
        if ((e.code === 'ArrowLeft' || e.code === 'KeyA') && !e.repeat) {
          e.preventDefault();
          cycleSpectator(-1);
          return;
        }
        if ((e.code === 'ArrowRight' || e.code === 'KeyD') && !e.repeat) {
          e.preventDefault();
          cycleSpectator(1);
          return;
        }
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) triggerSlap();
        return;
      }
      if (e.code === 'KeyE') {
        e.preventDefault();
        if (!e.repeat) triggerUseItem();
        return;
      }
      const dir = keyMap[e.code];
      if (!dir) return;
      e.preventDefault();
      if (!appState.keys[dir]) {
        appState.keys[dir] = true;
        computeAndSendInput();
      }
    });

    if (els.btnSpecPrev) {
      els.btnSpecPrev.addEventListener('click', () => cycleSpectator(-1));
    }
    if (els.btnSpecNext) {
      els.btnSpecNext.addEventListener('click', () => cycleSpectator(1));
    }
    if (els.btnSpecMe) {
      els.btnSpecMe.addEventListener('click', () => {
        appState.spectatePlayerId = appState.myId;
        appState.spectatorAutoPicked = true;
        if (appState.gameState) updateGameHUD(appState.gameState);
      });
    }

    if (els.btnSlap) {
      els.btnSlap.addEventListener('click', (e) => {
        e.preventDefault();
        triggerSlap();
      });
    }

    if (els.btnUseItem) {
      els.btnUseItem.addEventListener('click', (e) => {
        e.preventDefault();
        triggerUseItem();
      });
    }

    if (els.btnSabotage) {
      els.btnSabotage.addEventListener('click', (e) => {
        e.preventDefault();
        triggerSabotage();
      });
    }

    window.addEventListener('keyup', (e) => {
      const dir = keyMap[e.code];
      if (!dir) return;
      if (appState.keys[dir]) {
        appState.keys[dir] = false;
        computeAndSendInput();
      }
    });

    window.addEventListener('blur', resetAllInputs);
    window.addEventListener('pagehide', resetAllInputs);
    window.addEventListener('contextmenu', resetAllInputs);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) resetAllInputs();
    });

    // Touch / pointer D-pad with pointer capture so buttons never stick
    els.touchDpad.querySelectorAll('[data-dir]').forEach((btn) => {
      const dir = btn.dataset.dir;
      const press = (e) => {
        e.preventDefault();
        if (typeof btn.setPointerCapture === 'function') {
          try {
            btn.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic pointer events without active pointerId
          }
        }
        appState.dpad[dir] = true;
        btn.classList.add('active');
        computeAndSendInput();
      };
      const release = (e) => {
        e.preventDefault();
        if (appState.dpad[dir]) {
          appState.dpad[dir] = false;
          btn.classList.remove('active');
          computeAndSendInput();
        }
      };

      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    });

    els.btnToggleDpad.addEventListener('click', () => {
      appState.dpadVisible = !appState.dpadVisible;
      els.touchDpad.classList.toggle('hidden', !appState.dpadVisible);
      if (els.dockControlsCard) {
        els.dockControlsCard.classList.toggle('hidden', !appState.dpadVisible);
      }
    });
  }

  function bindUIEvents() {
    els.btnCreateRoom.addEventListener('click', () => {
      showHomeError('');
      socket.emit('room:create', getPlayerPayload(), (res) => {
        if (!res || !res.ok) {
          showHomeError(res?.error || 'No s’ha pogut crear la sala.');
          return;
        }
        appState.myId = res.playerId;
        renderLobby(res.room);
        showScreen('lobby');
      });
    });

    els.btnJoinRoom.addEventListener('click', () => {
      showHomeError('');
      const code = els.inputRoomCode.value.trim().toUpperCase();
      if (!code) {
        showHomeError('Introdueix un codi de sala per unir-te.');
        return;
      }
      socket.emit('room:join', { ...getPlayerPayload(), code }, (res) => {
        if (!res || !res.ok) {
          showHomeError(res?.error || 'No s’ha pogut unir a la sala.');
          return;
        }
        appState.myId = res.playerId;
        renderLobby(res.room);
        showScreen('lobby');
      });
    });

    els.inputRoomCode.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') els.btnJoinRoom.click();
    });

    els.btnCopyCode.addEventListener('click', async () => {
      if (!appState.roomCode) return;
      try {
        await navigator.clipboard.writeText(appState.roomCode);
        els.btnCopyCode.textContent = '✓ Copiat!';
        setTimeout(() => {
          els.btnCopyCode.textContent = '📋 Copiar';
        }, 1500);
      } catch {
        // Ignore clipboard errors
      }
    });

    function leaveCurrentRoom() {
      resetAllInputs();
      resetLocalPrediction();
      socket.emit('room:leave');
      appState.roomCode = null;
      appState.partidaId = null;
      appState.lobby = null;
      appState.layout = null;
      appState.gameState = null;
      appState.isMaster = false;
      appState.lastCountdownSec = null;
      appState.spectatePlayerId = null;
      appState.spectatorAutoPicked = false;
      els.spectatorBar.classList.add('hidden');
      els.powerBanner.classList.add('hidden');
      els.hudTimer.textContent = '00:00';
      els.hudTimer.classList.remove('urgent');
      els.hudProgress.textContent = '0%';
      els.hudFaults.textContent = '0';
      els.statusBanner.classList.remove('light-red', 'light-warning');
      els.statusBanner.classList.add('light-green');
      els.countdownOverlay.classList.add('hidden');
      els.warningBanner.classList.add('hidden');
      els.powerBanner.classList.add('hidden');
      els.gameToast.classList.add('hidden');
      showScreen('home');
    }

    els.btnLeaveLobby.addEventListener('click', leaveCurrentRoom);
    els.btnLeaveGame.addEventListener('click', leaveCurrentRoom);

    els.btnStartMatch.addEventListener('click', () => {
      socket.emit('room:start');
    });

    els.btnBotsOn.addEventListener('click', () => {
      if (!appState.isMaster) return;
      socket.emit('room:set_bots', { completarBots: true });
    });

    els.btnBotsOff.addEventListener('click', () => {
      if (!appState.isMaster) return;
      socket.emit('room:set_bots', { completarBots: false });
    });

    els.btnPlayAgain.addEventListener('click', () => {
      socket.emit('room:start');
    });

    els.btnBackLobby.addEventListener('click', () => {
      socket.emit('room:back_to_lobby');
    });

    els.btnExitHome.addEventListener('click', leaveCurrentRoom);

    // Tutorial modal
    const closeTutorial = () => els.tutorialModal.classList.add('hidden');
    els.btnTutorial.addEventListener('click', () => {
      resetAllInputs();
      els.tutorialModal.classList.remove('hidden');
    });
    els.btnCloseTutorial.addEventListener('click', closeTutorial);
    els.btnTutorialOk.addEventListener('click', closeTutorial);
    els.tutorialModal.addEventListener('click', (e) => {
      if (e.target === els.tutorialModal) closeTutorial();
    });

    // Global sound toggle
    els.btnSoundGlobal.addEventListener('click', () => {
      const on = audio.toggle();
      els.btnSoundGlobal.textContent = on ? '🔊' : '🔇';
    });
  }

  function bindSocketEvents() {
    socket.on('connect', () => {
      appState.myId = socket.id;
    });

    socket.on('room:lobby_update', (lobby) => {
      renderLobby(lobby);
    });

    socket.on('room:back_to_lobby', (lobby) => {
      resetAllInputs();
      resetLocalPrediction();
      appState.partidaId = null;
      appState.gameState = null;
      appState.spectatePlayerId = null;
      appState.spectatorAutoPicked = false;
      els.spectatorBar.classList.add('hidden');
      els.powerBanner.classList.add('hidden');
      els.hudTimer.textContent = '00:00';
      els.hudTimer.classList.remove('urgent');
      renderLobby(lobby);
      showScreen('lobby');
    });

    socket.on('game:started', (payload) => {
      resetAllInputs();
      resetLocalPrediction();
      renderer.resetForNewMatch();
      appState.roomCode = payload.salaCodi;
      appState.partidaId = payload.partidaId;
      appState.layout = payload.layout;
      appState.gameState = payload.state;
      reconcileLocalPrediction(payload.state);
      appState.lastLight = payload.state.light;
      appState.lastCountdownSec = null;
      appState.spectatePlayerId = null;
      appState.spectatorAutoPicked = false;
      els.spectatorBar.classList.add('hidden');
      els.powerBanner.classList.add('hidden');
      els.hudTimer.textContent = formatClock(payload.state.remainingMs || 0);
      els.hudTimer.classList.remove('urgent');
      showScreen('game');
      updateGameHUD(payload.state);
    });

    socket.on('game:slap', (info) => {
      if (appState.screen !== 'game') return;
      renderer.triggerSlapEffect(info.x, info.y, info.hit);
      if (info.attackerId === appState.myId || info.targetId === appState.myId || info.hit) {
        audio.playSlap(info.hit);
      }
      if (info.hit) {
        if (info.targetId === appState.myId) {
          showGameToast(`💫 ${info.attackerNom} t'ha clavat una colleja! Noquejat 2 s!`);
        } else {
          showGameToast(`👋 ${info.attackerNom} ha noquejat ${info.targetNom} (2 s)!`);
        }
      }
    });

    socket.on('game:player_finished', (info) => {
      if (appState.screen !== 'game') return;
      if (info.playerId === appState.myId) {
        audio.playGoal();
        showGameToast(`🏁 Has arribat a la meta (#${info.finishOrder})!`);
      } else {
        showGameToast(`🏁 ${info.nom} ha creuat la meta (#${info.finishOrder})!`);
      }
    });

    socket.on('game:red_warning', () => {
      if (appState.screen !== 'game') return;
      audio.playWarning();
    });

    socket.on('game:light_changed', ({ light }) => {
      if (appState.screen !== 'game') return;
      appState.lastLight = light;
      if (light === 'RED') {
        audio.playRed();
      } else {
        audio.playGreen();
      }
    });

    socket.on('game:player_caught', (info) => {
      if (appState.screen !== 'game') return;
      if (appState.gameState) {
        const victim = appState.gameState.players.find((p) => p.id === info.playerId);
        if (victim) renderer.triggerCaughtLaser(victim);
      }
      if (info.playerId === appState.myId) {
        audio.playCaught();
        showGameToast(`⚡ T'han enxampat! Falta #${info.faltes} — Tornes a l'inici!`);
      } else {
        showGameToast(`👀 ${info.nom} (#${info.dorsal}) enxampat en vermell!`);
      }
    });

    socket.on('game:map_power', (info) => {
      if (appState.screen !== 'game') return;
      audio.playPower();
      showGameToast(`${info.nom} ${info.descripcio}`);
    });

    socket.on('game:item_picked', (info) => {
      if (appState.screen !== 'game') return;
      if (info.playerId === appState.myId) {
        const itemDef = MYSTERY_ITEMS[info.item];
        audio.playPickup();
        showGameToast(`🎁 Has recollit: ${itemDef ? `${itemDef.icon} ${itemDef.nom}` : info.item} (Tecla E)!`);
      }
    });

    socket.on('game:item_used', (info) => {
      if (appState.screen !== 'game') return;
      const itemDef = MYSTERY_ITEMS[info.item];
      if (info.playerId === appState.myId) {
        audio.playItem();
        showGameToast(`${itemDef ? itemDef.icon : '✨'} Has activat ${itemDef ? itemDef.nom : info.item}!`);
      } else {
        showGameToast(`${itemDef ? itemDef.icon : '✨'} ${info.nom} ha usat ${itemDef ? itemDef.nom : info.item}!`);
      }
    });

    socket.on('game:sabotage', (info) => {
      if (appState.screen !== 'game') return;
      audio.playSabotage();
      showGameToast(`💣 ${info.attackerNom} ha sabotejat el líder ${info.targetNom} amb gel!`);
    });

    socket.on('game:state', (state) => {
      if (!appState.roomCode || state.salaCodi !== appState.roomCode) return;
      if (appState.partidaId && state.partidaId !== appState.partidaId) return;
      appState.gameState = state;
      reconcileLocalPrediction(state);
      if (appState.screen === 'game') {
        updateGameHUD(state);
      }
    });

    socket.on('game:finished', (result) => {
      if (!appState.roomCode || result.salaCodi !== appState.roomCode) return;
      if (appState.partidaId && result.partidaId !== appState.partidaId) return;
      resetAllInputs();
      audio.playVictory();
      showPodium(result);
    });
  }

  function drawHomePreviewBackdrop(ctx, w, h, now) {
    const cx = w / 2;
    const fy = h * 0.81;

    // Spotlight cone
    const cone = ctx.createRadialGradient(cx, fy - 52, 8, cx, fy - 42, w * 0.56);
    cone.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
    cone.addColorStop(0.6, 'rgba(236, 72, 153, 0.12)');
    cone.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = cone;
    ctx.fillRect(0, 0, w, h);

    // Animated stage floor rings
    const pulse = 1 + Math.sin(now * 0.004) * 0.05;
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, fy, 46 * pulse, 14 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(236, 72, 153, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -now * 0.025;
    ctx.beginPath();
    ctx.ellipse(cx, fy, 58, 18, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Floating sparks
    for (let i = 0; i < 6; i++) {
      const px = cx + Math.sin(now * 0.0018 + i * 1.3) * 52;
      const py = ((h - ((now * 0.03 + i * 32) % h)) + h) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(52, 211, 153, 0.55)' : 'rgba(244, 114, 182, 0.55)';
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function startRenderLoop() {
    let lastThumbAnim = 0;
    let lastLoopNow = performance.now();
    function loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastLoopNow) / 1000));
      lastLoopNow = now;
      if (appState.screen === 'home') {
        const ctx = els.previewCanvas.getContext('2d');
        ctx.clearRect(0, 0, els.previewCanvas.width, els.previewCanvas.height);
        drawHomePreviewBackdrop(ctx, els.previewCanvas.width, els.previewCanvas.height, now);
        drawCharacter(
          ctx,
          els.previewCanvas.width / 2,
          els.previewCanvas.height * 0.72,
          {
            nom: els.inputNickname.value.trim() || 'Tu',
            personatge: appState.character,
            walking: true
          },
          { scale: 2.05, showLabel: false, time: now }
        );

        // Animate the 8 map guardian thumbnails in a smooth wave (~20fps)
        if (now - lastThumbAnim > 50) {
          lastThumbAnim = now;
          for (const item of homeGuardianThumbs) {
            const tctx = item.canvas.getContext('2d');
            const sz = item.canvas.width;
            tctx.clearRect(0, 0, sz, sz);
            const wave = Math.sin(now * 0.0016 - item.idx * 0.65);
            const turn = wave > 0.2 ? 1 : wave < -0.2 ? 0 : (wave + 0.2) / 0.4;
            drawGuardian(tctx, sz / 2, sz * 0.74, item.vigilantId, turn, sz / 96, now);
          }
        }
      } else if (appState.screen === 'game' && appState.gameState && appState.layout) {
        ensureStopAcknowledged(now);
        stepLocalPrediction(dt, now);
        const renderState = buildPredictedRenderState(appState.gameState);
        if (
          appState.localPred.initialized &&
          appState.gameState.state === 'PLAYING'
        ) {
          const serverMe = appState.gameState.players.find((p) => p.id === appState.myId);
          if (serverMe && serverMe.finishedAt == null) {
            els.hudProgress.textContent = `${appState.localPred.progres}%`;
          }
        }
        renderer.render(
          renderState,
          appState.layout,
          appState.myId,
          now,
          appState.spectatePlayerId
        );
        if (window.innerWidth >= 960 && els.guardianCamCanvas) {
          renderer.renderGuardianCam(els.guardianCamCanvas, renderState, appState.layout, now);
        }
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  function startFooterRotation() {
    let idx = 0;
    els.footerSlogan.textContent = FOOTER_SLOGANS[0];
    setInterval(() => {
      idx = (idx + 1) % FOOTER_SLOGANS.length;
      els.footerSlogan.textContent = FOOTER_SLOGANS[idx];
    }, 5500);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  initCustomizerControls();
  renderHomeMapsStrip();
  bindInputEvents();
  bindUIEvents();
  bindSocketEvents();
  showScreen('home');
  startRenderLoop();
  startFooterRotation();
})();

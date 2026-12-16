const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { io: createClient } = require('socket.io-client');

const { MAPS, MAP_POWERS, DIFFICULTIES, GAME_CONFIG, stepRunnerPhysics } = require('../shared/maps');
const { generateMapLayout, isLayoutPathable } = require('../server/mapGenerator');
const { createAppServer } = require('../server/index');

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout waiting for ${event}`));
    }, timeoutMs);

    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      }
    }
    socket.on(event, handler);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, resolve);
  });
}

test('8 thematic maps and guaranteed pathable random layouts', () => {
  assert.equal(MAPS.length, 8);
  const expectedIds = [
    'futbol',
    'politica',
    'anime',
    'youtube',
    'calamar',
    'nadal',
    'stranger',
    'esports_ia'
  ];
  assert.deepEqual(
    MAPS.map((m) => m.id),
    expectedIds
  );

  assert.deepEqual(Object.keys(DIFFICULTIES), ['facil', 'mitja', 'pro']);
  assert.equal(DIFFICULTIES.facil.matchDurationMs, 240000);
  assert.equal(DIFFICULTIES.mitja.matchDurationMs, 150000);
  assert.equal(DIFFICULTIES.pro.matchDurationMs, 60000);
  assert.equal(GAME_CONFIG.SLAP_STUN_MS, 2000);
  assert.equal(GAME_CONFIG.SLAP_COOLDOWN_MS, 10000);

  for (const map of MAPS) {
    for (const diffId of ['facil', 'mitja', 'pro']) {
      const layout = generateMapLayout(map.id, diffId);
      assert.equal(layout.mapId, map.id);
      assert.equal(layout.dificultat, diffId);
      assert.ok(
        layout.obstacles.length >= DIFFICULTIES[diffId].minObstacles,
        `${map.id} (${diffId}) should have >= ${DIFFICULTIES[diffId].minObstacles} obstacles`
      );
      assert.equal(
        isLayoutPathable(layout.obstacles),
        true,
        `${map.id} (${diffId}) layout must be pathable`
      );
      assert.ok(Array.isArray(layout.zones) && layout.zones.length >= 4);
      assert.ok(layout.zones.some((z) => z.type === 'slippery'));
      assert.ok(layout.zones.some((z) => z.type === 'sticky'));
      assert.ok(
        Array.isArray(layout.mysteryBoxes) &&
          layout.mysteryBoxes.length >= 2 &&
          layout.mysteryBoxes.length <= 3,
        `${map.id} (${diffId}) should spawn 2-3 mystery boxes`
      );
      assert.ok(MAP_POWERS[map.id], `${map.id} should define a unique map power`);
    }
  }
});

test('HTML includes Camina o Aparta, Tutorial, difficulty selector, bots toggle, exit button, and excludes tech-stack footer text', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.ok(html.includes('Camina o Aparta'));
  assert.ok(html.includes('Tutorial'));
  assert.ok(html.includes('lobby-difficulty-group'));
  assert.ok(html.includes('btn-bots-on'));
  assert.ok(html.includes('btn-bots-off'));
  assert.ok(html.includes('lobby-bots-list'));
  assert.ok(html.includes('btn-slap'));
  assert.ok(html.includes('btn-leave-game'));
  assert.ok(html.includes('spectator-bar'));
  assert.ok(html.includes('btn-spec-prev'));
  assert.ok(html.includes('btn-spec-next'));
  assert.ok(html.includes('btn-spec-me'));
  assert.ok(html.includes('btn-sabotage'));
  assert.ok(html.includes('btn-use-item'));
  assert.ok(html.includes('power-banner'));
  assert.ok(!html.includes('Fet amb Node.js'));
  assert.ok(!html.includes('Servidor autoritatiu'));
});

test('Multiplayer flow: lobby, master map select, Green/Red validation, and REST result endpoint', async () => {
  const { server, io, roomManager } = createAppServer({ persistResults: false });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const client1 = createClient(baseUrl, { transports: ['websocket'] });
  const client2 = createClient(baseUrl, { transports: ['websocket'] });

  try {
    await Promise.all([
      waitForEvent(client1, 'connect'),
      waitForEvent(client2, 'connect')
    ]);

    // 1. Create room as master
    const created = await emitAck(client1, 'room:create', {
      nom: 'Joan',
      personatge: { suitColor: 'verd', dorsal: '042', hairStyle: 'punxes', accessory: 'gorra' }
    });
    assert.equal(created.ok, true);
    assert.equal(created.room.players.length, 1);
    assert.equal(created.room.players[0].isMaster, true);
    assert.equal(created.room.players[0].personatge.dorsal, '042');
    const code = created.room.code;

    // 2. Join room as second player
    const joined = await emitAck(client2, 'room:join', {
      code,
      nom: 'Marta',
      personatge: { suitColor: 'rosa', dorsal: '108', hairStyle: 'cua', accessory: 'ulleres' }
    });
    assert.equal(joined.ok, true);
    assert.equal(joined.room.players.length, 2);
    assert.equal(joined.room.players[1].isMaster, false);

    // 3. Non-master cannot select map or difficulty; master can
    const nonMasterSelect = await emitAck(client2, 'room:select_map', { mapId: 'nadal' });
    assert.equal(nonMasterSelect.ok, false);
    const nonMasterDiff = await emitAck(client2, 'room:select_difficulty', { dificultat: 'pro' });
    assert.equal(nonMasterDiff.ok, false);

    const lobbyUpdatedPromise = waitForEvent(
      client2,
      'room:lobby_update',
      (lobby) => lobby.mapId === 'stranger'
    );
    const masterSelect = await emitAck(client1, 'room:select_map', { mapId: 'stranger' });
    assert.equal(masterSelect.ok, true);
    await lobbyUpdatedPromise;

    const diffUpdatedPromise = waitForEvent(
      client2,
      'room:lobby_update',
      (lobby) => lobby.dificultat === 'pro'
    );
    const masterDiff = await emitAck(client1, 'room:select_difficulty', { dificultat: 'pro' });
    assert.equal(masterDiff.ok, true);
    await diffUpdatedPromise;

    // 4. Start match & fast-forward countdown for deterministic test speed
    const startedPromise = waitForEvent(client1, 'game:started');
    const startRes = await emitAck(client1, 'room:start', {});
    assert.equal(startRes.ok, true);
    const started = await startedPromise;
    assert.equal(started.mapId, 'stranger');
    assert.equal(started.dificultat, 'pro');

    const room = roomManager.rooms.get(code);
    // Speed up countdown to enter PLAYING immediately
    room.countdownEndsAt = Date.now() - 10;
    room.startedAt = room.countdownEndsAt;
    room.lightChangedAt = room.countdownEndsAt;
    room.nextSwitchAt = Date.now() + 5000;

    await waitForEvent(client1, 'game:state', (s) => s.state === 'PLAYING' && s.light === 'GREEN');

    // Clear obstacles in test room to verify straight movement + red violation cleanly
    room.layout.obstacles = [];

    // Move upward during GREEN (still inside safe start zone y >= START_LINE_Y)
    const p1Before = room.players.get(client1.id).y;
    client1.emit('player:input', { dx: 0, dy: -1 });
    await new Promise((r) => setTimeout(r, 240));
    client1.emit('player:input', { dx: 0, dy: 0 });
    await new Promise((r) => setTimeout(r, 80));
    const p1AfterGreen = room.players.get(client1.id).y;
    assert.ok(p1AfterGreen < p1Before, 'Player should advance upward during GREEN');
    assert.ok(p1AfterGreen >= GAME_CONFIG.START_LINE_Y, 'Player still behind start line safe zone');

    // Safe zone check: moving on RED before crossing START_LINE_Y must NOT catch the player
    room.light = 'RED';
    room.lightChangedAt = Date.now();
    room.nextSwitchAt = Date.now() + 5000;
    for (const p of room.players.values()) {
      p.wasStoppedOnRed = true;
    }
    client1.emit('player:input', { dx: 0, dy: -1 });
    await new Promise((r) => setTimeout(r, 120));
    client1.emit('player:input', { dx: 0, dy: 0 });
    assert.equal(room.players.get(client1.id).faltes, 0, 'Safe start zone must protect against faults');

    // Verify pre-turn warning before GREEN switches to RED
    room.light = 'GREEN';
    room.warningRed = false;
    room.warningSent = false;
    room.lightChangedAt = Date.now();
    room.nextSwitchAt = Date.now() + 650; // within Pro warningMs (850ms)

    const warningPromise = waitForEvent(client1, 'game:red_warning');
    const warnStatePromise = waitForEvent(
      client1,
      'game:state',
      (s) => s.warningRed === true && s.warningRemainingMs > 0 && s.light === 'GREEN'
    );
    const [warnEvt, warnState] = await Promise.all([warningPromise, warnStatePromise]);
    assert.ok(warnEvt.remainingMs >= 0);
    assert.equal(warnState.warningRed, true);
    assert.ok(warnState.warningRemainingMs > 0);

    // Wait for automatic flip to RED, then test violation past START_LINE_Y
    await waitForEvent(client1, 'game:light_changed', (e) => e.light === 'RED');
    room.nextSwitchAt = Date.now() + 5000;
    room.players.get(client1.id).y = GAME_CONFIG.START_LINE_Y - 40;

    // Attempt to move during RED past start line -> must catch, add fault, and return to spawnY
    const caughtPromise = waitForEvent(
      client1,
      'game:player_caught',
      (evt) => evt.playerId === client1.id
    );
    client1.emit('player:input', { dx: 0, dy: -1 });
    const caughtEvt = await caughtPromise;
    assert.equal(caughtEvt.faltes, 1);
    assert.equal(room.players.get(client1.id).y, room.players.get(client1.id).spawnY);

    // Test "colleja" (player:slap): 2s stun + 10s cooldown
    room.light = 'GREEN';
    room.lightChangedAt = Date.now();
    room.nextSwitchAt = Date.now() + 8000;
    const p1Obj = room.players.get(client1.id);
    const p2Obj = room.players.get(client2.id);
    p1Obj.x = 400;
    p1Obj.y = 900;
    p2Obj.x = 430;
    p2Obj.y = 900;

    const slapEvtPromise = waitForEvent(client2, 'game:slap', (e) => e.hit === true);
    const slapRes = await emitAck(client1, 'player:slap', {});
    assert.equal(slapRes.ok, true);
    assert.equal(slapRes.hit, true);
    const slapEvt = await slapEvtPromise;
    assert.equal(slapEvt.targetId, client2.id);
    assert.equal(slapEvt.stunMs, 2000);

    // Cooldown prevents immediate second slap
    const secondSlapRes = await emitAck(client1, 'player:slap', {});
    assert.equal(secondSlapRes.ok, false);
    assert.ok(secondSlapRes.cooldownRemainingMs > 5000);

    // Stunned player cannot move during GREEN
    const p2StunnedY = p2Obj.y;
    client2.emit('player:input', { dx: 0, dy: -1 });
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(p2Obj.y, p2StunnedY, 'Stunned player must not move');

    // Clear stun & move player2 across finish line -> qualifies, match does NOT end yet!
    p2Obj.stunnedUntil = 0;
    p2Obj.y = GAME_CONFIG.FINISH_LINE_Y + 5;
    const qualifiedPromise = waitForEvent(
      client1,
      'game:player_finished',
      (e) => e.playerId === client2.id
    );
    client2.emit('player:input', { dx: 0, dy: -1 });
    const qualifiedEvt = await qualifiedPromise;
    assert.equal(qualifiedEvt.finishOrder, 1);
    assert.equal(room.state, 'PLAYING', 'Reaching meta must not end match before timer');

    // Expire timer -> match ends, finishers win, non-finishers lose
    const finishedPromise = waitForEvent(client1, 'game:finished');
    room.matchEndsAt = Date.now() - 10;
    const finished = await finishedPromise;
    assert.equal(finished.guanyador.nom, 'Marta');
    assert.equal(finished.guanyadors.length, 1);
    assert.equal(finished.ranquing.length, 2);
    assert.equal(finished.ranquing[0].estat, 'GUANYA');
    assert.equal(finished.ranquing[1].estat, 'PERD');

    // 5. Query REST endpoint GET /api/partides/:id/resultat
    const apiRes = await fetch(`${baseUrl}/api/partides/${finished.partidaId}/resultat`);
    assert.equal(apiRes.status, 200);
    const json = await apiRes.json();
    assert.equal(json.guanyador.nom, 'Marta');
    assert.equal(json.dificultat, 'pro');
    assert.equal(json.ranquing.find((r) => r.nom === 'Joan').faltes, 1);
    assert.equal(json.ranquing.find((r) => r.nom === 'Joan').estat, 'PERD');
    assert.ok(typeof json.tempsTotalMs === 'number');

    // Also test lookup by room code
    const apiByCode = await fetch(`${baseUrl}/api/partides/${code}/resultat`);
    assert.equal(apiByCode.status, 200);

    // 6. Test leaving room cleanly via room:leave and starting a fresh room with timer at 0
    const leaveRes = await emitAck(client1, 'room:leave', {});
    assert.equal(leaveRes.ok, true);
    assert.equal(room.players.has(client1.id), false);
    assert.equal(room.masterId, client2.id);

    const newRoomRes = await emitAck(client1, 'room:create', { nom: 'JoanNou' });
    assert.equal(newRoomRes.ok, true);
    const newStartedPromise = waitForEvent(client1, 'game:started');
    await emitAck(client1, 'room:start', {});
    const newStarted = await newStartedPromise;
    assert.equal(newStarted.state.elapsedMs, 0, 'New match timer must reset to 0');
    const newRoom = roomManager.rooms.get(newRoomRes.room.code);
    newRoom.countdownEndsAt = Date.now() - 10;
    const newPlayState = await waitForEvent(
      client1,
      'game:state',
      (s) => s.salaCodi === newRoomRes.room.code && s.state === 'PLAYING'
    );
    assert.ok(newPlayState.elapsedMs < 400, 'New match playing timer must start near 0ms');
    assert.equal(newPlayState.players.length, 1, 'No completar mode should only include human players');
  } finally {
    client1.disconnect();
    client2.disconnect();
    io.close();
    server.close();
  }
});

test('Completar amb bots: master toggle, bot Green/Red rules, and bots in REST result ranking', async () => {
  const { server, io, roomManager } = createAppServer({ persistResults: false });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const master = createClient(baseUrl, { transports: ['websocket'] });
  const guest = createClient(baseUrl, { transports: ['websocket'] });

  try {
    await Promise.all([waitForEvent(master, 'connect'), waitForEvent(guest, 'connect')]);

    const created = await emitAck(master, 'room:create', { nom: 'Master' });
    assert.equal(created.room.completarBots, false);
    const code = created.room.code;

    await emitAck(guest, 'room:join', { code, nom: 'Convidat' });

    // Non-master cannot toggle bots
    const guestAttempt = await emitAck(guest, 'room:set_bots', { completarBots: true });
    assert.equal(guestAttempt.ok, false);

    // Master enables bots -> bots appear immediately in lobby update with clean names (no tier labels/emojis)
    const lobbyBotUpdate = waitForEvent(guest, 'room:lobby_update', (l) => l.completarBots === true);
    const masterEnable = await emitAck(master, 'room:set_bots', { completarBots: true });
    assert.equal(masterEnable.ok, true);
    const lobbyWithBots = await lobbyBotUpdate;
    const lobbyBots = lobbyWithBots.players.filter((p) => p.isBot);
    assert.ok(lobbyBots.length >= 3, 'Lobby should immediately show random bots');
    assert.ok(
      lobbyBots.every((b) => !b.botTier && !b.nom.includes('🤖')),
      'Bots in lobby should have clean names without tier labels or bot emojis'
    );

    // Master disables bots -> bots removed immediately, then re-enables before start
    const lobbyOffPromise = waitForEvent(guest, 'room:lobby_update', (l) => l.completarBots === false);
    await emitAck(master, 'room:set_bots', { completarBots: false });
    const lobbyOff = await lobbyOffPromise;
    assert.equal(lobbyOff.players.filter((p) => p.isBot).length, 0);

    const lobbyOnAgain = waitForEvent(guest, 'room:lobby_update', (l) => l.completarBots === true);
    await emitAck(master, 'room:set_bots', { completarBots: true });
    await lobbyOnAgain;

    // Start match -> should include the bots
    const startedPromise = waitForEvent(master, 'game:started');
    await emitAck(master, 'room:start', {});
    const started = await startedPromise;
    const bots = started.state.players.filter((p) => p.isBot);
    assert.ok(bots.length >= 3 && started.state.players.length >= 5, 'Match should include random bots');

    const room = roomManager.rooms.get(code);
    room.layout.obstacles = [];
    room.countdownEndsAt = Date.now() - 10;
    await waitForEvent(master, 'game:state', (s) => s.state === 'PLAYING' && s.light === 'GREEN');

    // Let bots walk during GREEN
    const firstBot = Array.from(room.players.values()).find((p) => p.isBot);
    const botStartY = firstBot.y;
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(firstBot.y < botStartY, 'Bots should advance during GREEN');

    // Verify predictive obstacle avoidance steers around obstacles ahead
    room.layout.obstacles = [{ x: firstBot.x - 40, y: firstBot.y - 65, w: 80, h: 30 }];
    const avoidDir = roomManager._computeBotObstacleAvoidance(room, firstBot);
    assert.ok(avoidDir === -1 || avoidDir === 1, 'Bot should proactively steer around obstacle ahead');
    room.layout.obstacles = [];

    // Verify bots use competitive AI tuning (low slip chance and strong forward speed)
    const roomBots = Array.from(room.players.values()).filter((p) => p.isBot);
    assert.ok(
      roomBots.some((b) => b.botAI.speedFactor >= 0.88 && b.botAI.slipChance <= 0.035),
      'Competitive bots should have high pace and low slip rate'
    );

    // Force bot past start line and make it slip on RED -> must be caught by server rules
    firstBot.y = GAME_CONFIG.START_LINE_Y - 50;
    room.light = 'RED';
    room.lightChangedAt = Date.now() - 500;
    room.nextSwitchAt = Date.now() + 5000;
    firstBot.wasStoppedOnRed = true;
    firstBot.botAI.stopAtOffsetMs = 2000;

    const botCaughtPromise = waitForEvent(
      master,
      'game:player_caught',
      (evt) => evt.playerId === firstBot.id
    );
    const botCaughtEvt = await botCaughtPromise;
    assert.equal(botCaughtEvt.faltes, 1);
    assert.equal(firstBot.y, firstBot.spawnY);

    // Finish match by crossing finish line then expiring timer, check bots in ranking + REST endpoint
    room.light = 'GREEN';
    room.lightChangedAt = Date.now();
    room.nextSwitchAt = Date.now() + 8000;
    const masterPlayer = room.players.get(master.id);
    masterPlayer.y = GAME_CONFIG.FINISH_LINE_Y + 4;

    const masterQualPromise = waitForEvent(
      master,
      'game:player_finished',
      (e) => e.playerId === master.id
    );
    master.emit('player:input', { dx: 0, dy: -1 });
    await masterQualPromise;

    const finishedPromise = waitForEvent(master, 'game:finished');
    room.matchEndsAt = Date.now() - 10;
    const finished = await finishedPromise;
    assert.ok(finished.ranquing.length >= 5);
    assert.ok(finished.ranquing.some((r) => r.isBot === true));

    const apiRes = await fetch(`${baseUrl}/api/partides/${finished.partidaId}/resultat`);
    assert.equal(apiRes.status, 200);
    const json = await apiRes.json();
    assert.ok(json.ranquing.length >= 5);
    assert.ok(json.ranquing.some((r) => r.isBot === true));
  } finally {
    master.disconnect();
    guest.disconnect();
    io.close();
    server.close();
  }
});

test('Special terrain zones: sticky slows players and bots; slippery causes sliding & Red-light catches', async () => {
  const { server, io, roomManager } = createAppServer({ persistResults: false });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const master = createClient(baseUrl, { transports: ['websocket'] });
  try {
    await waitForEvent(master, 'connect');
    const created = await emitAck(master, 'room:create', {
      nom: 'Tester',
      dificultat: 'mitja',
      completarBots: true
    });
    const code = created.room.code;

    const startedPromise = waitForEvent(master, 'game:started');
    await emitAck(master, 'room:start', {});
    await startedPromise;

    const room = roomManager.rooms.get(code);
    room.layout.obstacles = [];
    room.countdownEndsAt = Date.now() - 10;
    await waitForEvent(master, 'game:state', (s) => s.state === 'PLAYING' && s.light === 'GREEN');

    // Keep GREEN active for deterministic zone testing
    room.nextSwitchAt = Date.now() + 15000;
    const human = room.players.get(master.id);
    const bot = Array.from(room.players.values()).find((p) => p.isBot);
    assert.ok(bot, 'Bot should exist in match');

    // 1. Sticky zone reduces both human and bot movement speed
    room.layout.zones = [
      { id: 'z_sticky_test', type: 'sticky', x: 50, y: 700, w: 860, h: 280 },
      { id: 'z_slip_test', type: 'slippery', x: 50, y: 320, w: 860, h: 320 }
    ];
    human.x = 240;
    human.y = 950;
    human.vx = 0;
    human.vy = 0;

    // Baseline normal speed measurement (human outside zones)
    human.y = 1150;
    master.emit('player:input', { dx: 0, dy: -1 });
    await new Promise((r) => setTimeout(r, 220));
    master.emit('player:input', { dx: 0, dy: 0 });
    const normalDelta = 1150 - human.y;

    // Sticky zone measurement
    human.x = 240;
    human.y = 950;
    human.vx = 0;
    human.vy = 0;
    master.emit('player:input', { dx: 0, dy: -1 });
    await new Promise((r) => setTimeout(r, 220));
    master.emit('player:input', { dx: 0, dy: 0 });
    const stickyDelta = 950 - human.y;
    assert.equal(human.terrainEffect, 'sticky');
    assert.ok(
      stickyDelta > 2 && stickyDelta < normalDelta * 0.65,
      `Sticky delta (${stickyDelta}) should be noticeably slower than normal (${normalDelta})`
    );

    // Bot inside sticky zone should also report sticky terrainEffect & slowed pace
    bot.x = 520;
    bot.y = 940;
    bot.vx = 0;
    bot.vy = 0;
    bot.botAI.pauseUntil = 0;
    bot.botAI.pauseChance = 0;
    await new Promise((r) => setTimeout(r, 140));
    assert.equal(bot.terrainEffect, 'sticky');

    // 2. Slippery zone: causes residual slide when releasing input and gets caught if sliding fast into RED
    human.x = 240;
    human.y = 580;
    human.vx = 0;
    human.vy = 0;
    human.faltes = 0;
    human.caughtUntil = 0;

    master.emit('player:input', { dx: 0, dy: -1 });
    await new Promise((r) => setTimeout(r, 320));
    assert.equal(human.terrainEffect, 'slippery');
    master.emit('player:input', { dx: 0, dy: 0 });
    const yAtRelease = human.y;
    await new Promise((r) => setTimeout(r, 140));
    assert.ok(human.y < yAtRelease - 2, 'Player should continue sliding briefly after releasing input on slippery zone');

    // Now build speed on slippery zone and trigger RED while sliding -> caught after grace!
    human.x = 240;
    human.y = 580;
    human.vx = 0;
    human.vy = -114;
    human.input = { dx: 0, dy: 0 };
    human.terrainEffect = 'slippery';
    human.wasStoppedOnRed = false;
    room.light = 'RED';
    room.lightChangedAt = Date.now();
    room.nextSwitchAt = Date.now() + 5000;

    const slipCaughtPromise = waitForEvent(
      master,
      'game:player_caught',
      (evt) => evt.playerId === human.id
    );
    const caughtEvt = await slipCaughtPromise;
    assert.equal(caughtEvt.faltes, 1);
    assert.equal(human.y, human.spawnY);
  } finally {
    master.disconnect();
    io.close();
    server.close();
  }
});

test('Shared prediction physics matches server movement and echoes input sequence numbers', async () => {
  const layout = {
    obstacles: [{ x: 440, y: 900, w: 80, h: 40 }],
    zones: []
  };
  const diffCfg = DIFFICULTIES.mitja;
  const pred = { x: 480, y: 1000, vx: 0, vy: 0, walking: false, terrainEffect: null, progres: 0 };

  // Stepping forward moves immediately and stops cleanly against obstacle edge
  for (let i = 0; i < 20; i++) {
    stepRunnerPhysics(pred, 0, -1, 0.04, layout, diffCfg, true);
  }
  assert.ok(pred.y >= 940 + GAME_CONFIG.PLAYER_RADIUS - 0.01);
  assert.equal(pred.walking, true);

  // Server echoes seq as lastInputSeq in game:state
  const { server, io, roomManager } = createAppServer({ persistResults: false });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const client = createClient(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
  try {
    await waitForEvent(client, 'connect');
    const created = await emitAck(client, 'room:create', { nom: 'PredUser' });
    const startedPromise = waitForEvent(client, 'game:started');
    await emitAck(client, 'room:start', {});
    await startedPromise;

    const room = roomManager.rooms.get(created.room.code);
    room.countdownEndsAt = Date.now() - 10;
    await waitForEvent(client, 'game:state', (s) => s.state === 'PLAYING');

    const ackStatePromise = waitForEvent(
      client,
      'game:state',
      (s) => s.players.some((p) => p.id === client.id && p.lastInputSeq === 7)
    );
    client.emit('player:input', { dx: 0, dy: -1, seq: 7 });
    const ackState = await ackStatePromise;
    const me = ackState.players.find((p) => p.id === client.id);
    assert.equal(me.lastInputSeq, 7);
    assert.equal(typeof me.vx, 'number');
    assert.equal(typeof me.vy, 'number');

    // Releasing keys on normal ground stops velocity immediately without lingering drift
    const stopPromise = waitForEvent(
      client,
      'game:state',
      (s) => s.players.some((p) => p.id === client.id && p.lastInputSeq === 8 && !p.walking)
    );
    client.emit('player:input', { dx: 0, dy: 0, seq: 8 });
    const stopState = await stopPromise;
    const stoppedMe = stopState.players.find((p) => p.id === client.id);
    assert.equal(stoppedMe.vx, 0);
    assert.equal(stoppedMe.vy, 0);
    assert.equal(stoppedMe.walking, false);
    const yAtStop = room.players.get(client.id).y;
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(room.players.get(client.id).y, yAtStop);
  } finally {
    client.disconnect();
    io.close();
    server.close();
  }
});

test('Map powers, mystery boxes (E items), real obstacle cover in RED, and spectator sabotage', async () => {
  // Verify shared control-inversion and wind map power physics
  const layoutSimple = { obstacles: [], zones: [] };
  const invRunner = { x: 480, y: 800, vx: 0, vy: 0, walking: false, terrainEffect: null, progres: 0 };
  stepRunnerPhysics(invRunner, 0, -1, 0.1, layoutSimple, DIFFICULTIES.mitja, true, {
    mapPower: { invertControls: true }
  });
  assert.ok(invRunner.y > 800, 'Inverted controls should move runner downward when pressing up');

  const windRunner = { x: 480, y: 800, vx: 0, vy: 0, walking: false, terrainEffect: null, progres: 0 };
  stepRunnerPhysics(windRunner, 0, 0, 0.2, layoutSimple, DIFFICULTIES.mitja, true, {
    mapPower: { windX: 65, windY: 20 }
  });
  assert.ok(windRunner.x > 485 && windRunner.y > 801, 'Wind power should push runner laterally');

  const { server, io, roomManager } = createAppServer({ persistResults: false });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const finisher = createClient(baseUrl, { transports: ['websocket'] });
  const runner = createClient(baseUrl, { transports: ['websocket'] });
  try {
    await Promise.all([waitForEvent(finisher, 'connect'), waitForEvent(runner, 'connect')]);
    const created = await emitAck(finisher, 'room:create', { nom: 'LiderMeta', mapId: 'anime' });
    const code = created.room.code;
    await emitAck(runner, 'room:join', { code, nom: 'Corredor' });

    const startedPromise = waitForEvent(runner, 'game:started');
    await emitAck(finisher, 'room:start', {});
    await startedPromise;

    const room = roomManager.rooms.get(code);
    room.countdownEndsAt = Date.now() - 10;
    await waitForEvent(runner, 'game:state', (s) => s.state === 'PLAYING' && s.light === 'GREEN');
    room.nextSwitchAt = Date.now() + 20000;

    // 1. Trigger map power on Anime (wind)
    room.nextMapPowerAt = Date.now() - 5;
    const powerEvt = await waitForEvent(runner, 'game:map_power');
    assert.equal(powerEvt.mapId, 'anime');
    assert.equal(powerEvt.type, 'wind');
    room.activeMapPower = null;
    room.nextMapPowerAt = Date.now() + 30000;

    // 2. Mystery box pickup + E item usage (shield blocks RED catch)
    const pRunner = room.players.get(runner.id);
    room.layout.obstacles = [];
    room.layout.zones = [];
    pRunner.x = 480;
    pRunner.y = 900;
    room.mysteryBoxes = [{ id: 'box_test', x: 480, y: 900, active: true, respawnAt: 0 }];

    const pickedEvt = await waitForEvent(runner, 'game:item_picked', (e) => e.playerId === runner.id);
    assert.ok(['shield', 'smoke', 'boost'].includes(pickedEvt.item));

    // Force shield item and use via player:use_item -> must protect from RED violation!
    pRunner.item = 'shield';
    const usedRes = await emitAck(runner, 'player:use_item', {});
    assert.equal(usedRes.ok, true);
    assert.equal(usedRes.item, 'shield');
    assert.ok(pRunner.shieldUntil > Date.now());

    room.light = 'RED';
    room.lightChangedAt = Date.now() - 500;
    room.nextSwitchAt = Date.now() + 5000;
    pRunner.wasStoppedOnRed = true;
    pRunner.faltes = 0;
    runner.emit('player:input', { dx: 0, dy: -1 });
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(pRunner.faltes, 0, 'Active shield should prevent RED catch');
    runner.emit('player:input', { dx: 0, dy: 0 });
    pRunner.shieldUntil = 0;

    // 3. Real cover behind large obstacle lets runner creep slightly during RED without getting caught
    room.layout.obstacles = [{ id: 'big_wall', x: 416, y: 740, w: 128, h: 48 }];
    pRunner.x = 480;
    pRunner.y = 815;
    pRunner.coverMoveDistance = 0;
    pRunner.wasStoppedOnRed = false;
    await waitForEvent(runner, 'game:state', (s) => s.players.some((p) => p.id === runner.id && p.inCover === true));
    runner.emit('player:input', { dx: 0.4, dy: 0 });
    await new Promise((r) => setTimeout(r, 120));
    runner.emit('player:input', { dx: 0, dy: 0 });
    assert.equal(pRunner.faltes, 0, 'Small creep behind large cover during RED should not trigger catch');

    // 4. Sabotage from finish line puts slippery zone on leader & enforces 15s cooldown
    const pFinisher = room.players.get(finisher.id);
    pFinisher.finishedAt = Date.now();
    pFinisher.finishOrder = 1;
    pFinisher.progres = 100;
    pFinisher.sabotageCooldownUntil = 0;
    room.light = 'GREEN';
    room.lightChangedAt = Date.now();
    room.nextSwitchAt = Date.now() + 8000;

    const sabPromise = waitForEvent(runner, 'game:sabotage');
    const sabRes = await emitAck(finisher, 'player:sabotage', {});
    assert.equal(sabRes.ok, true);
    assert.equal(sabRes.targetId, runner.id);
    assert.equal(sabRes.cooldownMs, 15000);
    const sabEvt = await sabPromise;
    assert.equal(sabEvt.zone.type, 'slippery');
    assert.equal(room.sabotageZones.length, 1);

    const sabCooldownRes = await emitAck(finisher, 'player:sabotage', {});
    assert.equal(sabCooldownRes.ok, false);
    assert.ok(sabCooldownRes.cooldownRemainingMs > 1000);
  } finally {
    finisher.disconnect();
    runner.disconnect();
    io.close();
    server.close();
  }
});

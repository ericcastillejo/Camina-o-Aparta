const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('socket.io');
const { MAPS } = require('../shared/maps');
const { RoomManager } = require('./roomManager');

function createAppServer(options = {}) {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: '*' }
  });

  const roomManager = new RoomManager(io, options);

  const staticOpts = {
    etag: false,
    maxAge: 0,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    }
  };

  app.use(express.json());
  app.use('/shared', express.static(path.join(__dirname, '..', 'shared'), staticOpts));
  app.use(express.static(path.join(__dirname, '..', 'public'), staticOpts));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, joc: 'Camina o Aparta' });
  });

  app.get('/api/mapes', (_req, res) => {
    res.json({ mapes: MAPS });
  });

  app.get('/api/partides/:id/resultat', (req, res) => {
    const resultat = roomManager.getResult(req.params.id);
    if (!resultat) {
      return res.status(404).json({
        error: 'No s’ha trobat cap resultat per a aquesta partida.',
        partidaId: req.params.id
      });
    }
    return res.json(resultat);
  });

  io.on('connection', (socket) => {
    socket.on('room:create', (payload, ack) => {
      const res = roomManager.createRoom(socket, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:join', (payload, ack) => {
      const res = roomManager.joinRoom(socket, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:update_character', (payload, ack) => {
      const res = roomManager.updateCharacter(socket, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:select_map', (payload, ack) => {
      const mapId = typeof payload === 'string' ? payload : payload?.mapId;
      const res = roomManager.selectMap(socket, mapId);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:select_difficulty', (payload, ack) => {
      const diffId = typeof payload === 'string' ? payload : payload?.dificultat;
      const res = roomManager.selectDifficulty(socket, diffId);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:set_bots', (payload, ack) => {
      const fillBots = typeof payload === 'boolean' ? payload : Boolean(payload?.completarBots);
      const res = roomManager.setFillBots(socket, fillBots);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:start', (_payload, ack) => {
      const res = roomManager.startMatch(socket);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:back_to_lobby', (_payload, ack) => {
      const res = roomManager.returnToLobby(socket);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:leave', (_payload, ack) => {
      const res = roomManager.leaveRoom(socket);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('player:input', (payload) => {
      roomManager.handleInput(socket, payload);
    });

    socket.on('player:slap', (_payload, ack) => {
      const res = roomManager.handleSlap(socket);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('player:use_item', (_payload, ack) => {
      const res = roomManager.handleUseItem(socket);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('player:sabotage', (_payload, ack) => {
      const res = roomManager.handleSabotage(socket);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket);
    });
  });

  return { app, server, io, roomManager };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const { server } = createAppServer();
  server.listen(port, () => {
    console.log(`Camina o Aparta escoltant a http://localhost:${port}`);
  });
}

module.exports = { createAppServer };

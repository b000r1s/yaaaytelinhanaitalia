/**
 * Tela a Dois — servidor de sinalização (signaling server)
 *
 * Responsabilidades:
 *  1. Servir os arquivos estáticos do cliente (pasta /public).
 *  2. Fazer a "ponte" via WebSocket entre exatamente 2 pessoas (uma sala),
 *     repassando as mensagens de sinalização do WebRTC (offer/answer/ICE).
 *
 * O áudio/vídeo da tela NUNCA passa por este servidor — ele viaja
 * diretamente entre os dois navegadores (peer-to-peer). Este servidor só
 * ajuda os dois lados a se "apresentarem" um ao outro no início.
 */

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

/** roomId -> Set<WebSocket>  (no máximo 2 conexões por sala) */
const rooms = new Map();

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

wss.on('connection', (ws) => {
  ws.roomId = null;
  ws.peerId = crypto.randomBytes(8).toString('hex');
  ws.isAlive = true;

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return; // mensagem inválida, ignora
    }

    if (msg.type === 'join') {
      const roomId = String(msg.room || '').slice(0, 64);
      if (!roomId) return;

      if (!rooms.has(roomId)) rooms.set(roomId, new Set());
      const room = rooms.get(roomId);

      if (room.size >= 2) {
        send(ws, { type: 'room-full' });
        return;
      }

      const isFirst = room.size === 0;
      ws.roomId = roomId;
      ws.polite = !isFirst; // quem entra depois é o lado "educado" na negociação

      room.add(ws);
      send(ws, { type: 'joined', peerId: ws.peerId, polite: ws.polite });

      // avisa quem já estava na sala que alguém entrou (e vice-versa)
      room.forEach((peer) => {
        if (peer !== ws) {
          send(peer, { type: 'peer-joined', peerId: ws.peerId });
          send(ws, { type: 'peer-joined', peerId: peer.peerId });
        }
      });
      return;
    }

    // repassa mensagens de sinalização apenas para o outro peer da mesma sala
    if (['offer', 'answer', 'ice-candidate'].includes(msg.type)) {
      if (!ws.roomId) return;
      const room = rooms.get(ws.roomId);
      if (!room) return;
      room.forEach((peer) => {
        if (peer !== ws) send(peer, { ...msg, from: ws.peerId });
      });
    }
  });

  ws.on('close', () => {
    if (ws.roomId && rooms.has(ws.roomId)) {
      const room = rooms.get(ws.roomId);
      room.delete(ws);
      room.forEach((peer) => send(peer, { type: 'peer-left' }));
      if (room.size === 0) rooms.delete(ws.roomId);
    }
  });
});

// mantém as conexões vivas e limpa conexões mortas (ex.: aba fechada abruptamente)
const interval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

wss.on('close', () => clearInterval(interval));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Tela a Dois rodando em http://localhost:${PORT}`);
});

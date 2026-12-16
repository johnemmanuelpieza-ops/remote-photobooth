import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import cors from 'cors';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDistPath = path.resolve(__dirname, '../client/dist');

const app = express();
app.use(cors());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const PORT = process.env.PORT || 3001;

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.use(express.static(clientDistPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/socket.io')) return next();
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

const roomStates = new Map();

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  socket.on('join-room', (payload) => {
    const roomId = typeof payload === 'string' ? payload : payload?.roomId;
    const rawName = typeof payload === 'object' ? payload?.nickname : '';
    const nickname =
      typeof rawName === 'string' && rawName.trim()
        ? rawName.trim().slice(0, 18)
        : 'Player';

    if (!roomId || typeof roomId !== 'string') return;

    const room = io.sockets.adapter.rooms.get(roomId);
    const numClients = room ? room.size : 0;

    if (numClients >= 2) {
      socket.emit('room-full', { roomId });
      return;
    }

    // Find existing peer's nickname if someone is already in the room
    let peerNickname = '';
    let existingOwnerId = null;
    if (room) {
      for (const existingId of room) {
        if (!existingOwnerId) existingOwnerId = existingId;
        const existingSocket = io.sockets.sockets.get(existingId);
        if (existingSocket?.data?.nickname) {
          peerNickname = existingSocket.data.nickname;
        }
      }
    }

    let state = roomStates.get(roomId);
    if (numClients === 0 || !state) {
      state = {
        ownerId: numClients === 0 ? socket.id : existingOwnerId || socket.id,
        swapped: false,
        pendingSwapFrom: null,
        reactions: new Map(),
      };
      roomStates.set(roomId, state);
    }

    socket.join(roomId);
    socket.data.roomId = roomId;
    socket.data.nickname = nickname;

    const updatedSize = numClients + 1;
    socket.emit('room-joined', {
      roomId,
      isInitiator: updatedSize === 1,
      isOwner: state.ownerId === socket.id,
      swapped: Boolean(state.swapped),
      peerCount: updatedSize,
      peerNickname,
    });

    // Notify existing peer in the room that someone joined
    socket.to(roomId).emit('peer-joined', { peerId: socket.id, nickname });
    console.log(`Socket ${socket.id} (${nickname}) joined room ${roomId} (${updatedSize}/2)`);
  });

  socket.on('update-nickname', ({ roomId, nickname }) => {
    const clean =
      typeof nickname === 'string' && nickname.trim()
        ? nickname.trim().slice(0, 18)
        : 'Player';
    socket.data.nickname = clean;
    if (roomId) {
      socket.to(roomId).emit('peer-nickname-updated', {
        peerId: socket.id,
        nickname: clean,
      });
    }
  });

  // WebRTC signaling relays
  socket.on('webrtc-offer', ({ roomId, offer }) => {
    socket.to(roomId).emit('webrtc-offer', { offer, from: socket.id });
  });

  socket.on('webrtc-answer', ({ roomId, answer }) => {
    socket.to(roomId).emit('webrtc-answer', { answer, from: socket.id });
  });

  socket.on('webrtc-ice-candidate', ({ roomId, candidate }) => {
    socket.to(roomId).emit('webrtc-ice-candidate', { candidate, from: socket.id });
  });

  // Dedicated WebRTC signaling relays for Discord-style screen sharing
  socket.on('screen-offer', ({ roomId, offer, sharerName }) => {
    socket.to(roomId).emit('screen-offer', { offer, sharerName, from: socket.id });
  });

  socket.on('screen-answer', ({ roomId, answer }) => {
    socket.to(roomId).emit('screen-answer', { answer, from: socket.id });
  });

  socket.on('screen-ice-candidate', ({ roomId, candidate }) => {
    socket.to(roomId).emit('screen-ice-candidate', { candidate, from: socket.id });
  });

  socket.on('screen-share-stopped', ({ roomId }) => {
    socket.to(roomId).emit('screen-share-stopped', { from: socket.id });
  });

  // Synchronized photobooth triggers (shot-by-shot + retake any slot)
  socket.on('set-shot-count', ({ roomId, shotCount }) => {
    const count = shotCount === 3 ? 3 : 4;
    io.to(roomId).emit('shot-count-updated', { shotCount: count });
  });

  socket.on('snap-shot', ({ roomId, slotIndex, shotCount }) => {
    const count = shotCount === 3 ? 3 : 4;
    const safeIndex = Math.max(0, Math.min(count - 1, Number(slotIndex) || 0));
    io.to(roomId).emit('shot-countdown-started', {
      slotIndex: safeIndex,
      shotCount: count,
      countdownSeconds: 3,
      startedBy: socket.id,
    });
  });

  socket.on('retake-booth', ({ roomId }) => {
    io.to(roomId).emit('booth-reset');
  });

  // Live text chat for the message corner
  socket.on('chat-message', ({ roomId, text, replyTo } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const trimmed = typeof text === 'string' ? text.trim().slice(0, 500) : '';
    if (!targetRoom || !trimmed) return;

    let safeReplyTo = null;
    if (replyTo && typeof replyTo === 'object' && typeof replyTo.id === 'string') {
      safeReplyTo = {
        id: replyTo.id.slice(0, 64),
        senderName:
          typeof replyTo.senderName === 'string' && replyTo.senderName.trim()
            ? replyTo.senderName.trim().slice(0, 24)
            : 'Friend',
        text: typeof replyTo.text === 'string' ? replyTo.text.trim().slice(0, 120) : '',
      };
    }

    io.to(targetRoom).emit('chat-message', {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderId: socket.id,
      senderName: socket.data.nickname || 'Player',
      text: trimmed,
      replyTo: safeReplyTo,
      reactions: {},
      timestamp: Date.now(),
    });
  });

  socket.on('toggle-reaction', ({ roomId, messageId, emoji } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const cleanMsgId = typeof messageId === 'string' ? messageId.trim() : '';
    const cleanEmoji = typeof emoji === 'string' ? emoji.trim() : '';
    if (!targetRoom || !cleanMsgId || !cleanEmoji || cleanEmoji.length > 12) return;

    const state = roomStates.get(targetRoom);
    if (!state) return;
    if (!state.reactions) state.reactions = new Map();

    let msgMap = state.reactions.get(cleanMsgId);
    if (!msgMap) {
      msgMap = new Map();
      state.reactions.set(cleanMsgId, msgMap);
      if (state.reactions.size > 250) {
        const oldestKey = state.reactions.keys().next().value;
        state.reactions.delete(oldestKey);
      }
    }

    let userSet = msgMap.get(cleanEmoji);
    if (!userSet) {
      userSet = new Set();
      msgMap.set(cleanEmoji, userSet);
    }

    if (userSet.has(socket.id)) {
      userSet.delete(socket.id);
      if (userSet.size === 0) {
        msgMap.delete(cleanEmoji);
      }
    } else {
      userSet.add(socket.id);
    }

    const reactions = {};
    for (const [em, set] of msgMap.entries()) {
      if (set.size > 0) {
        reactions[em] = Array.from(set);
      }
    }

    io.to(targetRoom).emit('message-reaction-updated', {
      messageId: cleanMsgId,
      reactions,
    });
  });

  // Two-party swap camera sides confirmation
  socket.on('request-swap', ({ roomId } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const room = io.sockets.adapter.rooms.get(targetRoom);
    const state = roomStates.get(targetRoom);
    if (!room || !state) return;

    if (room.size < 2) {
      socket.emit('chat-message', {
        id: `${Date.now()}-sys`,
        system: true,
        text: 'Wait for your friend to join to swap sides!',
        timestamp: Date.now(),
      });
      return;
    }

    if (state.pendingSwapFrom && state.pendingSwapFrom !== socket.id) {
      state.swapped = !state.swapped;
      state.pendingSwapFrom = null;
      io.to(targetRoom).emit('sides-swapped', { swapped: state.swapped });
      io.to(targetRoom).emit('chat-message', {
        id: `${Date.now()}-sys`,
        system: true,
        text: 'Both agreed — camera sides swapped!',
        timestamp: Date.now(),
      });
      return;
    }

    state.pendingSwapFrom = socket.id;
    io.to(targetRoom).emit('swap-requested', {
      fromId: socket.id,
      fromName: socket.data.nickname || 'Friend',
    });
  });

  socket.on('respond-swap', ({ roomId, accept } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    if (!state || !state.pendingSwapFrom) return;

    if (accept && socket.id !== state.pendingSwapFrom) {
      state.swapped = !state.swapped;
      state.pendingSwapFrom = null;
      io.to(targetRoom).emit('sides-swapped', { swapped: state.swapped });
      io.to(targetRoom).emit('chat-message', {
        id: `${Date.now()}-sys`,
        system: true,
        text: 'Both agreed — camera sides swapped!',
        timestamp: Date.now(),
      });
    } else if (!accept) {
      state.pendingSwapFrom = null;
      io.to(targetRoom).emit('swap-cleared');
      io.to(targetRoom).emit('chat-message', {
        id: `${Date.now()}-sys`,
        system: true,
        text: 'Swap request declined.',
        timestamp: Date.now(),
      });
    }
  });

  socket.on('cancel-swap', ({ roomId } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    if (state && state.pendingSwapFrom === socket.id) {
      state.pendingSwapFrom = null;
      io.to(targetRoom).emit('swap-cleared');
    }
  });

  socket.on('disconnect', () => {
    const { roomId } = socket.data;
    if (roomId) {
      const room = io.sockets.adapter.rooms.get(roomId);
      const state = roomStates.get(roomId);
      if (!room || room.size === 0) {
        roomStates.delete(roomId);
      } else if (state) {
        state.pendingSwapFrom = null;
        io.to(roomId).emit('swap-cleared');
        if (state.ownerId === socket.id) {
          const [nextOwner] = room;
          state.ownerId = nextOwner;
          state.swapped = false;
          io.to(nextOwner).emit('owner-updated', { isOwner: true, swapped: false });
        }
      }
      socket.to(roomId).emit('peer-left', { peerId: socket.id });
    }
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Signaling server listening on http://localhost:${PORT}`);
});

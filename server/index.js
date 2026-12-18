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

app.use((req, res, next) => {
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (host === 'remote-photobooth.onrender.com' && !req.path.startsWith('/socket.io')) {
    return res.redirect(301, `https://cuteobooth.onrender.com${req.originalUrl}`);
  }
  return next();
});

app.use(express.static(clientDistPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/socket.io')) return next();
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

const roomStates = new Map();

function sanitizeSticker(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const uid = typeof raw.uid === 'string' ? raw.uid.trim().slice(0, 48) : '';
  const stickerId = typeof raw.stickerId === 'string' ? raw.stickerId.trim().slice(0, 48) : '';
  if (!uid || !stickerId) return null;
  const clamp = (n, min, max, fallback) =>
    Number.isFinite(Number(n)) ? Math.min(max, Math.max(min, Number(n))) : fallback;
  return {
    uid,
    stickerId,
    x: clamp(raw.x, 0.04, 0.96, 0.5),
    y: clamp(raw.y, 0.03, 0.97, 0.35),
    scale: clamp(raw.scale, 0.25, 2.6, 1),
    rotation: clamp(raw.rotation, -360, 360, 0),
  };
}

function sanitizeCustomSticker(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 48) : '';
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 24) : 'Custom';
  const dataUrl = typeof raw.dataUrl === 'string' ? raw.dataUrl : '';
  if (!id || !dataUrl.startsWith('data:image/') || dataUrl.length > 420_000) return null;
  const clampDim = (n) => (Number.isFinite(Number(n)) ? Math.min(600, Math.max(24, Math.round(Number(n)))) : 200);
  return {
    id,
    name,
    dataUrl,
    width: clampDim(raw.width),
    height: clampDim(raw.height),
  };
}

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
        activeFilter: 'none',
        stripFilter: 'per-shot',
        stickers: [],
        customStickers: [],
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
      activeFilter: state.activeFilter || 'none',
      stripFilter: state.stripFilter || 'per-shot',
      stickers: state.stickers || [],
      customStickers: state.customStickers || [],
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

  socket.on('snap-shot', ({ roomId, slotIndex, shotCount, filterId } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    const count = shotCount === 3 ? 3 : 4;
    const safeIndex = Math.max(0, Math.min(count - 1, Number(slotIndex) || 0));
    const chosenFilter =
      typeof filterId === 'string' && filterId.trim()
        ? filterId.trim().slice(0, 32)
        : state?.activeFilter || 'none';
    io.to(targetRoom).emit('shot-countdown-started', {
      slotIndex: safeIndex,
      shotCount: count,
      countdownSeconds: 3,
      filterId: chosenFilter,
      startedBy: socket.id,
    });
  });

  socket.on('retake-booth', ({ roomId } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    if (state) {
      state.stickers = [];
      state.stripFilter = 'per-shot';
    }
    io.to(targetRoom).emit('booth-reset');
  });

  // Real-time synchronized filters & collaborative stickers
  socket.on('set-filter', ({ roomId, filterId } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const cleanFilter =
      typeof filterId === 'string' && filterId.trim() ? filterId.trim().slice(0, 32) : 'none';
    const state = roomStates.get(targetRoom);
    if (!state) return;
    state.activeFilter = cleanFilter;
    io.to(targetRoom).emit('filter-updated', { filterId: cleanFilter, by: socket.id });
  });

  socket.on('set-slot-filter', ({ roomId, slotIndex, filterId } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    if (!targetRoom) return;
    const cleanFilter =
      typeof filterId === 'string' && filterId.trim() ? filterId.trim().slice(0, 32) : 'none';
    const safeIndex = Math.max(0, Math.min(3, Number(slotIndex) || 0));
    io.to(targetRoom).emit('slot-filter-updated', {
      slotIndex: safeIndex,
      filterId: cleanFilter,
      by: socket.id,
    });
  });

  socket.on('set-strip-filter', ({ roomId, filterId } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const cleanFilter =
      typeof filterId === 'string' && filterId.trim() ? filterId.trim().slice(0, 32) : 'per-shot';
    const state = roomStates.get(targetRoom);
    if (!state) return;
    state.stripFilter = cleanFilter;
    io.to(targetRoom).emit('strip-filter-updated', { filterId: cleanFilter, by: socket.id });
  });

  socket.on('sticker-add', ({ roomId, sticker } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    const safe = sanitizeSticker(sticker);
    if (!state || !safe) return;
    if (!Array.isArray(state.stickers)) state.stickers = [];
    const existingIdx = state.stickers.findIndex((s) => s.uid === safe.uid);
    if (existingIdx >= 0) {
      state.stickers[existingIdx] = safe;
    } else {
      if (state.stickers.length >= 60) {
        state.stickers.shift();
      }
      state.stickers.push(safe);
    }
    socket.to(targetRoom).emit('sticker-added', { sticker: safe, by: socket.id });
  });

  socket.on('sticker-update', ({ roomId, uid, patch } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    const cleanUid = typeof uid === 'string' ? uid.trim().slice(0, 48) : '';
    if (!state || !cleanUid || !patch || typeof patch !== 'object') return;
    if (!Array.isArray(state.stickers)) return;
    const target = state.stickers.find((s) => s.uid === cleanUid);
    if (!target) return;

    const safePatch = {};
    const clamp = (n, min, max) => Math.min(max, Math.max(min, Number(n)));
    if (Number.isFinite(Number(patch.x))) safePatch.x = clamp(patch.x, 0.04, 0.96);
    if (Number.isFinite(Number(patch.y))) safePatch.y = clamp(patch.y, 0.03, 0.97);
    if (Number.isFinite(Number(patch.scale))) safePatch.scale = clamp(patch.scale, 0.25, 2.6);
    if (Number.isFinite(Number(patch.rotation))) safePatch.rotation = clamp(patch.rotation, -360, 360);
    if (Object.keys(safePatch).length === 0) return;

    Object.assign(target, safePatch);
    socket.to(targetRoom).emit('sticker-updated', {
      uid: cleanUid,
      patch: safePatch,
      by: socket.id,
      byName: socket.data.nickname || 'Friend',
    });
  });

  socket.on('sticker-delete', ({ roomId, uid } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    const cleanUid = typeof uid === 'string' ? uid.trim().slice(0, 48) : '';
    if (!state || !cleanUid || !Array.isArray(state.stickers)) return;
    state.stickers = state.stickers.filter((s) => s.uid !== cleanUid);
    socket.to(targetRoom).emit('sticker-deleted', { uid: cleanUid, by: socket.id });
  });

  socket.on('stickers-clear', ({ roomId } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    if (!state) return;
    state.stickers = [];
    socket.to(targetRoom).emit('stickers-cleared', { by: socket.id });
  });

  socket.on('custom-sticker-add', ({ roomId, customSticker } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    const safe = sanitizeCustomSticker(customSticker);
    if (!state || !safe) return;
    if (!Array.isArray(state.customStickers)) state.customStickers = [];
    const existingIdx = state.customStickers.findIndex((c) => c.id === safe.id);
    if (existingIdx >= 0) {
      state.customStickers[existingIdx] = safe;
    } else {
      if (state.customStickers.length >= 24) {
        state.customStickers.shift();
      }
      state.customStickers.push(safe);
    }
    socket.to(targetRoom).emit('custom-sticker-added', {
      customSticker: safe,
      by: socket.id,
    });
  });

  socket.on('custom-sticker-delete', ({ roomId, id } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    const state = roomStates.get(targetRoom);
    const cleanId = typeof id === 'string' ? id.trim().slice(0, 48) : '';
    if (!state || !cleanId || !Array.isArray(state.customStickers)) return;
    state.customStickers = state.customStickers.filter((c) => c.id !== cleanId);
    socket.to(targetRoom).emit('custom-sticker-deleted', { id: cleanId, by: socket.id });
  });

  socket.on('strip-cursor', ({ roomId, x, y, active } = {}) => {
    const targetRoom = roomId || socket.data.roomId;
    if (!targetRoom) return;
    const safeX = Number.isFinite(Number(x)) ? Math.min(1, Math.max(0, Number(x))) : 0;
    const safeY = Number.isFinite(Number(y)) ? Math.min(1, Math.max(0, Number(y))) : 0;
    socket.to(targetRoom).emit('peer-strip-cursor', {
      x: safeX,
      y: safeY,
      active: Boolean(active),
      name: socket.data.nickname || 'Friend',
      fromId: socket.id,
    });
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
      socket.to(roomId).emit('peer-strip-cursor', { active: false, fromId: socket.id });
      socket.to(roomId).emit('peer-left', { peerId: socket.id });
    }
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Signaling server listening on http://localhost:${PORT}`);
});

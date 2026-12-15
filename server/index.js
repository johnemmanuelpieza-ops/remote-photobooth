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

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  socket.on('join-room', (roomId) => {
    if (!roomId || typeof roomId !== 'string') return;

    const room = io.sockets.adapter.rooms.get(roomId);
    const numClients = room ? room.size : 0;

    if (numClients >= 2) {
      socket.emit('room-full', { roomId });
      return;
    }

    socket.join(roomId);
    socket.data.roomId = roomId;

    const updatedSize = numClients + 1;
    socket.emit('room-joined', {
      roomId,
      isInitiator: updatedSize === 1,
      peerCount: updatedSize,
    });

    // Notify existing peer in the room that someone joined
    socket.to(roomId).emit('peer-joined', { peerId: socket.id });
    console.log(`Socket ${socket.id} joined room ${roomId} (${updatedSize}/2)`);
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
  socket.on('chat-message', ({ roomId, text }) => {
    const trimmed = typeof text === 'string' ? text.trim().slice(0, 500) : '';
    if (!trimmed) return;
    io.to(roomId).emit('chat-message', {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderId: socket.id,
      text: trimmed,
      timestamp: Date.now(),
    });
  });

  socket.on('disconnect', () => {
    const { roomId } = socket.data;
    if (roomId) {
      socket.to(roomId).emit('peer-left', { peerId: socket.id });
    }
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Signaling server listening on http://localhost:${PORT}`);
});

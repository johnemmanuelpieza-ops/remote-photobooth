import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  ArrowLeftRight,
  Camera,
  Check,
  Copy,
  FlipHorizontal,
  Home,
  Info,
  Link2,
  LogOut,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  Reply,
  RotateCcw,
  Send,
  Smile,
  Trash2,
  User,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from './icons.jsx';
import PhotoStrip from './PhotoStrip.jsx';
import FilterDropdown from './FilterDropdown.jsx';
import { PHOTO_FILTERS, getFilterById } from './filters.js';
import {
  BunnyWaitingArt,
  DaisyFlower,
  FloatingBlossoms,
  PeekingBunny,
  SakuraFlower,
} from './CuteArt.jsx';
import {
  isSfxMuted,
  playCuteChime,
  playCutePop,
  playTone,
  setSfxMuted,
} from './sound.js';

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const QUICK_EMOJIS = ['💕', '🐰', '🌸', '✨', '😂', '🥺', '😍', '💖', '🫶', '🎀', '🍓', '☁️', '👍', '🔥', '😭', '🥰'];
const REACTION_EMOJIS = ['❤️', '😂', '🌸', '🐰', '🥺', '✨', '👍'];

function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function getRoomFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('room');
}

function drawVideoCover(ctx, video, dx, dy, dWidth, dHeight, mirror) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return false;

  const targetRatio = dWidth / dHeight;
  const sourceRatio = vw / vh;

  let sx = 0;
  let sy = 0;
  let sWidth = vw;
  let sHeight = vh;

  if (sourceRatio > targetRatio) {
    sWidth = vh * targetRatio;
    sx = (vw - sWidth) / 2;
  } else {
    sHeight = vw / targetRatio;
    sy = (vh - sHeight) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dWidth, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, dWidth, dHeight);
  } else {
    ctx.drawImage(video, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
  }
  ctx.restore();
  return true;
}

function formatChatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function loadSavedCustomStickers() {
  try {
    const raw = localStorage.getItem('bunny_custom_stickers');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 16) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const initialRoom = useMemo(() => getRoomFromUrl(), []);
  const [activeTab, setActiveTab] = useState(() => (initialRoom ? 'room' : 'home'));
  const [roomId, setRoomId] = useState(initialRoom);
  const [joinCodeInput, setJoinCodeInput] = useState('');

  const [nickname, setNickname] = useState(() => localStorage.getItem('booth_nick') || 'Bunny');
  const [remoteNickname, setRemoteNickname] = useState('Friend');
  const [sfxMutedState, setSfxMutedState] = useState(() => isSfxMuted());

  const [socketConnected, setSocketConnected] = useState(false);
  const [peerCount, setPeerCount] = useState(0);
  const [rtcState, setRtcState] = useState('idle');
  const [roomError, setRoomError] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [copied, setCopied] = useState(false);
  const [mirrored, setMirrored] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);

  // Shot-by-shot & per-shot filter state
  const [shotCount, setShotCount] = useState(4);
  const [capturedShots, setCapturedShots] = useState([null, null, null, null]);
  const [activeSlot, setActiveSlot] = useState(null);
  const [lastCapturedSlot, setLastCapturedSlot] = useState(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [flashActive, setFlashActive] = useState(false);
  const [activeFilterId, setActiveFilterId] = useState('none');
  const [stripFilter, setStripFilter] = useState('per-shot');
  const [placedStickers, setPlacedStickers] = useState([]);
  const [customStickers, setCustomStickers] = useState(() => loadSavedCustomStickers());
  const [peerStripCursor, setPeerStripCursor] = useState(null);

  // Chat state
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState(null);

  // Owner-left / invited-right & two-party swap state
  const [isOwner, setIsOwner] = useState(true);
  const [sidesSwapped, setSidesSwapped] = useState(false);
  const [swapRequest, setSwapRequest] = useState(null);

  // Discord-style screen share state
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [remoteScreenActive, setRemoteScreenActive] = useState(false);
  const [screenSharerName, setScreenSharerName] = useState('');
  const [screenError, setScreenError] = useState('');

  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  const screenPcRef = useRef(null);
  const localScreenStreamRef = useRef(null);
  const remoteScreenStreamRef = useRef(null);
  const pendingScreenCandidatesRef = useRef([]);
  const screenVideoRef = useRef(null);
  const peerCountRef = useRef(peerCount);

  const mirroredRef = useRef(mirrored);
  const nicknameRef = useRef(nickname);
  const captureRunIdRef = useRef(0);
  const chatMessagesRef = useRef(null);
  const prevMsgCountRef = useRef(0);
  const chatInputRef = useRef(null);
  const isLocalOnLeftRef = useRef(true);
  const activeFilterRef = useRef(activeFilterId);
  const lastCursorEmitRef = useRef(0);
  const lastStickerEmitRef = useRef(0);
  const peerCursorTimerRef = useRef(null);

  const activeFilter = useMemo(() => getFilterById(activeFilterId), [activeFilterId]);
  const displayLocalName = nickname.trim() || 'You';
  const isLocalOnLeft = isOwner ? !sidesSwapped : sidesSwapped;
  const leftName = isLocalOnLeft ? displayLocalName : remoteNickname;
  const rightName = isLocalOnLeft ? remoteNickname : displayLocalName;

  useEffect(() => {
    activeFilterRef.current = activeFilterId;
  }, [activeFilterId]);

  useEffect(() => {
    isLocalOnLeftRef.current = isLocalOnLeft;
  }, [isLocalOnLeft]);

  useEffect(() => {
    peerCountRef.current = peerCount;
  }, [peerCount]);

  useEffect(() => {
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = isSharingScreen
        ? localScreenStreamRef.current
        : remoteScreenStreamRef.current;
    }
  }, [isSharingScreen, remoteScreenActive]);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

  useEffect(() => {
    nicknameRef.current = nickname;
    localStorage.setItem('booth_nick', nickname);
  }, [nickname]);

  useEffect(() => {
    try {
      localStorage.setItem('bunny_custom_stickers', JSON.stringify(customStickers.slice(0, 16)));
    } catch {
      // Ignore storage quota errors
    }
  }, [customStickers]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current && chatMessagesRef.current) {
      chatMessagesRef.current.scrollTop = chatMessagesRef.current.scrollHeight;
    }
    prevMsgCountRef.current = messages.length;
  }, [messages]);

  const shareUrl = useMemo(() => {
    if (!roomId) return '';
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    return url.toString();
  }, [roomId]);

  const nextEmptySlot = useMemo(
    () => capturedShots.findIndex((s) => s === null),
    [capturedShots]
  );

  const allShotsDone = useMemo(
    () => capturedShots.length === shotCount && capturedShots.every(Boolean),
    [capturedShots, shotCount]
  );

  const closePeerConnection = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingCandidatesRef.current = [];
    remoteStreamRef.current = null;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    setHasRemoteStream(false);
    setRtcState('idle');
  }, []);

  const flushPendingCandidates = useCallback(async (pc) => {
    const queued = pendingCandidatesRef.current;
    pendingCandidatesRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('Failed to add buffered ICE candidate:', err);
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (socket, activeRoomId) => {
      closePeerConnection();
      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (!stream) return;
        remoteStreamRef.current = stream;
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
        }
        setHasRemoteStream(true);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('webrtc-ice-candidate', {
            roomId: activeRoomId,
            candidate: event.candidate,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        setRtcState(pc.connectionState);
      };

      setRtcState('connecting');
      return pc;
    },
    [closePeerConnection]
  );

  const closeScreenPeerConnection = useCallback(() => {
    if (screenPcRef.current) {
      screenPcRef.current.onicecandidate = null;
      screenPcRef.current.ontrack = null;
      screenPcRef.current.close();
      screenPcRef.current = null;
    }
    pendingScreenCandidatesRef.current = [];
    remoteScreenStreamRef.current = null;
    if (screenVideoRef.current && !localScreenStreamRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setRemoteScreenActive(false);
  }, []);

  const flushPendingScreenCandidates = useCallback(async (pc) => {
    const queued = pendingScreenCandidatesRef.current;
    pendingScreenCandidatesRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('Failed to add buffered screen ICE candidate:', err);
      }
    }
  }, []);

  const createScreenPeerConnection = useCallback(
    (socket, activeRoomId) => {
      closeScreenPeerConnection();
      const pc = new RTCPeerConnection(RTC_CONFIG);
      screenPcRef.current = pc;

      if (localScreenStreamRef.current) {
        for (const track of localScreenStreamRef.current.getTracks()) {
          pc.addTrack(track, localScreenStreamRef.current);
        }
      }

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (!stream) return;
        remoteScreenStreamRef.current = stream;
        if (screenVideoRef.current) {
          screenVideoRef.current.srcObject = stream;
        }
        setRemoteScreenActive(true);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('screen-ice-candidate', {
            roomId: activeRoomId,
            candidate: event.candidate,
          });
        }
      };

      return pc;
    },
    [closeScreenPeerConnection]
  );

  const sendScreenOfferToPeer = useCallback(
    async (socket, activeRoomId) => {
      if (!localScreenStreamRef.current || !socket || !activeRoomId) return;
      const pc = createScreenPeerConnection(socket, activeRoomId);
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('screen-offer', {
          roomId: activeRoomId,
          offer,
          sharerName: nicknameRef.current.trim() || 'Friend',
        });
      } catch (err) {
        console.error('Error creating screen share offer:', err);
      }
    },
    [createScreenPeerConnection]
  );

  const stopScreenShare = useCallback(
    (notifyPeer = true) => {
      if (localScreenStreamRef.current) {
        localScreenStreamRef.current.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
        localScreenStreamRef.current = null;
      }
      setIsSharingScreen(false);
      closeScreenPeerConnection();
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = null;
      }
      if (notifyPeer && socketRef.current && roomId) {
        socketRef.current.emit('screen-share-stopped', { roomId });
      }
    },
    [closeScreenPeerConnection, roomId]
  );

  const captureSingleFrame = useCallback(() => {
    const canvas = document.createElement('canvas');
    const tileW = 640;
    const tileH = 480;
    const gap = 12;
    canvas.width = tileW * 2 + gap;
    canvas.height = tileH;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffd6e8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const localVideo = localVideoRef.current;
    const remoteVideo = remoteVideoRef.current;
    const onLeft = isLocalOnLeftRef.current;
    const localX = onLeft ? 0 : tileW + gap;
    const remoteX = onLeft ? tileW + gap : 0;

    if (localVideo && localVideo.readyState >= 2) {
      drawVideoCover(ctx, localVideo, localX, 0, tileW, tileH, mirroredRef.current);
    }

    const drewRemote =
      remoteVideo &&
      remoteVideo.readyState >= 2 &&
      drawVideoCover(ctx, remoteVideo, remoteX, 0, tileW, tileH, true);

    if (!drewRemote) {
      ctx.fillStyle = '#fff0f6';
      ctx.fillRect(remoteX, 0, tileW, tileH);
      ctx.fillStyle = '#b83b72';
      ctx.font = '700 24px "Fredoka", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Waiting for friend...', remoteX + tileW / 2, tileH / 2);
    }

    return canvas.toDataURL('image/png');
  }, []);

  const applyShotCount = useCallback((count) => {
    setShotCount(count);
    setCapturedShots((prev) => {
      const next = Array(count).fill(null);
      for (let i = 0; i < Math.min(prev.length, count); i += 1) {
        next[i] = prev[i];
      }
      return next;
    });
    setLastCapturedSlot((prev) => (prev !== null && prev < count ? prev : null));
  }, []);

  const runSingleShot = useCallback(
    async (slotIndex, count, countdownSeconds = 3, filterOverride = null) => {
      const runId = ++captureRunIdRef.current;
      setIsCapturing(true);
      setActiveSlot(slotIndex);

      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

      for (let sec = countdownSeconds; sec >= 1; sec -= 1) {
        if (captureRunIdRef.current !== runId) return;
        setCountdown(sec);
        playTone(660, 120, 'sine', 0.07);
        await sleep(1000);
      }

      if (captureRunIdRef.current !== runId) return;
      setCountdown('SNAP!');
      setFlashActive(true);
      playTone(1046, 160, 'triangle', 0.12);

      const frameUrl = captureSingleFrame();
      const chosenFilterId = filterOverride || activeFilterRef.current;
      setCapturedShots((prev) => {
        const next = Array(count).fill(null);
        for (let i = 0; i < Math.min(prev.length, count); i += 1) {
          next[i] = prev[i];
        }
        next[slotIndex] = { src: frameUrl, filterId: chosenFilterId };
        return next;
      });
      setLastCapturedSlot(slotIndex);

      await sleep(220);
      if (captureRunIdRef.current !== runId) return;
      setFlashActive(false);
      setCountdown(null);
      setActiveSlot(null);
      setIsCapturing(false);
    },
    [captureSingleFrame]
  );

  useEffect(() => {
    if (!roomId) return undefined;

    let cancelled = false;

    async function startRoomSession() {
      setMediaError('');
      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: 'user' },
            audio: true,
          });
        } catch (firstErr) {
          if (firstErr.name === 'NotFoundError' || firstErr.name === 'OverconstrainedError') {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            setMicEnabled(false);
          } else {
            throw firstErr;
          }
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch (err) {
        if (!cancelled) {
          setMediaError(
            err.name === 'NotAllowedError'
              ? 'Camera blocked. Allow access & refresh.'
              : `Camera error: ${err.message}`
          );
        }
        return;
      }

      const socket = io();
      socketRef.current = socket;

      socket.on('connect', () => {
        setSocketConnected(true);
        setRoomError('');
        socket.emit('join-room', {
          roomId,
          nickname: nicknameRef.current || 'Player 1',
        });
      });

      socket.on('disconnect', () => {
        setSocketConnected(false);
      });

      socket.on(
        'room-joined',
        ({
          peerCount: count,
          peerNickname,
          isOwner: joinedOwner,
          swapped,
          activeFilter: joinedFilter,
          stripFilter: joinedStripFilter,
          stickers: joinedStickers,
          customStickers: joinedCustomStickers,
        }) => {
          setPeerCount(count);
          if (peerNickname) setRemoteNickname(peerNickname);
          setIsOwner(Boolean(joinedOwner));
          setSidesSwapped(Boolean(swapped));
          if (joinedFilter) setActiveFilterId(joinedFilter);
          if (joinedStripFilter) setStripFilter(joinedStripFilter);
          if (Array.isArray(joinedStickers)) setPlacedStickers(joinedStickers);
          if (Array.isArray(joinedCustomStickers) && joinedCustomStickers.length > 0) {
            setCustomStickers((prev) => {
              const map = new Map(prev.map((c) => [c.id, c]));
              joinedCustomStickers.forEach((c) => {
                if (c?.id) map.set(c.id, c);
              });
              return Array.from(map.values()).slice(-16);
            });
          }
        }
      );

      socket.on('owner-updated', ({ isOwner: nextOwner, swapped }) => {
        setIsOwner(Boolean(nextOwner));
        setSidesSwapped(Boolean(swapped));
      });

      socket.on('swap-requested', ({ fromId, fromName }) => {
        setSwapRequest({
          fromId,
          fromName: fromName || 'Friend',
          isMine: fromId === socket.id,
        });
        playCutePop();
      });

      socket.on('sides-swapped', ({ swapped }) => {
        setSidesSwapped(Boolean(swapped));
        setSwapRequest(null);
        playCuteChime();
      });

      socket.on('swap-cleared', () => {
        setSwapRequest(null);
      });

      socket.on('peer-joined', async ({ nickname: peerName }) => {
        setPeerCount(2);
        if (peerName) setRemoteNickname(peerName);
        const pc = createPeerConnection(socket, roomId);
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc-offer', { roomId, offer });
        } catch (err) {
          console.error('Error creating WebRTC offer:', err);
        }
        if (localScreenStreamRef.current) {
          sendScreenOfferToPeer(socket, roomId);
        }
      });

      socket.on('peer-nickname-updated', ({ nickname: peerName }) => {
        if (peerName) setRemoteNickname(peerName);
      });

      socket.on('webrtc-offer', async ({ offer }) => {
        setPeerCount(2);
        const pc = createPeerConnection(socket, roomId);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          await flushPendingCandidates(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('webrtc-answer', { roomId, answer });
        } catch (err) {
          console.error('Error handling WebRTC offer:', err);
        }
      });

      socket.on('webrtc-answer', async ({ answer }) => {
        const pc = pcRef.current;
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
          await flushPendingCandidates(pc);
        } catch (err) {
          console.error('Error handling WebRTC answer:', err);
        }
      });

      socket.on('webrtc-ice-candidate', async ({ candidate }) => {
        const pc = pcRef.current;
        if (!pc || !pc.remoteDescription) {
          pendingCandidatesRef.current.push(candidate);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.warn('Error adding ICE candidate:', err);
        }
      });

      socket.on('screen-offer', async ({ offer, sharerName }) => {
        stopScreenShare(false);
        setScreenSharerName(sharerName || 'Friend');
        const pc = createScreenPeerConnection(socket, roomId);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          await flushPendingScreenCandidates(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('screen-answer', { roomId, answer });
        } catch (err) {
          console.error('Error handling screen offer:', err);
        }
      });

      socket.on('screen-answer', async ({ answer }) => {
        const pc = screenPcRef.current;
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
          await flushPendingScreenCandidates(pc);
        } catch (err) {
          console.error('Error handling screen answer:', err);
        }
      });

      socket.on('screen-ice-candidate', async ({ candidate }) => {
        const pc = screenPcRef.current;
        if (!pc || !pc.remoteDescription) {
          pendingScreenCandidatesRef.current.push(candidate);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.warn('Error adding screen ICE candidate:', err);
        }
      });

      socket.on('screen-share-stopped', () => {
        closeScreenPeerConnection();
      });

      socket.on('shot-count-updated', ({ shotCount: count }) => {
        applyShotCount(count);
      });

      socket.on('shot-countdown-started', ({ slotIndex, shotCount: count, countdownSeconds, filterId }) => {
        applyShotCount(count);
        runSingleShot(slotIndex, count, countdownSeconds, filterId);
      });

      socket.on('booth-reset', () => {
        captureRunIdRef.current += 1;
        setIsCapturing(false);
        setActiveSlot(null);
        setLastCapturedSlot(null);
        setCountdown(null);
        setFlashActive(false);
        setCapturedShots((prev) => Array(prev.length).fill(null));
        setPlacedStickers([]);
        setStripFilter('per-shot');
        setPeerStripCursor(null);
      });

      socket.on('filter-updated', ({ filterId }) => {
        setActiveFilterId(filterId || 'none');
      });

      socket.on('slot-filter-updated', ({ slotIndex, filterId }) => {
        setCapturedShots((prev) =>
          prev.map((shot, idx) => {
            if (idx !== slotIndex || !shot) return shot;
            const src = typeof shot === 'string' ? shot : shot.src;
            return { src, filterId: filterId || 'none' };
          })
        );
      });

      socket.on('strip-filter-updated', ({ filterId }) => {
        setStripFilter(filterId || 'per-shot');
      });

      socket.on('sticker-added', ({ sticker }) => {
        if (!sticker?.uid) return;
        setPlacedStickers((prev) => {
          const exists = prev.some((s) => s.uid === sticker.uid);
          return exists
            ? prev.map((s) => (s.uid === sticker.uid ? sticker : s))
            : [...prev, sticker];
        });
      });

      socket.on('sticker-updated', ({ uid, patch }) => {
        if (!uid || !patch) return;
        setPlacedStickers((prev) =>
          prev.map((s) => (s.uid === uid ? { ...s, ...patch } : s))
        );
      });

      socket.on('sticker-deleted', ({ uid }) => {
        setPlacedStickers((prev) => prev.filter((s) => s.uid !== uid));
      });

      socket.on('stickers-cleared', () => {
        setPlacedStickers([]);
      });

      socket.on('custom-sticker-added', ({ customSticker }) => {
        if (!customSticker?.id) return;
        setCustomStickers((prev) => {
          const exists = prev.some((c) => c.id === customSticker.id);
          return exists
            ? prev.map((c) => (c.id === customSticker.id ? customSticker : c))
            : [...prev, customSticker].slice(-16);
        });
      });

      socket.on('custom-sticker-deleted', ({ id }) => {
        if (!id) return;
        setCustomStickers((prev) => prev.filter((c) => c.id !== id));
      });

      socket.on('peer-strip-cursor', ({ x, y, active, name }) => {
        if (peerCursorTimerRef.current) {
          clearTimeout(peerCursorTimerRef.current);
          peerCursorTimerRef.current = null;
        }
        if (!active) {
          setPeerStripCursor(null);
          return;
        }
        setPeerStripCursor({ x, y, active: true, name: name || 'Friend' });
        peerCursorTimerRef.current = setTimeout(() => {
          setPeerStripCursor(null);
        }, 4000);
      });

      socket.on('chat-message', (msg) => {
        setMessages((prev) => [
          ...prev,
          {
            ...msg,
            system: Boolean(msg.system),
            isMine: msg.senderId === socket.id,
            replyTo: msg.replyTo || null,
            reactions: msg.reactions || {},
          },
        ]);
      });

      socket.on('message-reaction-updated', ({ messageId, reactions }) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, reactions: reactions || {} } : m))
        );
      });

      socket.on('peer-left', () => {
        setPeerCount(1);
        setRemoteNickname('Friend');
        setSwapRequest(null);
        setPeerStripCursor(null);
        closePeerConnection();
        closeScreenPeerConnection();
      });

      socket.on('room-full', () => {
        setRoomError('Room full (2/2).');
      });
    }

    startRoomSession();

    return () => {
      cancelled = true;
      captureRunIdRef.current += 1;
      if (peerCursorTimerRef.current) {
        clearTimeout(peerCursorTimerRef.current);
        peerCursorTimerRef.current = null;
      }
      closePeerConnection();
      closeScreenPeerConnection();
      if (localScreenStreamRef.current) {
        localScreenStreamRef.current.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
        localScreenStreamRef.current = null;
      }
      setIsSharingScreen(false);
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
    };
  }, [
    roomId,
    applyShotCount,
    closePeerConnection,
    closeScreenPeerConnection,
    createPeerConnection,
    createScreenPeerConnection,
    flushPendingCandidates,
    flushPendingScreenCandidates,
    runSingleShot,
    sendScreenOfferToPeer,
    stopScreenShare,
  ]);

  const enterRoom = (targetId) => {
    const cleanId = targetId.trim().toUpperCase();
    if (!cleanId) return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', cleanId);
    window.history.pushState({}, '', url);
    setCapturedShots([null, null, null, null]);
    setLastCapturedSlot(null);
    setActiveSlot(null);
    setActiveFilterId('none');
    setStripFilter('per-shot');
    setPlacedStickers([]);
    setPeerStripCursor(null);
    setMessages([]);
    setShowEmojiPicker(false);
    setReplyingTo(null);
    setActiveReactionMsgId(null);
    setSwapRequest(null);
    setSidesSwapped(false);
    setRoomError('');
    setRoomId(cleanId);
    setActiveTab('room');
  };

  const handleCreateRoom = (e) => {
    e?.preventDefault();
    playCuteChime();
    enterRoom(generateRoomId());
  };

  const handleJoinByCode = (e) => {
    e.preventDefault();
    playCuteChime();
    enterRoom(joinCodeInput);
  };

  const handleLeaveRoom = () => {
    stopScreenShare(true);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.pushState({}, '', url);
    setCapturedShots([null, null, null, null]);
    setLastCapturedSlot(null);
    setActiveSlot(null);
    setActiveFilterId('none');
    setStripFilter('per-shot');
    setPlacedStickers([]);
    setPeerStripCursor(null);
    setIsCapturing(false);
    setCountdown(null);
    setPeerCount(0);
    setMessages([]);
    setShowEmojiPicker(false);
    setReplyingTo(null);
    setActiveReactionMsgId(null);
    setSwapRequest(null);
    setSidesSwapped(false);
    setRoomError('');
    setMediaError('');
    setScreenError('');
    setRoomId(null);
    setActiveTab('home');
  };

  const handleNicknameChange = (val) => {
    setNickname(val);
    if (roomId && socketRef.current && socketConnected) {
      socketRef.current.emit('update-nickname', { roomId, nickname: val });
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleChangeShotCount = (count) => {
    if (isCapturing) return;
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('set-shot-count', { roomId, shotCount: count });
    } else {
      applyShotCount(count);
    }
  };

  const handleSnapSlot = (slotIndex) => {
    if (isCapturing || mediaError) return;
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('snap-shot', {
        roomId,
        slotIndex,
        shotCount,
        filterId: activeFilterRef.current,
      });
    } else {
      runSingleShot(slotIndex, shotCount, 3, activeFilterRef.current);
    }
  };

  const handleResetAll = () => {
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('retake-booth', { roomId });
    } else {
      captureRunIdRef.current += 1;
      setIsCapturing(false);
      setActiveSlot(null);
      setLastCapturedSlot(null);
      setCountdown(null);
      setCapturedShots(Array(shotCount).fill(null));
      setPlacedStickers([]);
      setStripFilter('per-shot');
      setPeerStripCursor(null);
    }
  };

  const handleActiveFilterChange = (nextFilterId) => {
    playCutePop();
    setActiveFilterId(nextFilterId);
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('set-filter', { roomId, filterId: nextFilterId });
    }
  };

  const handleShotFilterChange = (slotIndex, nextFilterId) => {
    playCutePop();
    setCapturedShots((prev) =>
      prev.map((shot, idx) => {
        if (idx !== slotIndex || !shot) return shot;
        const src = typeof shot === 'string' ? shot : shot.src;
        return { src, filterId: nextFilterId };
      })
    );
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('set-slot-filter', {
        roomId,
        slotIndex,
        filterId: nextFilterId,
      });
    }
  };

  const handleStripFilterChange = (nextFilterId) => {
    playCutePop();
    setStripFilter(nextFilterId);
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('set-strip-filter', { roomId, filterId: nextFilterId });
    }
  };

  const handleStickerAdd = (sticker) => {
    setPlacedStickers((prev) => [...prev, sticker]);
    if (socketRef.current && socketConnected) {
      if (sticker.stickerId?.startsWith('custom-')) {
        const matched = customStickers.find((c) => c.id === sticker.stickerId);
        if (matched) {
          socketRef.current.emit('custom-sticker-add', { roomId, customSticker: matched });
        }
      }
      socketRef.current.emit('sticker-add', { roomId, sticker });
    }
  };

  const handleCustomStickerAdd = (customSticker) => {
    if (!customSticker?.id) return;
    setCustomStickers((prev) => {
      const exists = prev.some((c) => c.id === customSticker.id);
      return exists
        ? prev.map((c) => (c.id === customSticker.id ? customSticker : c))
        : [...prev, customSticker].slice(-16);
    });
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('custom-sticker-add', { roomId, customSticker });
    }
  };

  const handleCustomStickerDelete = (id) => {
    setCustomStickers((prev) => prev.filter((c) => c.id !== id));
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('custom-sticker-delete', { roomId, id });
    }
  };

  const handleStickerUpdate = (uid, patch, forceImmediate = false) => {
    setPlacedStickers((prev) =>
      prev.map((s) => (s.uid === uid ? { ...s, ...patch } : s))
    );
    if (!socketRef.current || !socketConnected) return;
    const now = Date.now();
    if (forceImmediate || now - lastStickerEmitRef.current >= 30) {
      lastStickerEmitRef.current = now;
      socketRef.current.emit('sticker-update', { roomId, uid, patch });
    }
  };

  const handleStickerDelete = (uid) => {
    setPlacedStickers((prev) => prev.filter((s) => s.uid !== uid));
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('sticker-delete', { roomId, uid });
    }
  };

  const handleStickersClear = () => {
    setPlacedStickers([]);
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('stickers-clear', { roomId });
    }
  };

  const handleStripCursorMove = ({ x, y, active }) => {
    if (!socketRef.current || !socketConnected) return;
    const now = Date.now();
    if (!active || now - lastCursorEmitRef.current >= 33) {
      lastCursorEmitRef.current = now;
      socketRef.current.emit('strip-cursor', { roomId, x, y, active });
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('chat-message', {
        roomId,
        text: trimmed,
        replyTo: replyingTo,
      });
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now()),
          senderName: nickname || 'You',
          text: trimmed,
          replyTo: replyingTo,
          reactions: {},
          isMine: true,
          timestamp: Date.now(),
        },
      ]);
    }
    setChatInput('');
    setReplyingTo(null);
    setShowEmojiPicker(false);
  };

  const handleInsertEmoji = (emoji) => {
    playCutePop();
    setChatInput((prev) => (prev + emoji).slice(0, 500));
    chatInputRef.current?.focus({ preventScroll: true });
  };

  const handleToggleReaction = (messageId, emoji) => {
    playCutePop();
    setActiveReactionMsgId(null);
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('toggle-reaction', { roomId, messageId, emoji });
    } else {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          const prevReactions = m.reactions || {};
          const existing = prevReactions[emoji] || [];
          const hasMine = existing.includes('local');
          const nextUsers = hasMine
            ? existing.filter((u) => u !== 'local')
            : [...existing, 'local'];
          const nextReactions = { ...prevReactions };
          if (nextUsers.length === 0) {
            delete nextReactions[emoji];
          } else {
            nextReactions[emoji] = nextUsers;
          }
          return { ...m, reactions: nextReactions };
        })
      );
    }
  };

  const handleRequestSwap = () => {
    playCutePop();
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('request-swap', { roomId });
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-sys`,
          system: true,
          text: 'Wait for your friend to join to swap sides!',
          timestamp: Date.now(),
        },
      ]);
    }
  };

  const handleRespondSwap = (accept) => {
    playCutePop();
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('respond-swap', { roomId, accept });
    }
  };

  const handleCancelSwap = () => {
    playCutePop();
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('cancel-swap', { roomId });
    } else {
      setSwapRequest(null);
    }
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micEnabled;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
  };

  const toggleCam = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camEnabled;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  };

  const toggleScreenShare = async () => {
    if (isSharingScreen) {
      playCutePop();
      stopScreenShare(true);
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setScreenError('Screen sharing is not supported in this browser.');
      return;
    }

    setScreenError('');
    try {
      let screenStream;
      try {
        screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: 'always', frameRate: { ideal: 30 } },
          audio: true,
        });
      } catch (firstErr) {
        if (firstErr.name === 'NotFoundError' || firstErr.name === 'OverconstrainedError') {
          screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false,
          });
        } else {
          throw firstErr;
        }
      }

      closeScreenPeerConnection();
      localScreenStreamRef.current = screenStream;
      setScreenSharerName(nicknameRef.current.trim() || 'You');
      setIsSharingScreen(true);
      playCutePop();

      const [videoTrack] = screenStream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenShare(true);
        };
      }

      if (socketRef.current && peerCountRef.current >= 2) {
        await sendScreenOfferToPeer(socketRef.current, roomId);
      }
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'AbortError') {
        return;
      }
      setScreenError(`Could not share screen: ${err.message}`);
    }
  };

  const handleFullscreenScreen = () => {
    const el = screenVideoRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.();
      } else {
        el.requestFullscreen?.();
      }
    } catch {
      // Ignore fullscreen errors
    }
  };

  const statusBadge = () => {
    if (!roomId) return <span className="cute-badge">Ready</span>;
    if (roomError) return <span className="cute-badge err">Room Full</span>;
    if (mediaError) return <span className="cute-badge err">No Cam</span>;
    if (!socketConnected) return <span className="cute-badge warn">Syncing...</span>;
    if (peerCount < 2) return <span className="cute-badge warn">1/2 Waiting</span>;
    if (rtcState === 'connected') return <span className="cute-badge ok">2/2 Live</span>;
    return <span className="cute-badge warn">Connecting</span>;
  };

  const switchTab = (tab) => {
    if (tab === activeTab) return;
    playCutePop();
    setActiveTab(tab);
  };

  const toggleSfx = () => {
    const next = !sfxMutedState;
    setSfxMutedState(next);
    setSfxMuted(next);
    if (!next) playCutePop();
  };

  return (
    <div className="app">
      <FloatingBlossoms />

      <header className="cute-nav-wrap">
        <nav className="cute-nav" aria-label="Main navigation">
          <div className="cute-brand">
            <SakuraFlower size={22} />
            <span>Bunny Booth</span>
          </div>

          <div className="cute-nav-pills">
            <button
              type="button"
              className={`nav-pill ${activeTab === 'home' ? 'active' : ''}`}
              onClick={() => switchTab('home')}
            >
              <Home size={15} />
              <span>Home</span>
            </button>

            <button
              type="button"
              className={`nav-pill ${activeTab === 'room' ? 'active' : ''}`}
              onClick={() => switchTab('room')}
            >
              <Users size={15} />
              <span>Room</span>
            </button>

            <button
              type="button"
              className={`nav-pill ${activeTab === 'about' ? 'active' : ''}`}
              onClick={() => switchTab('about')}
            >
              <Info size={15} />
              <span>About</span>
            </button>
          </div>

          <div className="cute-nav-right">
            {statusBadge()}
            <button
              type="button"
              className="btn-icon-round"
              onClick={toggleSfx}
              title={sfxMutedState ? 'Unmute sounds' : 'Mute sounds'}
              aria-label={sfxMutedState ? 'Unmute sounds' : 'Mute sounds'}
            >
              {sfxMutedState ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          </div>
        </nav>
      </header>

      {activeTab === 'home' && (
        <section className="cute-card-stage">
          <div className="cute-card cute-home">
            <PeekingBunny className="card-bunny" />
            <SakuraFlower size={28} className="corner-flower tl" petalColor="#ffb8d6" />
            <DaisyFlower size={26} className="corner-flower tr" />

            <h1 className="cute-title">Bunny Booth</h1>
            <p className="cute-subtitle">Take cute photo strips together</p>

            <form className="cute-form" onSubmit={handleCreateRoom}>
              <div className="cute-input-pill">
                <User size={16} />
                <input
                  type="text"
                  maxLength={18}
                  value={nickname}
                  onChange={(e) => handleNicknameChange(e.target.value)}
                  placeholder="Your nickname"
                  aria-label="Nickname"
                  className="cute-input-bare"
                />
              </div>

              <div className="cute-home-actions">
                <button type="submit" className="btn btn-primary btn-lg">
                  <Camera size={17} />
                  <span>{roomId ? 'New Room' : 'Create Room'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => switchTab('room')}
                >
                  <Link2 size={15} />
                  <span>{roomId ? 'Back to Room' : 'Join with Code'}</span>
                </button>
              </div>
            </form>

            <DaisyFlower size={22} className="corner-flower bl" />
            <SakuraFlower size={24} className="corner-flower br" petalColor="#ffcce2" />
          </div>
        </section>
      )}

      {activeTab === 'about' && (
        <section className="cute-card-stage">
          <div className="cute-card cute-about">
            <PeekingBunny className="card-bunny" />
            <SakuraFlower size={26} className="corner-flower tl" petalColor="#ffb8d6" />
            <DaisyFlower size={24} className="corner-flower tr" />

            <h2 className="cute-heading">How It Works</h2>
            <div className="about-grid">
              <div className="about-step-card">
                <span className="step-num">1</span>
                <Home size={20} />
                <strong>Create</strong>
                <span>Set your nickname &amp; open a room</span>
              </div>
              <div className="about-step-card">
                <span className="step-num">2</span>
                <Link2 size={20} />
                <strong>Invite</strong>
                <span>Send your link to a friend</span>
              </div>
              <div className="about-step-card">
                <span className="step-num">3</span>
                <Camera size={20} />
                <strong>Snap</strong>
                <span>Pose, retake &amp; save your strip</span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={handleCreateRoom}
            >
              <Camera size={17} />
              <span>Create Room</span>
            </button>
          </div>
        </section>
      )}

      {activeTab === 'room' && !roomId && (
        <section className="cute-card-stage">
          <div className="cute-card cute-home">
            <PeekingBunny className="card-bunny" />
            <DaisyFlower size={26} className="corner-flower tl" />
            <SakuraFlower size={26} className="corner-flower tr" petalColor="#ffb8d6" />

            <h2 className="cute-heading">Join a Room</h2>
            <p className="cute-subtitle">Enter a room code or start a new one</p>

            <form className="cute-form" onSubmit={handleJoinByCode}>
              <div className="cute-input-pill">
                <User size={16} />
                <input
                  type="text"
                  maxLength={18}
                  value={nickname}
                  onChange={(e) => handleNicknameChange(e.target.value)}
                  placeholder="Your nickname"
                  aria-label="Nickname"
                  className="cute-input-bare"
                />
              </div>

              <div className="cute-input-pill">
                <Link2 size={16} />
                <input
                  type="text"
                  maxLength={10}
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="Room code (e.g. A1B2C3)"
                  aria-label="Room code"
                  className="cute-input-bare"
                />
              </div>

              <div className="cute-home-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!joinCodeInput.trim()}
                >
                  <span>Join Room</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleCreateRoom}
                >
                  <Camera size={15} />
                  <span>New Room</span>
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {roomId && (
        <main className={`cute-studio-wrap ${activeTab !== 'room' ? 'hidden-view' : ''}`}>
          <div className="cute-card cute-studio">
            <PeekingBunny className="card-bunny" />
            <SakuraFlower size={26} className="corner-flower tl" petalColor="#ffb8d6" />
            <DaisyFlower size={24} className="corner-flower tr" />

            {roomError ? (
              <div className="cute-room-full">
                <h2 className="cute-heading">Room Full</h2>
                <p className="cute-subtitle">{roomError}</p>
                <button className="btn btn-primary" onClick={handleCreateRoom}>
                  <Camera size={16} />
                  <span>New Room</span>
                </button>
              </div>
            ) : (
              <>
                <div className="studio-top-strip">
                  <div className="share-pill">
                    <Link2 size={15} />
                    <code>{shareUrl}</code>
                    <button className="btn btn-secondary btn-sm" onClick={handleCopyLink}>
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <div className="nick-pill">
                    <User size={15} />
                    <input
                      type="text"
                      maxLength={18}
                      value={nickname}
                      onChange={(e) => handleNicknameChange(e.target.value)}
                      placeholder="Nickname"
                      className="cute-input-bare nick-inline"
                      aria-label="Your nickname"
                    />
                  </div>

                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={handleLeaveRoom}
                    title="Leave Room"
                  >
                    <LogOut size={14} />
                    <span>Leave</span>
                  </button>
                </div>

                {mediaError && (
                  <div className="error-banner">
                    <span>{mediaError}</span>
                  </div>
                )}

                {screenError && (
                  <div className="error-banner">
                    <span>{screenError}</span>
                  </div>
                )}

                <div className="booth-workspace">
                  <div className="stage-column">
                    <div className="booth-stage">
                      {(isSharingScreen || remoteScreenActive) && (
                        <div className="screen-share-stage">
                          <div className="screen-share-bar">
                            <span className="screen-live-pill">LIVE</span>
                            <span className="screen-share-title">
                              {isSharingScreen ? 'Your Screen' : `${screenSharerName}'s Screen`}
                            </span>
                            <div className="screen-share-actions">
                              <button
                                type="button"
                                className="btn-icon-round"
                                onClick={handleFullscreenScreen}
                                title="Fullscreen"
                                aria-label="Fullscreen"
                              >
                                <Maximize2 size={14} />
                              </button>
                              {isSharingScreen && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => stopScreenShare(true)}
                                >
                                  <MonitorOff size={13} />
                                  <span>Stop</span>
                                </button>
                              )}
                            </div>
                          </div>
                          <video
                            ref={screenVideoRef}
                            autoPlay
                            playsInline
                            muted={isSharingScreen}
                            className="screen-share-video"
                          />
                        </div>
                      )}

                      <div className="booth-grid">
                        <div className="video-tile" style={{ order: isLocalOnLeft ? 1 : 2 }}>
                          <video
                            ref={localVideoRef}
                            autoPlay
                            playsInline
                            muted
                            className={mirrored ? 'video-mirrored' : ''}
                            style={{
                              filter: activeFilter.css !== 'none' ? activeFilter.css : undefined,
                            }}
                          />
                          {activeFilter.tint && (
                            <div
                              className="video-filter-tint"
                              style={{ background: activeFilter.tint }}
                            />
                          )}
                          <span className="video-label">{displayLocalName}</span>
                        </div>

                        <div className="video-tile" style={{ order: isLocalOnLeft ? 2 : 1 }}>
                          <video
                            ref={remoteVideoRef}
                            autoPlay
                            playsInline
                            className="video-mirrored"
                            style={{
                              filter: activeFilter.css !== 'none' ? activeFilter.css : undefined,
                            }}
                          />
                          {activeFilter.tint && (
                            <div
                              className="video-filter-tint"
                              style={{ background: activeFilter.tint }}
                            />
                          )}
                          {!hasRemoteStream && (
                            <div className="video-waiting">
                              <BunnyWaitingArt />
                              <strong>{remoteNickname}</strong>
                              <span>{peerCount === 2 ? 'Connecting...' : 'Waiting for friend...'}</span>
                            </div>
                          )}
                          <span className="video-label">{remoteNickname}</span>
                        </div>
                      </div>

                      {countdown !== null && (
                        <div className="countdown-overlay">
                          <span className="shot-pill">
                            Shot {(activeSlot ?? 0) + 1} of {shotCount}
                          </span>
                          <div className="countdown-number">{countdown}</div>
                        </div>
                      )}

                      {flashActive && <div className="flash-overlay" />}
                    </div>

                    <div className="controls-bar">
                      <div className="shot-picker">
                        <button
                          className={`btn btn-sm ${shotCount === 3 ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => handleChangeShotCount(3)}
                          disabled={isCapturing}
                        >
                          3 Cuts
                        </button>
                        <button
                          className={`btn btn-sm ${shotCount === 4 ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => handleChangeShotCount(4)}
                          disabled={isCapturing}
                        >
                          4 Cuts
                        </button>
                      </div>

                      {nextEmptySlot !== -1 && (
                        <button
                          className="btn btn-primary"
                          onClick={() => handleSnapSlot(nextEmptySlot)}
                          disabled={isCapturing || Boolean(mediaError)}
                        >
                          <Camera size={16} />
                          <span>
                            {isCapturing
                              ? `Snapping #${(activeSlot ?? 0) + 1}...`
                              : `Snap #${nextEmptySlot + 1}`}
                          </span>
                        </button>
                      )}

                      {lastCapturedSlot !== null && !isCapturing && (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleSnapSlot(lastCapturedSlot)}
                          disabled={Boolean(mediaError)}
                        >
                          <RotateCcw size={14} />
                          <span>Retake #{lastCapturedSlot + 1}</span>
                        </button>
                      )}

                      {capturedShots.some(Boolean) && !isCapturing && (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={handleResetAll}
                          title="Clear all shots"
                        >
                          <Trash2 size={14} />
                          <span>Clear</span>
                        </button>
                      )}

                      <button
                        className="btn-icon-round"
                        onClick={toggleMic}
                        title={micEnabled ? 'Mute' : 'Unmute'}
                      >
                        {micEnabled ? <Mic size={16} /> : <MicOff size={16} />}
                      </button>

                      <button
                        className="btn-icon-round"
                        onClick={toggleCam}
                        title={camEnabled ? 'Camera Off' : 'Camera On'}
                      >
                        {camEnabled ? <Video size={16} /> : <VideoOff size={16} />}
                      </button>

                      <button
                        className={`btn-icon-round ${mirrored ? 'active' : ''}`}
                        onClick={() => setMirrored((m) => !m)}
                        title="Mirror Camera"
                      >
                        <FlipHorizontal size={16} />
                      </button>

                      <button
                        className={`btn-icon-round ${isSharingScreen ? 'active' : ''}`}
                        onClick={toggleScreenShare}
                        title={isSharingScreen ? 'Stop Sharing Screen' : 'Share Screen'}
                        aria-label={isSharingScreen ? 'Stop Sharing Screen' : 'Share Screen'}
                      >
                        {isSharingScreen ? <MonitorOff size={16} /> : <MonitorUp size={16} />}
                      </button>

                      <button
                        className={`btn-icon-round ${swapRequest ? 'active' : ''}`}
                        onClick={handleRequestSwap}
                        title="Swap Camera Sides"
                        aria-label="Swap Camera Sides"
                      >
                        <ArrowLeftRight size={16} />
                      </button>
                    </div>

                    <div className="booth-filter-row">
                      <FilterDropdown
                        value={activeFilterId}
                        onChange={handleActiveFilterChange}
                        options={PHOTO_FILTERS}
                        ariaLabel="Shot filter"
                        hint="Synced for both cameras"
                      />
                    </div>
                  </div>

                  <aside className="chat-panel">
                    <div className="chat-header">
                      <MessageSquare size={15} />
                      <h3>Chat</h3>
                      <SakuraFlower size={16} className="chat-flower" petalColor="#ffb8d6" />
                    </div>

                    {swapRequest && (
                      <div className="swap-confirm-tab">
                        {swapRequest.isMine ? (
                          <>
                            <span className="swap-confirm-text">
                              Waiting for friend to agree...
                            </span>
                            <div className="swap-confirm-actions">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={handleCancelSwap}
                              >
                                Cancel
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <span className="swap-confirm-text">
                              {swapRequest.fromName} wants to swap sides!
                            </span>
                            <div className="swap-confirm-actions">
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleRespondSwap(true)}
                              >
                                Agree
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleRespondSwap(false)}
                              >
                                Decline
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    <div className="chat-messages" ref={chatMessagesRef}>
                      {messages.length === 0 ? (
                        <p className="chat-empty">Say hi to your friend!</p>
                      ) : (
                        messages.map((msg) => {
                          if (msg.system) {
                            return (
                              <div key={msg.id} className="chat-system-pill">
                                {msg.text}
                              </div>
                            );
                          }
                          const msgSender = msg.isMine
                            ? displayLocalName
                            : msg.senderName || remoteNickname;
                          const reactionEntries = Object.entries(msg.reactions || {}).filter(
                            ([, users]) => Array.isArray(users) && users.length > 0
                          );
                          const mySocketId = socketRef.current?.id || 'local';

                          return (
                            <div
                              key={msg.id}
                              className={`chat-msg-row ${msg.isMine ? 'mine' : 'theirs'}`}
                            >
                              <div className={`chat-bubble ${msg.isMine ? 'mine' : 'theirs'}`}>
                                {msg.replyTo && (
                                  <div className="chat-reply-quote">
                                    <strong>{msg.replyTo.senderName}</strong>
                                    <span>{msg.replyTo.text}</span>
                                  </div>
                                )}
                                <div className="chat-meta">
                                  <strong>{msgSender}</strong>
                                  <span>{formatChatTime(msg.timestamp)}</span>
                                </div>
                                <p>{msg.text}</p>
                                <div className="chat-msg-actions">
                                  <button
                                    type="button"
                                    className="chat-action-btn"
                                    onClick={() => {
                                      setReplyingTo({
                                        id: msg.id,
                                        senderName: msgSender,
                                        text: msg.text.slice(0, 120),
                                      });
                                      chatInputRef.current?.focus({ preventScroll: true });
                                    }}
                                    aria-label="Reply to message"
                                    title="Reply"
                                  >
                                    <Reply size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    className="chat-action-btn"
                                    onClick={() =>
                                      setActiveReactionMsgId((prev) =>
                                        prev === msg.id ? null : msg.id
                                      )
                                    }
                                    aria-label="React to message"
                                    title="React"
                                  >
                                    <Smile size={12} />
                                  </button>
                                </div>
                              </div>

                              {activeReactionMsgId === msg.id && (
                                <div className="reaction-picker">
                                  {REACTION_EMOJIS.map((em) => (
                                    <button
                                      key={em}
                                      type="button"
                                      className="reaction-choice-btn"
                                      onClick={() => handleToggleReaction(msg.id, em)}
                                    >
                                      {em}
                                    </button>
                                  ))}
                                </div>
                              )}

                              {reactionEntries.length > 0 && (
                                <div className="chat-reactions">
                                  {reactionEntries.map(([em, users]) => (
                                    <button
                                      key={em}
                                      type="button"
                                      className={`reaction-pill ${
                                        users.includes(mySocketId) ? 'reacted' : ''
                                      }`}
                                      onClick={() => handleToggleReaction(msg.id, em)}
                                    >
                                      <span>{em}</span>
                                      <span>{users.length}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="chat-form-wrap">
                      {replyingTo && (
                        <div className="chat-reply-bar">
                          <span className="chat-reply-bar-text">
                            Replying to <strong>{replyingTo.senderName}</strong>: {replyingTo.text}
                          </span>
                          <button
                            type="button"
                            className="chat-reply-cancel"
                            onClick={() => setReplyingTo(null)}
                            aria-label="Cancel reply"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      )}

                      {showEmojiPicker && (
                        <div className="emoji-popover" role="dialog" aria-label="Quick emoji picker">
                          {QUICK_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              className="emoji-grid-btn"
                              onClick={() => handleInsertEmoji(em)}
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}

                      <form className="chat-form" onSubmit={handleSendMessage}>
                        <button
                          type="button"
                          className={`chat-emoji-btn ${showEmojiPicker ? 'active' : ''}`}
                          onClick={() => setShowEmojiPicker((v) => !v)}
                          aria-label="Quick emojis"
                          title="Quick emojis"
                        >
                          <Smile size={16} />
                        </button>
                        <input
                          ref={chatInputRef}
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          placeholder="Write a note..."
                          maxLength={500}
                          className="text-input"
                        />
                        <button
                          type="submit"
                          className="btn btn-primary btn-sm"
                          disabled={!chatInput.trim()}
                          aria-label="Send"
                        >
                          <Send size={14} />
                        </button>
                      </form>
                    </div>
                  </aside>
                </div>

                <section className="captured-section">
                  <div className="captured-header">
                    <h3>
                      Shots ({capturedShots.filter(Boolean).length}/{shotCount})
                    </h3>
                  </div>
                  <div className="captured-grid">
                    {capturedShots.map((shot, idx) => {
                      const shotSrc = typeof shot === 'string' ? shot : shot?.src;
                      const shotFilterId =
                        typeof shot === 'object' && shot ? shot.filterId || 'none' : 'none';
                      const shotFilter = getFilterById(shotFilterId);

                      return (
                        <div className="captured-card" key={idx}>
                          {shotSrc ? (
                            <>
                              <div className="captured-img-wrap">
                                <img
                                  src={shotSrc}
                                  alt={`Shot ${idx + 1}`}
                                  style={{
                                    filter:
                                      shotFilter.css !== 'none' ? shotFilter.css : undefined,
                                  }}
                                />
                                {shotFilter.tint && (
                                  <div
                                    className="video-filter-tint"
                                    style={{ background: shotFilter.tint }}
                                  />
                                )}
                              </div>
                              <span className="shot-badge">#{idx + 1}</span>
                              <select
                                className="slot-filter-select"
                                aria-label={`Shot ${idx + 1} filter`}
                                value={shotFilterId}
                                onChange={(e) => handleShotFilterChange(idx, e.target.value)}
                              >
                                {PHOTO_FILTERS.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                className="slot-action-btn"
                                onClick={() => handleSnapSlot(idx)}
                                disabled={isCapturing || Boolean(mediaError)}
                              >
                                <RotateCcw size={13} />
                                <span>Retake</span>
                              </button>
                            </>
                          ) : (
                            <div className="empty-shot-slot">
                              <span>#{idx + 1}</span>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleSnapSlot(idx)}
                                disabled={isCapturing || Boolean(mediaError)}
                              >
                                <Camera size={14} />
                                <span>Snap</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                {allShotsDone && !isCapturing && (
                  <PhotoStrip
                    frames={capturedShots}
                    localName={leftName}
                    remoteName={rightName}
                    stripFilter={stripFilter}
                    onStripFilterChange={handleStripFilterChange}
                    placedStickers={placedStickers}
                    onStickerAdd={handleStickerAdd}
                    onStickerUpdate={handleStickerUpdate}
                    onStickerDelete={handleStickerDelete}
                    onStickersClear={handleStickersClear}
                    customStickers={customStickers}
                    onCustomStickerAdd={handleCustomStickerAdd}
                    onCustomStickerDelete={handleCustomStickerDelete}
                    peerCursor={peerStripCursor}
                    onCursorMove={handleStripCursorMove}
                  />
                )}
              </>
            )}
          </div>
        </main>
      )}
    </div>
  );
}

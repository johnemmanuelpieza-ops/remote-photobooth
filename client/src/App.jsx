import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Camera,
  Check,
  Copy,
  FlipHorizontal,
  Home,
  Info,
  Link2,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  User,
  Users,
  Video,
  VideoOff,
} from './icons.jsx';
import PhotoStrip from './PhotoStrip.jsx';
import {
  playPs2Confirm,
  playPs2Hover,
  playTone,
  playTvChannelSwitch,
  setSfxMuted,
} from './sound.js';

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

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

export default function App() {
  const initialRoom = useMemo(() => getRoomFromUrl(), []);
  const [activeTab, setActiveTab] = useState(() => (initialRoom ? 'room' : 'home'));
  const [roomId, setRoomId] = useState(initialRoom);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [tvStatic, setTvStatic] = useState(false);
  const [mutedSfx, setMutedSfx] = useState(false);

  const [nickname, setNickname] = useState(() => localStorage.getItem('booth_nick') || 'Player 1');
  const [remoteNickname, setRemoteNickname] = useState('Player 2');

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

  // Shot-by-shot state
  const [shotCount, setShotCount] = useState(4);
  const [capturedShots, setCapturedShots] = useState([null, null, null, null]);
  const [activeSlot, setActiveSlot] = useState(null);
  const [lastCapturedSlot, setLastCapturedSlot] = useState(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [flashActive, setFlashActive] = useState(false);

  // Chat state
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');

  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const mirroredRef = useRef(mirrored);
  const nicknameRef = useRef(nickname);
  const captureRunIdRef = useRef(0);
  const chatEndRef = useRef(null);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

  useEffect(() => {
    nicknameRef.current = nickname;
    localStorage.setItem('booth_nick', nickname);
  }, [nickname]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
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

  const captureSingleFrame = useCallback(() => {
    const canvas = document.createElement('canvas');
    const tileW = 640;
    const tileH = 480;
    const gap = 12;
    canvas.width = tileW * 2 + gap;
    canvas.height = tileH;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2b213a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const localVideo = localVideoRef.current;
    const remoteVideo = remoteVideoRef.current;

    if (localVideo && localVideo.readyState >= 2) {
      drawVideoCover(ctx, localVideo, 0, 0, tileW, tileH, mirroredRef.current);
    }

    const drewRemote =
      remoteVideo &&
      remoteVideo.readyState >= 2 &&
      drawVideoCover(ctx, remoteVideo, tileW + gap, 0, tileW, tileH, true);

    if (!drewRemote) {
      ctx.fillStyle = '#3b2d52';
      ctx.fillRect(tileW + gap, 0, tileW, tileH);
      ctx.fillStyle = '#f9a8d4';
      ctx.font = '700 22px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WAITING...', tileW + gap + tileW / 2, tileH / 2);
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
    async (slotIndex, count, countdownSeconds = 3) => {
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
      setCapturedShots((prev) => {
        const next = Array(count).fill(null);
        for (let i = 0; i < Math.min(prev.length, count); i += 1) {
          next[i] = prev[i];
        }
        next[slotIndex] = frameUrl;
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

      socket.on('room-joined', ({ peerCount: count, peerNickname }) => {
        setPeerCount(count);
        if (peerNickname) setRemoteNickname(peerNickname);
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

      socket.on('shot-count-updated', ({ shotCount: count }) => {
        applyShotCount(count);
      });

      socket.on('shot-countdown-started', ({ slotIndex, shotCount: count, countdownSeconds }) => {
        applyShotCount(count);
        runSingleShot(slotIndex, count, countdownSeconds);
      });

      socket.on('booth-reset', () => {
        captureRunIdRef.current += 1;
        setIsCapturing(false);
        setActiveSlot(null);
        setLastCapturedSlot(null);
        setCountdown(null);
        setFlashActive(false);
        setCapturedShots((prev) => Array(prev.length).fill(null));
      });

      socket.on('chat-message', (msg) => {
        setMessages((prev) => [
          ...prev,
          {
            ...msg,
            isMine: msg.senderId === socket.id,
          },
        ]);
      });

      socket.on('peer-left', () => {
        setPeerCount(1);
        setRemoteNickname('Player 2');
        closePeerConnection();
      });

      socket.on('room-full', () => {
        setRoomError('Room full (2/2).');
      });
    }

    startRoomSession();

    return () => {
      cancelled = true;
      captureRunIdRef.current += 1;
      closePeerConnection();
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
    createPeerConnection,
    flushPendingCandidates,
    runSingleShot,
  ]);

  const enterRoom = (targetId) => {
    const cleanId = targetId.trim().toUpperCase();
    if (!cleanId) return;
    playPs2Confirm();
    const url = new URL(window.location.href);
    url.searchParams.set('room', cleanId);
    window.history.pushState({}, '', url);
    setCapturedShots([null, null, null, null]);
    setLastCapturedSlot(null);
    setActiveSlot(null);
    setMessages([]);
    setRoomError('');
    setRoomId(cleanId);
    setActiveTab('room');
  };

  const switchChannel = (tab) => {
    if (tab === activeTab) return;
    playTvChannelSwitch();
    setTvStatic(true);
    setActiveTab(tab);
    setTimeout(() => setTvStatic(false), 220);
  };

  const toggleSfx = () => {
    const next = !mutedSfx;
    setMutedSfx(next);
    setSfxMuted(next);
  };

  const handleCreateRoom = (e) => {
    e?.preventDefault();
    enterRoom(generateRoomId());
  };

  const handleJoinByCode = (e) => {
    e.preventDefault();
    enterRoom(joinCodeInput);
  };

  const handleLeaveRoom = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.pushState({}, '', url);
    setCapturedShots([null, null, null, null]);
    setLastCapturedSlot(null);
    setActiveSlot(null);
    setIsCapturing(false);
    setCountdown(null);
    setPeerCount(0);
    setMessages([]);
    setRoomError('');
    setMediaError('');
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
      socketRef.current.emit('snap-shot', { roomId, slotIndex, shotCount });
    } else {
      runSingleShot(slotIndex, shotCount, 3);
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
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('chat-message', { roomId, text: trimmed });
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now()),
          senderName: nickname || 'You',
          text: trimmed,
          isMine: true,
          timestamp: Date.now(),
        },
      ]);
    }
    setChatInput('');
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

  const statusBadge = () => {
    if (!roomId) return <span className="badge">IDLE</span>;
    if (roomError) return <span className="badge err">FULL</span>;
    if (mediaError) return <span className="badge err">NO CAM</span>;
    if (!socketConnected) return <span className="badge warn">SYNC...</span>;
    if (peerCount < 2) return <span className="badge warn">1/2</span>;
    if (rtcState === 'connected') return <span className="badge ok">2/2 LIVE</span>;
    return <span className="badge warn">LINKING</span>;
  };

  const displayLocalName = nickname.trim() || 'Player 1';
  const showTvView = activeTab !== 'room' || !roomId;
  const channelLabel =
    activeTab === 'home' ? 'CH 01 // HOME' : activeTab === 'room' ? 'CH 02 // ROOM' : 'CH 03 // ABOUT';

  return (
    <div className="app">
      {!showTvView && (
        <nav className="navbar">
          <div className="brand">
            <span className="brand-icon">
              <Camera size={18} />
            </span>
            <h1>PIXEL BOOTH</h1>
          </div>

          <div className="nav-links">
            <button
              type="button"
              className={`nav-btn ${activeTab === 'home' ? 'active' : ''}`}
              onClick={() => switchChannel('home')}
              onMouseEnter={playPs2Hover}
            >
              <Home size={15} />
              <span>HOME</span>
            </button>

            <button
              type="button"
              className={`nav-btn ${activeTab === 'room' ? 'active' : ''}`}
              onClick={() => switchChannel('room')}
              onMouseEnter={playPs2Hover}
            >
              <Users size={15} />
              <span>ROOM</span>
              {roomId && <span className="live-dot" title="Active Room" />}
            </button>

            <button
              type="button"
              className={`nav-btn ${activeTab === 'about' ? 'active' : ''}`}
              onClick={() => switchChannel('about')}
              onMouseEnter={playPs2Hover}
            >
              <Info size={15} />
              <span>ABOUT</span>
            </button>
          </div>

          <div className="nav-status">{statusBadge()}</div>
        </nav>
      )}

      {showTvView && (
        <div className="tv-stage">
          <div className="tv-antennas" aria-hidden="true">
            <span className="antenna antenna-left" />
            <span className="antenna antenna-right" />
          </div>

          <div className="tv-cabinet">
            <div className="tv-bezel">
              <div className={`tv-screen ${tvStatic ? 'is-static' : ''}`}>
                {/* PS2-inspired drifting cosmic orbs */}
                <div className="ps2-bg" aria-hidden="true">
                  <span className="ps2-orb orb-1" />
                  <span className="ps2-orb orb-2" />
                  <span className="ps2-orb orb-3" />
                  <span className="ps2-orb orb-4" />
                  <span className="ps2-orb orb-5" />
                  <span className="ps2-ring" />
                </div>

                <div className="tv-osd">
                  <span className="osd-ch">{channelLabel}</span>
                  <span className="osd-brand">PIXEL BOOTH 2P</span>
                </div>

                <div className="tv-screen-content">
                  {activeTab === 'home' && (
                    <div className="ps2-menu">
                      <div className="ps2-title-wrap">
                        <span className="ps2-sub">MEMORY CARD // 2P LINK</span>
                        <h2 className="ps2-title">PIXEL BOOTH</h2>
                      </div>

                      <form className="ps2-form" onSubmit={handleCreateRoom}>
                        <div className="ps2-input-box">
                          <User size={16} />
                          <input
                            type="text"
                            maxLength={18}
                            value={nickname}
                            onChange={(e) => handleNicknameChange(e.target.value)}
                            placeholder="NICKNAME"
                            className="ps2-input"
                          />
                        </div>

                        <button
                          type="submit"
                          className="ps2-action-btn"
                          onMouseEnter={playPs2Hover}
                        >
                          <Camera size={16} />
                          <span>{roomId ? 'NEW BOOTH' : 'START BOOTH'}</span>
                        </button>
                      </form>
                    </div>
                  )}

                  {activeTab === 'room' && !roomId && (
                    <div className="ps2-menu">
                      <div className="ps2-title-wrap">
                        <span className="ps2-sub">LINK CABLE // JOIN</span>
                        <h2 className="ps2-title">JOIN ROOM</h2>
                      </div>

                      <form className="ps2-form" onSubmit={handleJoinByCode}>
                        <div className="ps2-input-box">
                          <User size={16} />
                          <input
                            type="text"
                            maxLength={18}
                            value={nickname}
                            onChange={(e) => handleNicknameChange(e.target.value)}
                            placeholder="NICKNAME"
                            className="ps2-input"
                          />
                        </div>

                        <div className="ps2-join-row">
                          <input
                            type="text"
                            maxLength={10}
                            value={joinCodeInput}
                            onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                            placeholder="CODE"
                            className="ps2-input ps2-code-input"
                          />
                          <button
                            type="submit"
                            className="ps2-action-btn"
                            disabled={!joinCodeInput.trim()}
                            onMouseEnter={playPs2Hover}
                          >
                            <span>JOIN</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {activeTab === 'about' && (
                    <div className="ps2-menu ps2-about">
                      <div className="ps2-title-wrap">
                        <span className="ps2-sub">SYSTEM MANUAL</span>
                        <h2 className="ps2-title">HOW TO PLAY</h2>
                      </div>

                      <div className="ps2-steps">
                        <div className="ps2-step" onMouseEnter={playPs2Hover}>
                          <Home size={18} />
                          <strong>01. CREATE</strong>
                          <span>Set name & open booth</span>
                        </div>
                        <div className="ps2-step" onMouseEnter={playPs2Hover}>
                          <Link2 size={18} />
                          <strong>02. INVITE</strong>
                          <span>Share link with friend</span>
                        </div>
                        <div className="ps2-step" onMouseEnter={playPs2Hover}>
                          <Camera size={18} />
                          <strong>03. SNAP</strong>
                          <span>Pose, retake & save</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="tv-glare" aria-hidden="true" />
              </div>
            </div>

            <aside className="tv-panel" aria-label="TV Controls">
              <div className="tv-dial-wrap">
                <div
                  className={`tv-dial dial-${activeTab}`}
                  title="Channel Dial"
                  onClick={() => {
                    const order = ['home', 'room', 'about'];
                    const next = order[(order.indexOf(activeTab) + 1) % order.length];
                    switchChannel(next);
                  }}
                >
                  <span className="dial-notch" />
                </div>
                <span className="tv-plate">TUNER</span>
              </div>

              <div className="tv-nav-buttons">
                <button
                  type="button"
                  className={`tv-ch-btn ${activeTab === 'home' ? 'active' : ''}`}
                  onClick={() => switchChannel('home')}
                  onMouseEnter={playPs2Hover}
                >
                  <Home size={14} />
                  <span>CH1 HOME</span>
                </button>

                <button
                  type="button"
                  className={`tv-ch-btn ${activeTab === 'room' ? 'active' : ''}`}
                  onClick={() => switchChannel('room')}
                  onMouseEnter={playPs2Hover}
                >
                  <Users size={14} />
                  <span>CH2 ROOM</span>
                  {roomId && <span className="live-dot" />}
                </button>

                <button
                  type="button"
                  className={`tv-ch-btn ${activeTab === 'about' ? 'active' : ''}`}
                  onClick={() => switchChannel('about')}
                  onMouseEnter={playPs2Hover}
                >
                  <Info size={14} />
                  <span>CH3 ABOUT</span>
                </button>
              </div>

              <div className="tv-panel-meta">
                {statusBadge()}
                <button
                  type="button"
                  className="tv-sfx-btn"
                  onClick={toggleSfx}
                >
                  {mutedSfx ? 'SFX: OFF' : 'SFX: ON'}
                </button>
              </div>

              <div className="tv-speaker-grille" aria-hidden="true" />
            </aside>
          </div>
        </div>
      )}

      {roomId && (
        <main className={`card ${activeTab !== 'room' ? 'hidden-view' : ''}`}>
          {roomError ? (
            <div className="lobby">
              <h2>ROOM FULL</h2>
              <p>{roomError}</p>
              <button className="btn btn-primary" onClick={handleCreateRoom}>
                NEW ROOM
              </button>
            </div>
          ) : (
            <>
              <div className="room-top-bar">
                <div className="share-bar">
                  <Link2 size={15} />
                  <code>{shareUrl}</code>
                  <button className="btn btn-secondary btn-sm" onClick={handleCopyLink}>
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copied ? 'COPIED' : 'COPY'}</span>
                  </button>
                </div>

                <div className="nick-bar">
                  <User size={15} />
                  <input
                    type="text"
                    maxLength={18}
                    value={nickname}
                    onChange={(e) => handleNicknameChange(e.target.value)}
                    placeholder="Nickname"
                    className="text-input nick-input"
                    aria-label="Your nickname"
                  />
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={handleLeaveRoom}
                    title="Leave Room"
                  >
                    <LogOut size={14} />
                    <span>LEAVE</span>
                  </button>
                </div>
              </div>

              {mediaError && (
                <div className="error-banner">
                  <span>{mediaError}</span>
                </div>
              )}

              <div className="workspace-grid">
                <div className="stage-column">
                  <div className="stage-wrapper">
                    <div className="booth-grid">
                      <div className="video-tile">
                        <video
                          ref={localVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className={mirrored ? 'video-mirrored' : ''}
                        />
                        <span className="video-label">{displayLocalName}</span>
                      </div>

                      <div className="video-tile">
                        <video
                          ref={remoteVideoRef}
                          autoPlay
                          playsInline
                          className="video-mirrored"
                        />
                        {!hasRemoteStream && (
                          <div className="video-waiting">
                            <Users size={24} />
                            <strong>{remoteNickname}</strong>
                            <span>{peerCount === 2 ? 'LINKING...' : 'WAITING...'}</span>
                          </div>
                        )}
                        <span className="video-label">{remoteNickname}</span>
                      </div>
                    </div>

                    {countdown !== null && (
                      <div className="countdown-overlay">
                        <span className="shot-pill">
                          {(activeSlot ?? 0) + 1}/{shotCount}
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
                        3 CUTS
                      </button>
                      <button
                        className={`btn btn-sm ${shotCount === 4 ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => handleChangeShotCount(4)}
                        disabled={isCapturing}
                      >
                        4 CUTS
                      </button>
                    </div>

                    {nextEmptySlot !== -1 && (
                      <button
                        className="btn btn-primary"
                        onClick={() => handleSnapSlot(nextEmptySlot)}
                        disabled={isCapturing || Boolean(mediaError)}
                      >
                        <Camera size={15} />
                        <span>
                          {isCapturing
                            ? `SNAP #${(activeSlot ?? 0) + 1}`
                            : `SNAP #${nextEmptySlot + 1}`}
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
                        <span>RETAKE #{lastCapturedSlot + 1}</span>
                      </button>
                    )}

                    {capturedShots.some(Boolean) && !isCapturing && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={handleResetAll}
                        title="Clear all shots"
                      >
                        <Trash2 size={14} />
                        <span>CLEAR</span>
                      </button>
                    )}

                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={toggleMic}
                      title={micEnabled ? 'Mute' : 'Unmute'}
                    >
                      {micEnabled ? <Mic size={15} /> : <MicOff size={15} />}
                    </button>

                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={toggleCam}
                      title={camEnabled ? 'Cam Off' : 'Cam On'}
                    >
                      {camEnabled ? <Video size={15} /> : <VideoOff size={15} />}
                    </button>

                    <button
                      className={`btn btn-sm ${mirrored ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setMirrored((m) => !m)}
                      title="Mirror"
                    >
                      <FlipHorizontal size={15} />
                    </button>
                  </div>
                </div>

                <aside className="chat-panel">
                  <div className="chat-header">
                    <MessageSquare size={15} />
                    <h3>CHAT</h3>
                  </div>

                  <div className="chat-messages">
                    {messages.length === 0 ? (
                      <p className="chat-empty">Say hi!</p>
                    ) : (
                      messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`chat-bubble ${msg.isMine ? 'mine' : 'theirs'}`}
                        >
                          <div className="chat-meta">
                            <strong>
                              {msg.isMine
                                ? displayLocalName
                                : msg.senderName || remoteNickname}
                            </strong>
                            <span>{formatChatTime(msg.timestamp)}</span>
                          </div>
                          <p>{msg.text}</p>
                        </div>
                      ))
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form className="chat-form" onSubmit={handleSendMessage}>
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Message..."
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
                </aside>
              </div>

              <section className="captured-section">
                <div className="captured-header">
                  <h3>
                    SHOTS ({capturedShots.filter(Boolean).length}/{shotCount})
                  </h3>
                </div>
                <div className="captured-grid">
                  {capturedShots.map((src, idx) => (
                    <div className="captured-card" key={idx}>
                      {src ? (
                        <>
                          <img src={src} alt={`Shot ${idx + 1}`} />
                          <span className="shot-badge">#{idx + 1}</span>
                          <button
                            className="slot-action-btn"
                            onClick={() => handleSnapSlot(idx)}
                            disabled={isCapturing || Boolean(mediaError)}
                          >
                            <RotateCcw size={12} />
                            <span>RETAKE</span>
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
                            <span>SNAP</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {allShotsDone && !isCapturing && (
                <PhotoStrip
                  frames={capturedShots}
                  localName={displayLocalName}
                  remoteName={remoteNickname}
                />
              )}
            </>
          )}
        </main>
      )}
    </div>
  );
}

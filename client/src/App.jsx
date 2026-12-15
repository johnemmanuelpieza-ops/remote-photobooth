import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import PhotoStrip from './PhotoStrip.jsx';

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

function playTone(frequency, durationMs, type = 'sine', volume = 0.08) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
    setTimeout(() => ctx.close(), durationMs + 100);
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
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
  const [roomId, setRoomId] = useState(() => getRoomFromUrl());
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

  // Shot-by-shot photobooth state
  const [shotCount, setShotCount] = useState(4);
  const [capturedShots, setCapturedShots] = useState([null, null, null, null]);
  const [activeSlot, setActiveSlot] = useState(null);
  const [lastCapturedSlot, setLastCapturedSlot] = useState(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [flashActive, setFlashActive] = useState(false);

  // Message corner state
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
  const captureRunIdRef = useRef(0);
  const chatEndRef = useRef(null);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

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
    ctx.fillStyle = '#0f1016';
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
      ctx.fillStyle = '#181a24';
      ctx.fillRect(tileW + gap, 0, tileW, tileH);
      ctx.fillStyle = '#9ca3af';
      ctx.font = '600 24px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Waiting for friend', tileW + gap + tileW / 2, tileH / 2);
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
      setCountdown('SMILE!');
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
              ? 'Camera or microphone permission was denied. Please allow access and refresh.'
              : `Could not access camera/microphone: ${err.message}`
          );
        }
        return;
      }

      const socket = io();
      socketRef.current = socket;

      socket.on('connect', () => {
        setSocketConnected(true);
        setRoomError('');
        socket.emit('join-room', roomId);
      });

      socket.on('disconnect', () => {
        setSocketConnected(false);
      });

      socket.on('room-joined', ({ peerCount: count }) => {
        setPeerCount(count);
      });

      socket.on('peer-joined', async () => {
        setPeerCount(2);
        const pc = createPeerConnection(socket, roomId);
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc-offer', { roomId, offer });
        } catch (err) {
          console.error('Error creating WebRTC offer:', err);
        }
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
        closePeerConnection();
      });

      socket.on('room-full', () => {
        setRoomError('This photobooth room already has 2 people.');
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

  const handleCreateRoom = () => {
    const newId = generateRoomId();
    const url = new URL(window.location.href);
    url.searchParams.set('room', newId);
    window.history.pushState({}, '', url);
    setRoomId(newId);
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
        { id: String(Date.now()), text: trimmed, isMine: true, timestamp: Date.now() },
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
    if (!roomId) return <span className="badge">Ready</span>;
    if (roomError) return <span className="badge err">Room Full</span>;
    if (mediaError) return <span className="badge err">Camera Error</span>;
    if (!socketConnected) return <span className="badge warn">Connecting...</span>;
    if (peerCount < 2) return <span className="badge warn">Waiting for friend (1/2)</span>;
    if (rtcState === 'connected') return <span className="badge ok">Live Video Connected (2/2)</span>;
    return <span className="badge warn">Connecting video ({rtcState})...</span>;
  };

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <span style={{ fontSize: '1.5rem' }}>📸</span>
          <h1>Remote Photobooth</h1>
        </div>
        {statusBadge()}
      </header>

      {!roomId ? (
        <section className="card lobby">
          <h2>Take photobooth strips together, from anywhere</h2>
          <p>
            Create a private booth room and send the link to your friend. Once
            both of you join, you&apos;ll see each other live and snap a synced
            photo strip!
          </p>
          <button className="btn btn-primary" onClick={handleCreateRoom}>
            Create Photobooth Room
          </button>
        </section>
      ) : roomError ? (
        <section className="card lobby">
          <h2>Room is full</h2>
          <p>{roomError}</p>
          <button
            className="btn btn-primary"
            onClick={() => {
              setRoomError('');
              handleCreateRoom();
            }}
          >
            Create a New Room
          </button>
        </section>
      ) : (
        <main className="card">
          <div className="share-bar">
            <span>Invite link:</span>
            <code>{shareUrl}</code>
            <button className="btn btn-secondary" onClick={handleCopyLink}>
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
            <button className="btn btn-secondary" onClick={handleLeaveRoom}>
              Leave
            </button>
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
                    <span className="video-label">You</span>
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
                        <strong>Friend</strong>
                        <span>
                          {peerCount === 2
                            ? 'Connecting video stream...'
                            : 'Waiting for friend to open the link...'}
                        </span>
                      </div>
                    )}
                    <span className="video-label">Friend</span>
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
                    className={`btn ${shotCount === 3 ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => handleChangeShotCount(3)}
                    disabled={isCapturing}
                  >
                    3 Cuts
                  </button>
                  <button
                    className={`btn ${shotCount === 4 ? 'btn-primary' : 'btn-secondary'}`}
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
                    {isCapturing
                      ? `Snapping Shot #${(activeSlot ?? 0) + 1}...`
                      : `📸 Snap Shot #${nextEmptySlot + 1}`}
                  </button>
                )}

                {lastCapturedSlot !== null && !isCapturing && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => handleSnapSlot(lastCapturedSlot)}
                    disabled={Boolean(mediaError)}
                  >
                    🔄 Retake Shot #{lastCapturedSlot + 1}
                  </button>
                )}

                {capturedShots.some(Boolean) && !isCapturing && (
                  <button className="btn btn-secondary" onClick={handleResetAll}>
                    🗑️ Clear All
                  </button>
                )}

                <button className="btn btn-secondary" onClick={toggleMic}>
                  {micEnabled ? '🎙️ Mute' : '🔇 Unmute'}
                </button>
                <button className="btn btn-secondary" onClick={toggleCam}>
                  {camEnabled ? '📷 Cam Off' : '🚫 Cam On'}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => setMirrored((m) => !m)}
                >
                  {mirrored ? '🪞 Mirror: On' : '🪞 Mirror: Off'}
                </button>
              </div>
            </div>

            <aside className="chat-panel">
              <div className="chat-header">
                <h3>💬 Message Corner</h3>
                <span className="muted-note">In case mic is down</span>
              </div>

              <div className="chat-messages">
                {messages.length === 0 ? (
                  <p className="chat-empty">
                    No messages yet. Say hi or coordinate your poses here!
                  </p>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`chat-bubble ${msg.isMine ? 'mine' : 'theirs'}`}
                    >
                      <div className="chat-meta">
                        <strong>{msg.isMine ? 'You' : 'Friend'}</strong>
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
                  placeholder="Type a message..."
                  maxLength={500}
                  className="text-input"
                />
                <button type="submit" className="btn btn-primary" disabled={!chatInput.trim()}>
                  Send
                </button>
              </form>
            </aside>
          </div>

          <section className="captured-section">
            <div className="captured-header">
              <h3>
                Shot Slots ({capturedShots.filter(Boolean).length}/{shotCount})
              </h3>
              <span className="muted-note">
                Click Retake on any shot to re-shoot just that frame!
              </span>
            </div>
            <div className="captured-grid">
              {capturedShots.map((src, idx) => (
                <div className="captured-card" key={idx}>
                  {src ? (
                    <>
                      <img src={src} alt={`Photobooth shot ${idx + 1}`} />
                      <span className="shot-badge">#{idx + 1}</span>
                      <button
                        className="slot-action-btn"
                        onClick={() => handleSnapSlot(idx)}
                        disabled={isCapturing || Boolean(mediaError)}
                      >
                        🔄 Retake #{idx + 1}
                      </button>
                    </>
                  ) : (
                    <div className="empty-shot-slot">
                      <span>Shot #{idx + 1}</span>
                      <button
                        className="btn btn-secondary"
                        onClick={() => handleSnapSlot(idx)}
                        disabled={isCapturing || Boolean(mediaError)}
                      >
                        📸 Snap #{idx + 1}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {allShotsDone && !isCapturing && <PhotoStrip frames={capturedShots} />}
        </main>
      )}
    </div>
  );
}

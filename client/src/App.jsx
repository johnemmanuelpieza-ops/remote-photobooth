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

  // Step 3: Photobooth capture state
  const [shotCount, setShotCount] = useState(4);
  const [isCapturing, setIsCapturing] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [currentShotIndex, setCurrentShotIndex] = useState(0);
  const [totalShotsInRun, setTotalShotsInRun] = useState(4);
  const [flashActive, setFlashActive] = useState(false);
  const [capturedFrames, setCapturedFrames] = useState([]);

  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const mirroredRef = useRef(mirrored);
  const captureRunIdRef = useRef(0);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

  const shareUrl = useMemo(() => {
    if (!roomId) return '';
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    return url.toString();
  }, [roomId]);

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

  const runBoothSequence = useCallback(
    async (count, countdownSeconds = 3) => {
      const runId = ++captureRunIdRef.current;
      setIsCapturing(true);
      setCapturedFrames([]);
      setTotalShotsInRun(count);

      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const shots = [];

      for (let i = 1; i <= count; i += 1) {
        if (captureRunIdRef.current !== runId) return;
        setCurrentShotIndex(i);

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
        shots.push(frameUrl);
        setCapturedFrames([...shots]);

        await sleep(220);
        if (captureRunIdRef.current !== runId) return;
        setFlashActive(false);
        setCountdown(null);

        if (i < count) {
          await sleep(600);
        }
      }

      if (captureRunIdRef.current === runId) {
        setIsCapturing(false);
        setCurrentShotIndex(0);
      }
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
          // Fallback to video-only if no mic is available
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

      socket.on('booth-started', ({ shotCount: count, countdownSeconds }) => {
        setShotCount(count);
        runBoothSequence(count, countdownSeconds);
      });

      socket.on('booth-reset', () => {
        captureRunIdRef.current += 1;
        setIsCapturing(false);
        setCountdown(null);
        setFlashActive(false);
        setCapturedFrames([]);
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
    closePeerConnection,
    createPeerConnection,
    flushPendingCandidates,
    runBoothSequence,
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
    setCapturedFrames([]);
    setIsCapturing(false);
    setCountdown(null);
    setPeerCount(0);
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

  const handleStartBooth = () => {
    if (isCapturing || mediaError) return;
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('start-booth', { roomId, shotCount });
    } else {
      runBoothSequence(shotCount, 3);
    }
  };

  const handleRetake = () => {
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('retake-booth', { roomId });
    } else {
      captureRunIdRef.current += 1;
      setIsCapturing(false);
      setCountdown(null);
      setCapturedFrames([]);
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
                  Shot {currentShotIndex} of {totalShotsInRun}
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
                onClick={() => setShotCount(3)}
                disabled={isCapturing}
              >
                3 Cuts
              </button>
              <button
                className={`btn ${shotCount === 4 ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setShotCount(4)}
                disabled={isCapturing}
              >
                4 Cuts
              </button>
            </div>

            <button
              className="btn btn-primary"
              onClick={handleStartBooth}
              disabled={isCapturing || Boolean(mediaError)}
            >
              {isCapturing
                ? `Snapping (${currentShotIndex}/${totalShotsInRun})...`
                : '📸 Start Photobooth'}
            </button>

            {capturedFrames.length > 0 && !isCapturing && (
              <button className="btn btn-secondary" onClick={handleRetake}>
                🔄 Retake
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

          {capturedFrames.length > 0 && isCapturing && (
            <section className="captured-section">
              <div className="captured-header">
                <h3>Snapping Shots ({capturedFrames.length}/{totalShotsInRun})</h3>
              </div>
              <div className="captured-grid">
                {capturedFrames.map((src, idx) => (
                  <div className="captured-card" key={idx}>
                    <img src={src} alt={`Photobooth shot ${idx + 1}`} />
                    <span className="shot-badge">#{idx + 1}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {capturedFrames.length > 0 && !isCapturing && (
            <PhotoStrip frames={capturedFrames} />
          )}
        </main>
      )}
    </div>
  );
}

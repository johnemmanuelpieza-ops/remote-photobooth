import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';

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

  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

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

  useEffect(() => {
    if (!roomId) return undefined;

    let cancelled = false;

    async function startRoomSession() {
      setMediaError('');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: 'user' },
          audio: true,
        });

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
  }, [roomId, closePeerConnection, createPeerConnection, flushPendingCandidates]);

  const handleCreateRoom = () => {
    const newId = generateRoomId();
    const url = new URL(window.location.href);
    url.searchParams.set('room', newId);
    window.history.pushState({}, '', url);
    setRoomId(newId);
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
          </div>

          {mediaError && (
            <div className="error-banner">
              <span>{mediaError}</span>
            </div>
          )}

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

          <div className="controls-bar">
            <button className="btn btn-secondary" onClick={toggleMic}>
              {micEnabled ? '🎙️ Mute Mic' : '🔇 Unmute Mic'}
            </button>
            <button className="btn btn-secondary" onClick={toggleCam}>
              {camEnabled ? '📷 Camera Off' : '🚫 Camera On'}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => setMirrored((m) => !m)}
            >
              {mirrored ? '🪞 Mirrored: On' : '🪞 Mirrored: Off'}
            </button>
          </div>
        </main>
      )}
    </div>
  );
}

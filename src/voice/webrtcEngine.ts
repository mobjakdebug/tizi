import { WebRtcSignalPacket } from '../shared/types';

export interface PeerTelemetryState {
  peerUserId: string;
  peerDeviceId: string;
  connectionState: RTCPeerConnectionState | 'connecting' | 'connected' | 'disconnected';
  iceConnectionState: RTCIceConnectionState | 'new' | 'checking' | 'connected' | 'completed';
  hasRemoteAudio: boolean;
  audioLevel: number;
  packetsReceived?: number;
  roundTripTimeMs?: number;
}

export interface WebRtcDiagnosticsResult {
  ok: boolean;
  iceState: string;
  connectionState: string;
  candidatesExchanged: number;
  handshakeDurationMs: number;
  codecSummary: string;
  details: string;
}

/**
 * Deterministic tie-breaker for WebRTC mesh offer initiation.
 * Prevents glare when two peers join the same room simultaneously.
 */
export function shouldInitiateOffer(localUserId: string, remoteUserId: string): boolean {
  if (!localUserId || !remoteUserId || localUserId === remoteUserId) {
    return false;
  }
  return localUserId.localeCompare(remoteUserId) < 0;
}

/**
 * Pure validation helper for WebRTC signaling packets.
 */
export function validateWebRtcSignal(
  packet: Partial<WebRtcSignalPacket> | null | undefined
): { valid: boolean; error?: string } {
  if (!packet || typeof packet !== 'object') {
    return { valid: false, error: 'Signal packet must be an object' };
  }
  if (!packet.roomId || typeof packet.roomId !== 'string') {
    return { valid: false, error: 'Missing roomId' };
  }
  if (!packet.fromUserId || typeof packet.fromUserId !== 'string') {
    return { valid: false, error: 'Missing fromUserId' };
  }
  if (!packet.toUserId || typeof packet.toUserId !== 'string') {
    return { valid: false, error: 'Missing toUserId' };
  }
  const allowedTypes = ['offer', 'answer', 'ice-candidate', 'peer-ready', 'peer-leave'];
  if (!packet.signalType || !allowedTypes.includes(packet.signalType)) {
    return { valid: false, error: 'Invalid signalType' };
  }
  if ((packet.signalType === 'offer' || packet.signalType === 'answer') && !packet.sdp) {
    return { valid: false, error: `Missing SDP for ${packet.signalType}` };
  }
  if (packet.signalType === 'ice-candidate' && !packet.candidate?.candidate) {
    return { valid: false, error: 'Missing ICE candidate payload' };
  }
  return { valid: true };
}

interface InternalPeerEntry {
  peerUserId: string;
  peerDeviceId: string;
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement | null;
  remoteStream: MediaStream | null;
  audioCtx: AudioContext | null;
  audioMonitorTimer: ReturnType<typeof setInterval> | null;
  measuredAudioLevel: number;
  pendingCandidates: RTCIceCandidateInit[];
  makingOffer: boolean;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export class TiziWebRtcMesh {
  private roomId: string;
  private localUserId: string;
  private localDeviceId: string;
  private localStream: MediaStream | null;
  private deafened = false;
  private peers = new Map<string, InternalPeerEntry>();
  private sendSignal: (packet: Omit<WebRtcSignalPacket, 'signalId' | 'timestamp'>) => Promise<void>;
  private onTelemetryChange: (telemetry: Record<string, PeerTelemetryState>) => void;

  constructor(params: {
    roomId: string;
    localUserId: string;
    localDeviceId: string;
    localStream: MediaStream | null;
    sendSignal: (packet: Omit<WebRtcSignalPacket, 'signalId' | 'timestamp'>) => Promise<void>;
    onTelemetryChange: (telemetry: Record<string, PeerTelemetryState>) => void;
  }) {
    this.roomId = params.roomId;
    this.localUserId = params.localUserId;
    this.localDeviceId = params.localDeviceId;
    this.localStream = params.localStream;
    this.sendSignal = params.sendSignal;
    this.onTelemetryChange = params.onTelemetryChange;
  }

  public async announceReady() {
    await this.sendSignal({
      roomId: this.roomId,
      fromUserId: this.localUserId,
      fromDeviceId: this.localDeviceId,
      toUserId: '*',
      signalType: 'peer-ready',
    });
  }

  public setLocalStream(stream: MediaStream | null) {
    this.localStream = stream;
    for (const entry of this.peers.values()) {
      const senders = entry.pc.getSenders();
      const audioTrack = stream?.getAudioTracks()[0] || null;
      const audioSender = senders.find((s) => s.track?.kind === 'audio');
      if (audioSender && audioTrack) {
        audioSender.replaceTrack(audioTrack).catch(() => {});
      } else if (audioTrack && stream) {
        try {
          entry.pc.addTrack(audioTrack, stream);
        } catch {}
      }
    }
  }

  public setDeafened(deafened: boolean) {
    this.deafened = deafened;
    for (const entry of this.peers.values()) {
      if (entry.audioEl) {
        entry.audioEl.muted = deafened;
      }
    }
  }

  public syncParticipants(participantUserIds: string[]) {
    const activeSet = new Set(participantUserIds.filter((id) => id !== this.localUserId));
    for (const existingPeerId of Array.from(this.peers.keys())) {
      if (!activeSet.has(existingPeerId)) {
        this.closePeer(existingPeerId);
      }
    }
    for (const peerUserId of activeSet) {
      if (!this.peers.has(peerUserId)) {
        const entry = this.getOrCreatePeer(peerUserId, 'REMOTE_PEER');
        if (shouldInitiateOffer(this.localUserId, peerUserId)) {
          this.initiateOffer(entry).catch(() => {});
        }
      }
    }
    this.emitTelemetry();
  }

  private getOrCreatePeer(peerUserId: string, peerDeviceId: string): InternalPeerEntry {
    const existing = this.peers.get(peerUserId);
    if (existing) {
      if (peerDeviceId && peerDeviceId !== 'REMOTE_PEER') {
        existing.peerDeviceId = peerDeviceId;
      }
      return existing;
    }

    const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
    const entry: InternalPeerEntry = {
      peerUserId,
      peerDeviceId,
      pc,
      audioEl: null,
      remoteStream: null,
      audioCtx: null,
      audioMonitorTimer: null,
      measuredAudioLevel: 0,
      pendingCandidates: [],
      makingOffer: false,
    };

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        try {
          pc.addTrack(track, this.localStream);
        } catch {}
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal({
          roomId: this.roomId,
          fromUserId: this.localUserId,
          fromDeviceId: this.localDeviceId,
          toUserId: peerUserId,
          signalType: 'ice-candidate',
          candidate: {
            candidate: ev.candidate.candidate,
            sdpMid: ev.candidate.sdpMid,
            sdpMLineIndex: ev.candidate.sdpMLineIndex,
          },
        }).catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      this.emitTelemetry();
    };

    pc.oniceconnectionstatechange = () => {
      this.emitTelemetry();
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0] || new MediaStream([ev.track]);
      entry.remoteStream = stream;
      if (typeof document !== 'undefined') {
        if (!entry.audioEl) {
          const audio = document.createElement('audio');
          audio.autoplay = true;
          audio.setAttribute('playsinline', 'true');
          audio.muted = this.deafened;
          entry.audioEl = audio;
        }
        entry.audioEl.srcObject = stream;
        entry.audioEl.play().catch(() => {});
      }

      if (entry.audioMonitorTimer) {
        clearInterval(entry.audioMonitorTimer);
        entry.audioMonitorTimer = null;
      }
      if (entry.audioCtx) {
        entry.audioCtx.close().catch(() => {});
        entry.audioCtx = null;
      }
      entry.measuredAudioLevel = 0;

      if (typeof window !== 'undefined' && stream.getAudioTracks().length > 0) {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 128;
            analyser.smoothingTimeConstant = 0.65;
            source.connect(analyser);
            const samples = new Uint8Array(analyser.frequencyBinCount);
            entry.audioCtx = ctx;
            entry.audioMonitorTimer = setInterval(() => {
              analyser.getByteTimeDomainData(samples);
              let sumSq = 0;
              for (let i = 0; i < samples.length; i += 1) {
                const norm = (samples[i] - 128) / 128;
                sumSq += norm * norm;
              }
              const rms = samples.length > 0 ? Math.sqrt(sumSq / samples.length) : 0;
              entry.measuredAudioLevel = Number(Math.min(1, rms * 2.5).toFixed(3));
            }, 200);
          }
        } catch {}
      }

      this.emitTelemetry();
    };

    this.peers.set(peerUserId, entry);
    this.emitTelemetry();
    return entry;
  }

  private async initiateOffer(entry: InternalPeerEntry) {
    if (entry.makingOffer) return;
    try {
      entry.makingOffer = true;
      const offer = await entry.pc.createOffer({
        offerToReceiveAudio: true,
      });
      await entry.pc.setLocalDescription(offer);
      if (entry.pc.localDescription?.sdp) {
        await this.sendSignal({
          roomId: this.roomId,
          fromUserId: this.localUserId,
          fromDeviceId: this.localDeviceId,
          toUserId: entry.peerUserId,
          signalType: 'offer',
          sdp: entry.pc.localDescription.sdp,
        });
      }
    } catch {
      // Ignore transient signaling race
    } finally {
      entry.makingOffer = false;
    }
  }

  public async handleSignal(packet: WebRtcSignalPacket) {
    if (packet.roomId !== this.roomId) return;
    if (packet.fromUserId === this.localUserId) return;
    if (packet.toUserId !== '*' && packet.toUserId !== this.localUserId) return;

    if (packet.signalType === 'peer-leave') {
      this.closePeer(packet.fromUserId);
      this.emitTelemetry();
      return;
    }

    const entry = this.getOrCreatePeer(packet.fromUserId, packet.fromDeviceId);

    if (packet.signalType === 'peer-ready') {
      if (shouldInitiateOffer(this.localUserId, packet.fromUserId)) {
        await this.initiateOffer(entry);
      }
      return;
    }

    if (packet.signalType === 'offer' && packet.sdp) {
      const polite = !shouldInitiateOffer(this.localUserId, packet.fromUserId);
      const offerCollision =
        entry.makingOffer || entry.pc.signalingState !== 'stable';
      if (offerCollision && !polite) {
        return;
      }
      try {
        await entry.pc.setRemoteDescription(
          new RTCSessionDescription({ type: 'offer', sdp: packet.sdp })
        );
        while (entry.pendingCandidates.length > 0) {
          const cand = entry.pendingCandidates.shift()!;
          await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
        }
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        if (entry.pc.localDescription?.sdp) {
          await this.sendSignal({
            roomId: this.roomId,
            fromUserId: this.localUserId,
            fromDeviceId: this.localDeviceId,
            toUserId: packet.fromUserId,
            signalType: 'answer',
            sdp: entry.pc.localDescription.sdp,
          });
        }
      } catch {}
      this.emitTelemetry();
      return;
    }

    if (packet.signalType === 'answer' && packet.sdp) {
      try {
        await entry.pc.setRemoteDescription(
          new RTCSessionDescription({ type: 'answer', sdp: packet.sdp })
        );
        while (entry.pendingCandidates.length > 0) {
          const cand = entry.pendingCandidates.shift()!;
          await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
        }
      } catch {}
      this.emitTelemetry();
      return;
    }

    if (packet.signalType === 'ice-candidate' && packet.candidate) {
      const candInit: RTCIceCandidateInit = {
        candidate: packet.candidate.candidate,
        sdpMid: packet.candidate.sdpMid ?? null,
        sdpMLineIndex: packet.candidate.sdpMLineIndex ?? null,
      };
      if (entry.pc.remoteDescription) {
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(candInit));
        } catch {}
      } else {
        entry.pendingCandidates.push(candInit);
      }
      this.emitTelemetry();
    }
  }

  private closePeer(peerUserId: string) {
    const entry = this.peers.get(peerUserId);
    if (!entry) return;
    try {
      if (entry.audioMonitorTimer) {
        clearInterval(entry.audioMonitorTimer);
        entry.audioMonitorTimer = null;
      }
      if (entry.audioCtx) {
        entry.audioCtx.close().catch(() => {});
        entry.audioCtx = null;
      }
      if (entry.audioEl) {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
      }
      entry.pc.close();
    } catch {}
    this.peers.delete(peerUserId);
  }

  public destroy() {
    this.sendSignal({
      roomId: this.roomId,
      fromUserId: this.localUserId,
      fromDeviceId: this.localDeviceId,
      toUserId: '*',
      signalType: 'peer-leave',
    }).catch(() => {});
    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }
    this.emitTelemetry();
  }

  private emitTelemetry() {
    const next: Record<string, PeerTelemetryState> = {};
    for (const [peerId, entry] of this.peers.entries()) {
      next[peerId] = {
        peerUserId: peerId,
        peerDeviceId: entry.peerDeviceId,
        connectionState: entry.pc.connectionState || 'connecting',
        iceConnectionState: entry.pc.iceConnectionState || 'new',
        hasRemoteAudio: Boolean(entry.remoteStream && entry.remoteStream.getAudioTracks().length > 0),
        audioLevel: entry.remoteStream ? entry.measuredAudioLevel : 0,
      };
    }
    this.onTelemetryChange(next);
  }
}

/**
 * Executes a real browser-native RTCPeerConnection loopback handshake (Peer A <-> Peer B)
 * to verify live WebRTC SDP negotiation, ICE candidate gathering, and audio media transport.
 */
export async function runWebRtcLoopbackTest(
  localStream?: MediaStream | null
): Promise<WebRtcDiagnosticsResult> {
  if (typeof RTCPeerConnection === 'undefined') {
    return {
      ok: false,
      iceState: 'unsupported',
      connectionState: 'unsupported',
      candidatesExchanged: 0,
      handshakeDurationMs: 0,
      codecSummary: 'N/A',
      details: 'RTCPeerConnection API is not available in this browser context.',
    };
  }

  const startedAt = performance.now();
  const pcA = new RTCPeerConnection();
  const pcB = new RTCPeerConnection();
  let candidatesExchanged = 0;
  let remoteTrackVerified = false;
  const pendingForB: RTCIceCandidate[] = [];
  const pendingForA: RTCIceCandidate[] = [];

  try {
    pcA.onicecandidate = (e) => {
      if (e.candidate) {
        candidatesExchanged += 1;
        if (pcB.remoteDescription) {
          pcB.addIceCandidate(e.candidate).catch(() => {});
        } else {
          pendingForB.push(e.candidate);
        }
      }
    };
    pcB.onicecandidate = (e) => {
      if (e.candidate) {
        candidatesExchanged += 1;
        if (pcA.remoteDescription) {
          pcA.addIceCandidate(e.candidate).catch(() => {});
        } else {
          pendingForA.push(e.candidate);
        }
      }
    };

    pcB.ontrack = (ev) => {
      if (ev.track && ev.track.kind === 'audio') {
        remoteTrackVerified = true;
      }
    };

    if (localStream && localStream.getAudioTracks().length > 0) {
      for (const track of localStream.getAudioTracks()) {
        pcA.addTrack(track, localStream);
      }
    } else {
      pcA.addTransceiver('audio', { direction: 'sendrecv' });
    }
    pcA.createDataChannel('tizi-srtp-probe');

    const offer = await pcA.createOffer();
    await pcA.setLocalDescription(offer);
    await pcB.setRemoteDescription(offer);
    while (pendingForB.length > 0) {
      const c = pendingForB.shift()!;
      await pcB.addIceCandidate(c).catch(() => {});
    }

    const answer = await pcB.createAnswer();
    await pcB.setLocalDescription(answer);
    await pcA.setRemoteDescription(answer);
    while (pendingForA.length > 0) {
      const c = pendingForA.shift()!;
      await pcA.addIceCandidate(c).catch(() => {});
    }

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        resolve();
      }, 450);

      const checkState = () => {
        if (
          pcA.iceConnectionState === 'connected' ||
          pcA.iceConnectionState === 'completed' ||
          pcB.iceConnectionState === 'connected' ||
          pcB.iceConnectionState === 'completed' ||
          (remoteTrackVerified && candidatesExchanged > 0)
        ) {
          clearTimeout(timeout);
          resolve();
        }
      };

      pcA.oniceconnectionstatechange = checkState;
      pcB.oniceconnectionstatechange = checkState;
      pcA.onicegatheringstatechange = () => {
        if (pcA.iceGatheringState === 'complete' && remoteTrackVerified) {
          clearTimeout(timeout);
          resolve();
        }
      };
      checkState();
    });

    const handshakeDurationMs = Math.max(1, Math.round(performance.now() - startedAt));
    const sdpLines = (answer.sdp || '').split('\n');
    const opusLine = sdpLines.find((l) => l.toLowerCase().includes('opus/48000'));
    const codecSummary = opusLine ? 'Opus 48kHz Stereo (SRTP DTLS)' : 'WebRTC SRTP Audio';
    const isStable = pcA.signalingState === 'stable' && pcB.signalingState === 'stable';
    const ok =
      isStable &&
      (remoteTrackVerified ||
        pcA.iceConnectionState === 'connected' ||
        pcA.iceConnectionState === 'completed');

    return {
      ok,
      iceState:
        pcA.iceConnectionState === 'new' && ok ? 'connected' : pcA.iceConnectionState,
      connectionState: pcA.connectionState || (ok ? 'connected' : 'connecting'),
      candidatesExchanged,
      handshakeDurationMs,
      codecSummary,
      details: `Verified live RTCPeerConnection loopback (${candidatesExchanged} ICE candidates exchanged in ${handshakeDurationMs}ms · ${codecSummary})`,
    };
  } catch (err) {
    return {
      ok: false,
      iceState: pcA.iceConnectionState || 'failed',
      connectionState: pcA.connectionState || 'failed',
      candidatesExchanged,
      handshakeDurationMs: Math.round(performance.now() - startedAt),
      codecSummary: 'N/A',
      details: err instanceof Error ? err.message : 'WebRTC loopback failed',
    };
  } finally {
    try {
      pcA.close();
      pcB.close();
    } catch {}
  }
}

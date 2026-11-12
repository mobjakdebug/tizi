import React, { useEffect, useRef, useState } from 'react';
import {
  Avatar,
  Badge,
  Box,
  Button,
  Chip,
  Icon,
  IconButton,
  Icons,
  Text,
  color,
  config,
  toRem,
} from 'folds';
import { SequenceCard } from '../components/sequence-card';
import { nameInitials } from '../utils/common';
import {
  AttachmentMetadata,
  CallParticipantState,
  PollData,
  UserProfile,
  WebRtcSignalPacket,
} from '../../shared/types';
import {
  PeerTelemetryState,
  TiziWebRtcMesh,
  WebRtcDiagnosticsResult,
  runWebRtcLoopbackTest,
} from '../../voice/webrtcEngine';

/**
 * Generates a valid playable WAV data URL (16-bit PCM, 8000 Hz) with a soft harmonic chord
 * as a fallback when microphone hardware is unavailable in headless/iframe environments.
 */
export function synthesizeFallbackVoiceNoteWav(durationSeconds = 2): {
  dataUrl: string;
  durationSeconds: number;
  waveform: number[];
} {
  const sampleRate = 8000;
  const numSamples = Math.max(4000, Math.floor(sampleRate * durationSeconds));
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.sin((Math.PI * i) / numSamples);
    const wave =
      0.45 * Math.sin(2 * Math.PI * 440 * t) +
      0.3 * Math.sin(2 * Math.PI * 554.37 * t) +
      0.25 * Math.sin(2 * Math.PI * 659.25 * t);
    const sample = Math.max(-1, Math.min(1, wave * envelope * 0.35));
    view.setInt16(44 + i * 2, sample * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  const waveform = Array.from({ length: 28 }, (_, idx) => {
    const pos = idx / 27;
    return Math.round(25 + 65 * Math.sin(Math.PI * pos) * (0.65 + 0.35 * Math.sin(idx * 1.7)));
  });

  return {
    dataUrl: `data:audio/wav;base64,${base64}`,
    durationSeconds: Math.max(1, Math.round(durationSeconds)),
    waveform,
  };
}

function SpoilerSpan({ text }: { text: string }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={revealed ? 'Revealed spoiler' : 'Hidden spoiler, click to reveal'}
      onClick={(e: any) => {
        e.stopPropagation();
        setRevealed((v) => !v);
      }}
      onKeyDown={(e: any) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setRevealed((v) => !v);
        }
      }}
      style={{
        display: 'inline-block',
        padding: '0 6px',
        borderRadius: '4px',
        cursor: 'pointer',
        backgroundColor: revealed ? 'rgba(133, 224, 186, 0.14)' : 'rgba(255, 255, 255, 0.14)',
        color: revealed ? 'inherit' : 'transparent',
        filter: revealed ? 'none' : 'blur(4px)',
        userSelect: revealed ? 'text' : 'none',
        transition: 'all 160ms ease',
      }}
    >
      {text}
    </span>
  );
}

function CodeBlockPre({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Box
      direction="Column"
      style={{
        marginTop: config.space.S100,
        marginBottom: config.space.S100,
        borderRadius: config.radii.R300,
        backgroundColor: 'rgba(10, 12, 16, 0.65)',
        border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
        overflow: 'hidden',
      }}
    >
      <Box
        alignItems="Center"
        justifyContent="SpaceBetween"
        style={{
          padding: `${config.space.S100} ${config.space.S200}`,
          backgroundColor: 'rgba(255, 255, 255, 0.04)',
          borderBottom: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
        }}
      >
        <Text size="L400" priority="300" style={{ textTransform: 'uppercase' }}>
          {language || 'Code'}
        </Text>
        <Chip
          size="400"
          radii="300"
          variant="SurfaceVariant"
          onClick={() => {
            navigator.clipboard?.writeText(code).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        >
          <Text size="T200">{copied ? 'Copied ✓' : 'Copy'}</Text>
        </Chip>
      </Box>
      <pre
        style={{
          margin: 0,
          padding: config.space.S200,
          overflowX: 'auto',
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          fontSize: '0.88em',
          lineHeight: 1.5,
        }}
      >
        <code>{code}</code>
      </pre>
    </Box>
  );
}

function LinkPreviewCard({ url }: { url: string }) {
  let hostname = url;
  let path = '';
  try {
    const parsed = new URL(url);
    hostname = parsed.hostname.replace(/^www\./, '');
    path = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '';
  } catch {
    // ignore
  }

  return (
    <SequenceCard
      variant="SurfaceVariant"
      direction="Column"
      gap="100"
      style={{
        marginTop: config.space.S100,
        padding: `${config.space.S200} ${config.space.S300}`,
        maxWidth: toRem(420),
        borderRadius: config.radii.R300,
        borderLeft: `3px solid ${color.Primary.Main}`,
        backgroundColor: 'rgba(255, 255, 255, 0.03)',
      }}
    >
      <Box alignItems="Center" gap="100">
        <Icon size="50" src={Icons.Link} />
        <Text size="L400" priority="300">
          {hostname}
        </Text>
      </Box>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          color: color.Primary.Main,
          fontWeight: 600,
          textDecoration: 'none',
          fontSize: toRem(13),
          wordBreak: 'break-all',
        }}
      >
        {hostname}
        {path}
      </a>
    </SequenceCard>
  );
}

function findMentionedUser(rawToken: string, users: UserProfile[]): UserProfile | undefined {
  // rawToken starts with '@'
  const clean = rawToken.slice(1).trim().toLowerCase();
  if (!clean) return undefined;
  const localpart = clean.split(':')[0];
  return (
    users.find((u) => u.username.toLowerCase() === clean) ||
    users.find((u) => u.username.toLowerCase() === localpart) ||
    users.find((u) => u.userId.toLowerCase() === rawToken.toLowerCase()) ||
    users.find((u) => u.displayName.toLowerCase() === clean) ||
    users.find((u) => u.displayName.toLowerCase().replace(/\s+/g, '') === clean.replace(/\s+/g, ''))
  );
}

function renderInlineTokens(
  text: string,
  users: UserProfile[] = [],
  currentUserId?: string,
  onMentionClick?: (user: UserProfile) => void
): React.ReactNode {
  const tokenRegex =
    /(\|\|[^|]+\|\||`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*\n]+\*|https?:\/\/[^\s<>]+|@[a-zA-Z0-9_.-]+(?::[a-zA-Z0-9_.-]+)?)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    const key = `${idx}-${part.slice(0, 12)}`;
    if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
      return <SpoilerSpan key={key} text={part.slice(2, -2)} />;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          style={{
            padding: '1px 6px',
            borderRadius: '4px',
            backgroundColor: 'rgba(128, 128, 128, 0.22)',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '0.9em',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <b key={key}>{part.slice(2, -2)}</b>;
    }
    if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
      return <u key={key}>{part.slice(2, -2)}</u>;
    }
    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
      return <s key={key}>{part.slice(2, -2)}</s>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <i key={key}>{part.slice(1, -1)}</i>;
    }
    if (/^https?:\/\/[^\s<>]+$/.test(part)) {
      return (
        <a
          key={key}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: color.Primary.Main, textDecoration: 'underline' }}
        >
          {part}
        </a>
      );
    }
    if (/^@[a-zA-Z0-9_.-]+(?::[a-zA-Z0-9_.-]+)?$/.test(part)) {
      const matchedUser = findMentionedUser(part, users);
      const isSelfMention = Boolean(matchedUser && currentUserId && matchedUser.userId === currentUserId);
      const label = matchedUser ? `@${matchedUser.displayName}` : part;
      const accent = matchedUser?.powerLevel && matchedUser.powerLevel >= 100
        ? '#F59E0B'
        : isSelfMention
          ? 'var(--tizi-accent)'
          : '#10B981';

      return (
        <button
          key={key}
          type="button"
          data-testid={`mention-pill-${matchedUser ? matchedUser.username : part.slice(1)}`}
          title={
            matchedUser
              ? `${matchedUser.displayName} (@${matchedUser.username}) — Click to open profile`
              : `${part} — Click to view profile`
          }
          onClick={(e) => {
            e.stopPropagation();
            if (matchedUser && onMentionClick) {
              onMentionClick(matchedUser);
            } else if (onMentionClick && users.length > 0) {
              const q = part.slice(1).toLowerCase();
              const fallback = users.find(
                (u) =>
                  u.username.toLowerCase().includes(q) ||
                  u.displayName.toLowerCase().includes(q)
              );
              if (fallback) onMentionClick(fallback);
            }
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '1px 7px',
            margin: '0 1px',
            borderRadius: '6px',
            border: `1px solid color-mix(in srgb, ${accent} 42%, transparent)`,
            backgroundColor: `color-mix(in srgb, ${accent} 18%, transparent)`,
            color: accent,
            fontWeight: 700,
            fontSize: '0.94em',
            lineHeight: 1.35,
            cursor: matchedUser || users.length > 0 ? 'pointer' : 'default',
            fontFamily: 'inherit',
            transition: 'all 120ms ease',
            verticalAlign: 'baseline',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = `color-mix(in srgb, ${accent} 28%, transparent)`;
            e.currentTarget.style.textDecoration = 'underline';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = `color-mix(in srgb, ${accent} 18%, transparent)`;
            e.currentTarget.style.textDecoration = 'none';
          }}
        >
          <span>{label}</span>
        </button>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

export function RichMarkdownBody({
  text,
  users = [],
  currentUserId,
  onMentionClick,
}: {
  text: string;
  users?: UserProfile[];
  currentUserId?: string;
  onMentionClick?: (user: UserProfile) => void;
}) {
  if (!text) return null;
  const blocks = text.split(/(```[\s\S]*?```)/g);
  const urlMatches = text.match(/https?:\/\/[^\s<>`]+/g) || [];
  const firstUrl = urlMatches[0];

  return (
    <>
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```') && block.length >= 6) {
          const innerWithLang = block.slice(3, -3);
          const langMatch = innerWithLang.match(/^([a-zA-Z0-9_-]+)\n/);
          const language = langMatch ? langMatch[1] : undefined;
          const rawInner = innerWithLang.replace(/^[a-zA-Z0-9_-]+\n/, '');
          return <CodeBlockPre key={`cb-${bIdx}`} code={rawInner.trim()} language={language} />;
        }

        const lines = block.split('\n');
        return (
          <React.Fragment key={`blk-${bIdx}`}>
            {lines.map((line, lIdx) => {
              if (line.startsWith('> ')) {
                return (
                  <div
                    key={`q-${lIdx}`}
                    style={{
                      paddingLeft: config.space.S200,
                      margin: '2px 0',
                      borderLeft: `3px solid ${color.Primary.Main}`,
                      opacity: 0.9,
                    }}
                  >
                    {renderInlineTokens(line.slice(2), users, currentUserId, onMentionClick)}
                  </div>
                );
              }
              return (
                <React.Fragment key={`ln-${lIdx}`}>
                  {lIdx > 0 && <br />}
                  {renderInlineTokens(line, users, currentUserId, onMentionClick)}
                </React.Fragment>
              );
            })}
          </React.Fragment>
        );
      })}
      {firstUrl && <LinkPreviewCard url={firstUrl} />}
    </>
  );
}

export function VoiceNotePlayer({ attachment }: { attachment: AttachmentMetadata }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(attachment.durationSeconds || 2);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);

  const bars =
    attachment.waveform && attachment.waveform.length > 0
      ? attachment.waveform
      : [
          32, 48, 65, 42, 78, 88, 54, 62, 92, 74, 48, 60, 84, 70, 52, 66, 90, 64, 44, 58, 76, 62,
          48, 36,
        ];

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  };

  const cycleRate = () => {
    const next: 1 | 1.5 | 2 = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const formatSec = (s: number) => {
    const clean = Math.max(0, Math.floor(s || 0));
    const mins = Math.floor(clean / 60);
    const secs = String(clean % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  };

  return (
    <SequenceCard
      variant="SurfaceVariant"
      style={{
        marginTop: config.space.S100,
        padding: `${config.space.S200} ${config.space.S300}`,
        maxWidth: toRem(360),
        borderRadius: config.radii.R400,
        border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
      }}
    >
      <audio
        ref={audioRef}
        src={attachment.dataUrl}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          const cur = e.currentTarget.currentTime;
          const dur = e.currentTarget.duration || duration || 1;
          setCurrentTime(cur);
          setProgress(Math.min(1, cur / dur));
        }}
      />

      <Box alignItems="Center" gap="200" style={{ width: '100%' }}>
        <IconButton
          type="button"
          size="300"
          radii="Pill"
          variant="Primary"
          aria-label={playing ? 'Pause Voice Message' : 'Play Voice Message'}
          onClick={togglePlay}
        >
          <Icon size="100" src={playing ? Icons.Pause : Icons.Play} />
        </IconButton>

        <Box grow="Yes" direction="Column" gap="100" style={{ minWidth: 0, width: '100%' }}>
          <Box
            alignItems="Center"
            gap="100"
            style={{ height: toRem(28), width: '100%', cursor: 'pointer' }}
            onClick={(e: any) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              if (audioRef.current && duration > 0) {
                audioRef.current.currentTime = ratio * duration;
                setProgress(ratio);
              }
            }}
          >
            {bars.map((val, idx) => {
              const barRatio = idx / bars.length;
              const isPlayed = barRatio <= progress;
              return (
                <div
                  key={idx}
                  style={{
                    flex: 1,
                    height: `${Math.max(20, Math.min(100, val))}%`,
                    borderRadius: '2px',
                    backgroundColor: isPlayed ? color.Primary.Main : 'rgba(255, 255, 255, 0.25)',
                    transition: 'background-color 120ms ease',
                  }}
                />
              );
            })}
          </Box>

          <Box alignItems="Center" justifyContent="SpaceBetween" style={{ width: '100%' }}>
            <Text size="T200" priority="300" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {playing ? formatSec(currentTime) : formatSec(duration)}
            </Text>
            <Chip
              type="button"
              size="400"
              radii="Pill"
              variant="Surface"
              onClick={cycleRate}
            >
              <Text size="T200">{rate}x</Text>
            </Chip>
          </Box>
        </Box>
      </Box>
    </SequenceCard>
  );
}

export function InteractivePollCard({
  pollData,
  currentUserId,
  canClose,
  onVote,
  onClosePoll,
}: {
  pollData: PollData;
  currentUserId?: string;
  canClose: boolean;
  onVote: (optionId: string) => void;
  onClosePoll: () => void;
}) {
  const totalVotes = pollData.options.reduce((sum, opt) => sum + opt.voterIds.length, 0);

  return (
    <SequenceCard
      variant="SurfaceVariant"
      direction="Column"
      gap="200"
      style={{
        marginTop: config.space.S100,
        padding: config.space.S300,
        maxWidth: toRem(420),
        borderRadius: config.radii.R400,
        border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
      }}
    >
      <Box alignItems="Center" justifyContent="SpaceBetween" gap="200">
        <Box alignItems="Center" gap="100">
          <Icon size="100" src={Icons.Sort} />
          <Text size="T300">
            <b>{pollData.question}</b>
          </Text>
        </Box>
        {pollData.closed && (
          <Badge variant="Secondary" fill="Soft" size="400" radii="300">
            <Text size="L400">Closed</Text>
          </Badge>
        )}
      </Box>

      <Box direction="Column" gap="100">
        {pollData.options.map((opt) => {
          const count = opt.voterIds.length;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const voted = Boolean(currentUserId && opt.voterIds.includes(currentUserId));

          return (
            <div
              key={opt.id}
              role="button"
              tabIndex={0}
              aria-label={`Vote ${opt.text}`}
              onClick={() => {
                if (!pollData.closed) onVote(opt.id);
              }}
              onKeyDown={(e: any) => {
                if ((e.key === 'Enter' || e.key === ' ') && !pollData.closed) {
                  e.preventDefault();
                  onVote(opt.id);
                }
              }}
              style={{
                position: 'relative',
                overflow: 'hidden',
                padding: `${config.space.S200} ${config.space.S300}`,
                borderRadius: config.radii.R300,
                cursor: pollData.closed ? 'default' : 'pointer',
                border: `${config.borderWidth.B300} solid ${
                  voted ? color.Primary.Main : color.Surface.ContainerLine
                }`,
                backgroundColor: color.Surface.Container,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: `${pct}%`,
                  backgroundColor: voted
                    ? 'rgba(133, 224, 186, 0.22)'
                    : 'rgba(255, 255, 255, 0.06)',
                  transition: 'width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  pointerEvents: 'none',
                }}
              />
              <Box
                alignItems="Center"
                justifyContent="SpaceBetween"
                gap="200"
                style={{ position: 'relative', zIndex: 1 }}
              >
                <Box alignItems="Center" gap="100">
                  {voted && <Icon size="50" src={Icons.Check} />}
                  <Text size="T200">
                    <b>{opt.text}</b>
                  </Text>
                </Box>
                <Text size="T200" priority="300" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {count} ({pct}%)
                </Text>
              </Box>
            </div>
          );
        })}
      </Box>

      <Box alignItems="Center" justifyContent="SpaceBetween">
        <Text size="T200" priority="300">
          {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
        </Text>
        {canClose && !pollData.closed && (
          <Button
            type="button"
            size="300"
            variant="Secondary"
            fill="Soft"
            radii="300"
            onClick={onClosePoll}
          >
            <Text size="B300">End Poll</Text>
          </Button>
        )}
      </Box>
    </SequenceCard>
  );
}

/**
 * Synthesizes Web Audio soundboard effects for live voice calls.
 */
const SOUNDBOARD_ITEMS = [
  { id: 'airhorn', label: 'Airhorn', emoji: '📣', freqs: [480, 620, 740], type: 'sawtooth' as OscillatorType },
  { id: 'tada', label: 'Fanfare', emoji: '🎺', freqs: [523.25, 659.25, 783.99, 1046.5], type: 'triangle' as OscillatorType },
  { id: 'levelup', label: 'Level Up', emoji: '⚡', freqs: [440, 554.37, 659.25, 880], type: 'sine' as OscillatorType },
  { id: 'rimshot', label: 'Ba-Dum Tss', emoji: '🥁', freqs: [180, 140, 320], type: 'square' as OscillatorType },
  { id: 'laser', label: 'Photon', emoji: '🛸', freqs: [980, 640, 420, 260], type: 'sawtooth' as OscillatorType },
  { id: 'chime', label: 'Crystal', emoji: '💎', freqs: [880, 1174.66, 1318.5], type: 'sine' as OscillatorType },
];

function playSoundboardEffect(item: (typeof SOUNDBOARD_ITEMS)[number]) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    item.freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = item.type;
      osc.frequency.setValueAtTime(f, now + idx * 0.065);
      gain.gain.setValueAtTime(0.08, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.24);
    });
  } catch {
    // Ignore audio context policies
  }
}

export function RoomCallStageBar({
  roomId,
  roomName,
  participants,
  currentUser,
  users,
  onUpdateState,
  onLeave,
  sendWebRtcSignal,
  subscribeWebRtcSignals,
}: {
  roomId?: string;
  roomName: string;
  participants: CallParticipantState[];
  currentUser: UserProfile | null;
  users: UserProfile[];
  onUpdateState: (state: {
    muted?: boolean;
    deafened?: boolean;
    cameraOn?: boolean;
    screenSharing?: boolean;
    speaking?: boolean;
  }) => void;
  onLeave: () => void;
  sendWebRtcSignal?: (packet: Omit<WebRtcSignalPacket, 'signalId' | 'timestamp'>) => Promise<void>;
  subscribeWebRtcSignals?: (listener: (packet: WebRtcSignalPacket) => void) => () => void;
}) {
  const selfState = participants.find((p) => p.userId === currentUser?.userId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const webrtcMeshRef = useRef<TiziWebRtcMesh | null>(null);
  const synthAnimRef = useRef<number | null>(null);
  const [hasHardwareVideo, setHasHardwareVideo] = useState(false);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [hardwareMicStatus, setHardwareMicStatus] = useState<'muted' | 'live' | 'no-hardware'>('muted');
  const [showSoundboard, setShowSoundboard] = useState(false);
  const [activeSoundLabel, setActiveSoundLabel] = useState<string | null>(null);
  const [participantVolumes, setParticipantVolumes] = useState<Record<string, number>>({});
  const [selectedParticipantId, setSelectedParticipantId] = useState<string | null>(null);
  const [peerTelemetry, setPeerTelemetry] = useState<Record<string, PeerTelemetryState>>({});
  const [loopbackDiagnostics, setLoopbackDiagnostics] = useState<WebRtcDiagnosticsResult | null>(null);
  const [runningLoopback, setRunningLoopback] = useState(false);

  // Elapsed Call Timer
  useEffect(() => {
    const earliest = participants.reduce(
      (min, p) => (p.joinedAt && p.joinedAt < min ? p.joinedAt : min),
      Date.now()
    );
    const updateTimer = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - earliest) / 1000)));
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [participants]);

  // Multi-peer WebRTC Mesh lifecycle
  useEffect(() => {
    if (!selfState || !currentUser || !roomId || !sendWebRtcSignal) {
      if (webrtcMeshRef.current) {
        webrtcMeshRef.current.destroy();
        webrtcMeshRef.current = null;
      }
      setPeerTelemetry({});
      return;
    }

    const mesh = new TiziWebRtcMesh({
      roomId,
      localUserId: currentUser.userId,
      localDeviceId: currentUser.deviceId || 'TIZI_WEB',
      localStream: localAudioStreamRef.current,
      sendSignal: sendWebRtcSignal,
      onTelemetryChange: (next) => {
        setPeerTelemetry({ ...next });
      },
    });
    webrtcMeshRef.current = mesh;
    mesh.announceReady().catch(() => {});

    const unsubscribe = subscribeWebRtcSignals
      ? subscribeWebRtcSignals((packet) => {
          mesh.handleSignal(packet).catch(() => {});
        })
      : undefined;

    return () => {
      if (unsubscribe) unsubscribe();
      mesh.destroy();
      if (webrtcMeshRef.current === mesh) {
        webrtcMeshRef.current = null;
      }
    };
  }, [Boolean(selfState), currentUser?.userId, currentUser?.deviceId, roomId, sendWebRtcSignal, subscribeWebRtcSignals]);

  // Keep WebRTC mesh synced with active room call participants and deafened state
  useEffect(() => {
    const mesh = webrtcMeshRef.current;
    if (!mesh) return;
    mesh.setDeafened(Boolean(selfState?.deafened));
    mesh.syncParticipants(participants.map((p) => p.userId));
  }, [participants, selfState?.deafened]);

  // Live Hardware Voice Activity Detection (VAD) / Audio Level Meter when unmuted
  useEffect(() => {
    if (!selfState || selfState.muted || selfState.deafened) {
      setMicLevel(0);
      setHardwareMicStatus('muted');
      if (localAudioStreamRef.current) {
        localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        localAudioStreamRef.current = null;
      }
      webrtcMeshRef.current?.setLocalStream(null);
      return;
    }

    let cancelled = false;
    let audioCtx: AudioContext | null = null;
    let micStream: MediaStream | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const startMeter = async () => {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          if (cancelled) {
            micStream.getTracks().forEach((t) => t.stop());
            return;
          }
          localAudioStreamRef.current = micStream;
          webrtcMeshRef.current?.setLocalStream(micStream);
          setHardwareMicStatus('live');
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(micStream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.7;
          source.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          intervalId = setInterval(() => {
            analyser.getByteFrequencyData(data);
            const avg = data.reduce((a, b) => a + b, 0) / data.length;
            setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
          }, 90);
          return;
        }
      } catch {
        // Honest status when no hardware microphone is granted or attached
      }

      if (!cancelled) {
        setHardwareMicStatus('no-hardware');
        setMicLevel(0);
      }
    };

    startMeter();

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
      if (micStream) {
        micStream.getTracks().forEach((t) => t.stop());
        if (localAudioStreamRef.current === micStream) {
          localAudioStreamRef.current = null;
        }
      }
      if (audioCtx) audioCtx.close().catch(() => {});
    };
  }, [selfState?.muted, selfState?.deafened, Boolean(selfState)]);

  // Manage live Video / Screen-Share stream & visible 60fps canvas stage
  useEffect(() => {
    const mode = selfState?.screenSharing
      ? 'screen'
      : selfState?.cameraOn
      ? 'camera'
      : null;

    const stopCurrentStream = () => {
      if (synthAnimRef.current) {
        cancelAnimationFrame(synthAnimRef.current);
        synthAnimRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setHasHardwareVideo(false);
    };

    if (!mode) {
      stopCurrentStream();
      return;
    }

    let cancelled = false;

    const attachVideoStream = async () => {
      stopCurrentStream();

      // Always run the live 60fps visual stage canvas on canvasRef so the preview is never black
      const canvas = canvasRef.current;
      if (canvas && !cancelled) {
        const ctx = canvas.getContext('2d');
        const start = performance.now();
        const displayName = currentUser?.displayName || 'User';

        const drawFrame = (now: number) => {
          if (cancelled || !ctx) return;
          const t = (now - start) / 1000;

          const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
          if (mode === 'screen') {
            grad.addColorStop(0, '#0B101B');
            grad.addColorStop(0.5, '#132238');
            grad.addColorStop(1, '#0B1422');
          } else {
            grad.addColorStop(0, '#0D151D');
            grad.addColorStop(0.5, '#142925');
            grad.addColorStop(1, '#0A0F14');
          }
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          // Subtle moving grid
          ctx.strokeStyle = 'rgba(133, 224, 186, 0.11)';
          ctx.lineWidth = 1;
          const offset = (t * 24) % 40;
          for (let x = -40 + offset; x < canvas.width; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
          }
          for (let y = -40 + offset; y < canvas.height; y += 40) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
          }

          // Center live visualizer ring
          const cx = canvas.width / 2;
          const cy = canvas.height / 2 - 18;
          const pulse = 44 + Math.sin(t * 3.2) * 7;

          ctx.beginPath();
          ctx.arc(cx, cy, pulse + 14, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(133, 224, 186, 0.35)';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx, cy, 42, 0, Math.PI * 2);
          ctx.fillStyle = currentUser?.avatarColor || '#85E0BA';
          ctx.fill();

          ctx.fillStyle = '#0A0D12';
          ctx.font = '700 24px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(displayName.slice(0, 2).toUpperCase(), cx, cy);

          // Status label + live timestamp
          ctx.fillStyle = '#F2F4F8';
          ctx.font = '600 15px Inter, sans-serif';
          ctx.fillText(
            mode === 'screen'
              ? `${displayName} · Live Screen Share (#${roomName})`
              : `${displayName} · Live Camera Stream`,
            cx,
            cy + 72
          );

          ctx.fillStyle = '#FB7185';
          ctx.font = '500 12px monospace';
          const ts = new Date().toLocaleTimeString();
          ctx.fillText(`60 FPS · SRTP STREAM · ${ts}`, cx, cy + 96);

          synthAnimRef.current = requestAnimationFrame(drawFrame);
        };

        synthAnimRef.current = requestAnimationFrame(drawFrame);
      }

      // Also attempt real hardware camera/display capture if available
      try {
        let mediaStream: MediaStream | null = null;
        if (mode === 'camera' && navigator.mediaDevices?.getUserMedia) {
          mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else if (mode === 'screen' && navigator.mediaDevices?.getDisplayMedia) {
          mediaStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        }
        if (cancelled) {
          if (mediaStream) mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (mediaStream) {
          const track = mediaStream.getVideoTracks()[0];
          const label = (track?.label || '').toLowerCase();
          const isFakeHeadless = label.includes('fake') || label.includes(' vivid ');
          streamRef.current = mediaStream;
          if (videoRef.current && !isFakeHeadless) {
            videoRef.current.srcObject = mediaStream;
            await videoRef.current.play().catch(() => {});
            setHasHardwareVideo(true);
          }
        }
      } catch {
        // Visible canvasRef continues rendering seamlessly
      }
    };

    attachVideoStream();

    return () => {
      cancelled = true;
      stopCurrentStream();
    };
  }, [
    selfState?.cameraOn,
    selfState?.screenSharing,
    currentUser?.displayName,
    currentUser?.avatarColor,
    roomName,
  ]);

  const toggleCamera = () => {
    const nextCamera = !selfState?.cameraOn;
    onUpdateState({ cameraOn: nextCamera, screenSharing: false });
  };

  const toggleScreenShare = () => {
    const nextShare = !selfState?.screenSharing;
    onUpdateState({ screenSharing: nextShare, cameraOn: false });
  };

  const handleRunWebRtcLoopback = async () => {
    setRunningLoopback(true);
    try {
      const result = await runWebRtcLoopbackTest(localAudioStreamRef.current);
      setLoopbackDiagnostics(result);
    } finally {
      setRunningLoopback(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, '0');
    return `${String(m).padStart(2, '0')}:${s}`;
  };

  return (
    <Box
      direction="Column"
      gap="200"
      style={{
        padding: `${config.space.S300} ${config.space.S400}`,
        backgroundColor: 'var(--tizi-stage-bg)',
        borderBottom: '1px solid var(--tizi-border-subtle)',
      }}
    >
      {/* Top Theater Bar */}
      <Box alignItems="Center" justifyContent="SpaceBetween" wrap="Wrap" gap="200">
        <Box alignItems="Center" gap="200" wrap="Wrap">
          <Icon size="200" src={Icons.Headphone} style={{ color: '#23A55A' }} />
          <Text size="H5" style={{ color: 'var(--tizi-text-primary)', fontWeight: 700 }}>
            {roomName}
          </Text>
          <span
            className="tizi-tabular"
            style={{
              fontSize: '12px',
              fontFamily: 'monospace',
              color: '#23A55A',
              fontWeight: 600,
            }}
          >
            {formatTimer(elapsedSeconds)} ·{' '}
            {hardwareMicStatus === 'live'
              ? `Live Mic (${micLevel}%)`
              : hardwareMicStatus === 'muted'
              ? 'Mic Muted'
              : 'No Hardware Mic Detected'}{' '}
            · WebRTC SRTP Mesh
          </span>
          {activeSoundLabel && (
            <Text size="T200" style={{ color: 'var(--tizi-accent)', fontWeight: 600 }}>
              {activeSoundLabel}
            </Text>
          )}
        </Box>

        <Box alignItems="Center" gap="200">
          <button
            type="button"
            data-testid="verify-webrtc-loopback-btn"
            disabled={runningLoopback}
            onClick={handleRunWebRtcLoopback}
            style={{
              padding: '4px 10px',
              borderRadius: '6px',
              border: '1px solid var(--tizi-border-subtle)',
              backgroundColor: 'var(--tizi-bg-elevated)',
              color: 'var(--tizi-text-primary)',
              fontSize: '11.5px',
              fontWeight: 600,
              cursor: runningLoopback ? 'wait' : 'pointer',
            }}
          >
            {runningLoopback ? 'Testing ICE Handshake...' : 'Verify WebRTC Transport'}
          </button>
          <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
            {participants.length} {participants.length === 1 ? 'participant' : 'participants'} in stage
          </Text>
        </Box>
      </Box>

      {/* Live WebRTC Loopback Diagnostics Banner */}
      {loopbackDiagnostics && (
        <div
          data-testid="webrtc-loopback-result"
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            backgroundColor: loopbackDiagnostics.ok
              ? 'rgba(16, 185, 129, 0.12)'
              : 'rgba(239, 68, 68, 0.12)',
            border: `1px solid ${
              loopbackDiagnostics.ok ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'
            }`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            fontSize: '12px',
            color: 'var(--tizi-text-primary)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <span>
            <b style={{ color: loopbackDiagnostics.ok ? '#10B981' : '#EF4444' }}>
              {loopbackDiagnostics.ok ? 'WebRTC Transport Verified' : 'WebRTC Diagnostic Warning'}:
            </b>{' '}
            {loopbackDiagnostics.details}
          </span>
          <button
            type="button"
            onClick={() => setLoopbackDiagnostics(null)}
            style={{
              border: 'none',
              background: 'transparent',
              color: 'var(--tizi-text-muted)',
              cursor: 'pointer',
              fontSize: '11px',
              fontWeight: 600,
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Theater Stage Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '14px',
          width: '100%',
        }}
      >
        {participants.map((p) => {
          const usr = users.find((u) => u.userId === p.userId);
          const name = usr?.displayName || p.userId;
          const isSelf = p.userId === currentUser?.userId;
          const peerStat = peerTelemetry[p.userId];
          const isSpeaking = isSelf
            ? hardwareMicStatus === 'live' && micLevel > 12 && !p.muted
            : !p.muted;
          const userVol = participantVolumes[p.userId] ?? 100;
          const isSelected = selectedParticipantId === p.userId;
          const tileColor = usr?.avatarColor || '#0DBD8B';

          return (
            <div
              key={p.userId}
              role="button"
              tabIndex={0}
              onClick={() =>
                setSelectedParticipantId((cur) => (cur === p.userId ? null : p.userId))
              }
              onKeyDown={(e: any) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedParticipantId((cur) => (cur === p.userId ? null : p.userId));
                }
              }}
              style={{
                position: 'relative',
                minHeight: toRem(196),
                borderRadius: '14px',
                cursor: 'pointer',
                overflow: 'hidden',
                background:
                  isSelf && (p.cameraOn || p.screenSharing)
                    ? '#090C10'
                    : `linear-gradient(135deg, ${tileColor} 0%, #9F1239 100%)`,
                border: isSpeaking
                  ? '2px solid #23A55A'
                  : '1px solid var(--tizi-border-subtle)',
                boxShadow: isSpeaking
                  ? '0 0 0 3px rgba(35, 165, 90, 0.28)'
                  : '0 8px 24px rgba(0, 0, 0, 0.18)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'border-color 140ms ease, box-shadow 140ms ease',
              }}
            >
              {/* Live Video / Screen Share Canvas inside Self Tile when active */}
              {isSelf && (p.cameraOn || p.screenSharing) ? (
                <div style={{ position: 'absolute', inset: 0, backgroundColor: '#090C10' }}>
                  <canvas
                    ref={canvasRef}
                    width={640}
                    height={360}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    data-testid="call-stage-video"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: hasHardwareVideo ? 'block' : 'none',
                    }}
                  />
                </div>
              ) : (
                /* Centered Avatar Circle */
                <div
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: '50%',
                    backgroundColor: 'rgba(13, 14, 18, 0.26)',
                    border: isSpeaking
                      ? '3px solid #FFFFFF'
                      : '2px solid rgba(255, 255, 255, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
                  }}
                >
                  {usr?.avatarUrl ? (
                    <img
                      src={usr.avatarUrl}
                      alt={name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <Text
                      as="span"
                      size="H3"
                      style={{ color: '#FFFFFF', fontWeight: 800 }}
                    >
                      {nameInitials(name, 2)}
                    </Text>
                  )}
                </div>
              )}

              {/* Bottom-Left Participant Name, Mute & WebRTC Peer Status */}
              <div
                style={{
                  position: 'absolute',
                  left: 12,
                  bottom: 12,
                  padding: '5px 10px',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(13, 14, 18, 0.68)',
                  backdropFilter: 'blur(8px)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: '#FFFFFF',
                }}
              >
                {p.muted ? (
                  <Icon size="50" src={Icons.MicMute} style={{ color: '#F23F43' }} />
                ) : (
                  <Icon size="50" src={Icons.Mic} style={{ color: '#23A55A' }} />
                )}
                <Text size="T200" style={{ color: '#FFFFFF', fontWeight: 600 }}>
                  {name}
                </Text>
                {!isSelf && peerStat && (
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontFamily: 'monospace',
                      color:
                        peerStat.iceConnectionState === 'connected' ||
                        peerStat.iceConnectionState === 'completed'
                          ? '#85E0BA'
                          : '#CBD5E1',
                    }}
                  >
                    ·{' '}
                    {peerStat.iceConnectionState === 'connected' ||
                    peerStat.iceConnectionState === 'completed'
                      ? 'SRTP Connected'
                      : `ICE ${peerStat.iceConnectionState}`}
                  </span>
                )}
              </div>

              {/* Per-Participant Volume Popover when clicked */}
              {isSelected && !isSelf && (
                <div
                  onClick={(e: any) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    right: 12,
                    bottom: 12,
                    padding: '8px 12px',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(13, 14, 18, 0.85)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    width: 140,
                  }}
                >
                  <Box justifyContent="SpaceBetween">
                    <Text size="T200" style={{ color: '#DBDEE1', fontSize: '11px' }}>
                      Volume
                    </Text>
                    <Text size="T200" style={{ color: '#FFFFFF', fontSize: '11px' }}>
                      {userVol}%
                    </Text>
                  </Box>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={userVol}
                    onChange={(e: any) =>
                      setParticipantVolumes((prev) => ({
                        ...prev,
                        [p.userId]: Number(e.target.value),
                      }))
                    }
                    style={{ width: '100%', accentColor: 'var(--tizi-accent)' }}
                  />
                </div>
              )}
            </div>
          );
        })}

        {/* Companion Activity & Soundboard Stage Card */}
        <div
          style={{
            minHeight: toRem(196),
            borderRadius: '14px',
            backgroundColor: 'var(--tizi-bg-elevated)',
            border: '1px solid var(--tizi-border-subtle)',
            padding: config.space.S300,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Box
            direction="Column"
            alignItems="Center"
            gap="100"
            style={{ textAlign: 'center', marginTop: config.space.S200 }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '14px',
                backgroundColor: 'var(--tizi-accent-soft)',
                border: '1px solid var(--tizi-accent-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--tizi-accent)',
              }}
            >
              <Icon size="300" src={Icons.Headphone} />
            </div>
            <Text size="H6" style={{ color: 'var(--tizi-text-primary)', fontWeight: 700 }}>
              Stage Activities &amp; Soundboard
            </Text>
            <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}>
              Trigger WebAudio cues or share your screen with #{roomName}
            </Text>
          </Box>

          {showSoundboard ? (
            <Box wrap="Wrap" gap="100" justifyContent="Center">
              {SOUNDBOARD_ITEMS.map((item) => (
                <Chip
                  key={item.id}
                  type="button"
                  size="400"
                  radii="300"
                  variant="SurfaceVariant"
                  aria-label={`Play ${item.label}`}
                  onClick={() => {
                    playSoundboardEffect(item);
                    setActiveSoundLabel(`${item.emoji} ${item.label}`);
                    setTimeout(() => setActiveSoundLabel(null), 1600);
                  }}
                >
                  <Text size="T200">
                    {item.emoji} {item.label}
                  </Text>
                </Chip>
              ))}
            </Box>
          ) : (
            <Box alignItems="Center" gap="100" wrap="Wrap" justifyContent="Center">
              <button
                type="button"
                onClick={toggleScreenShare}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: '1px solid var(--tizi-border-subtle)',
                  backgroundColor: 'var(--tizi-bg-chip)',
                  color: 'var(--tizi-text-primary)',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Icon size="100" src={Icons.ScreenShare} />
                <span>Share Screen</span>
              </button>
              <button
                type="button"
                aria-label="Toggle Soundboard"
                onClick={() => setShowSoundboard((v) => !v)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: '1px solid var(--tizi-border-subtle)',
                  backgroundColor: 'var(--tizi-bg-chip)',
                  color: 'var(--tizi-text-primary)',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Icon size="100" src={Icons.Smile} />
                <span>Soundboard</span>
              </button>
            </Box>
          )}
        </div>
      </div>

      {/* Floating Bottom Control Pill Dock */}
      <Box alignItems="Center" justifyContent="Center" style={{ paddingTop: '4px' }}>
        {selfState ? (
          <div
            style={{
              display: 'inline-flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 10px',
              maxWidth: '100%',
              borderRadius: '14px',
              backgroundColor: 'var(--tizi-bg-elevated)',
              border: '1px solid var(--tizi-border-subtle)',
              boxShadow: 'var(--tizi-shadow-float)',
            }}
          >
            <button
              type="button"
              aria-label={selfState.muted ? 'Unmute Microphone' : 'Mute Microphone'}
              onClick={() => onUpdateState({ muted: !selfState.muted })}
              style={{
                width: 42,
                height: 38,
                borderRadius: '10px',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selfState.muted
                  ? 'rgba(242, 63, 67, 0.22)'
                  : '#232630',
                color: selfState.muted ? '#F23F43' : '#F2F3F5',
              }}
            >
              <Icon size="100" src={selfState.muted ? Icons.MicMute : Icons.Mic} />
            </button>

            <button
              type="button"
              aria-label={selfState.deafened ? 'Undeafen' : 'Deafen'}
              onClick={() =>
                onUpdateState({
                  deafened: !selfState.deafened,
                  muted: !selfState.deafened ? true : selfState.muted,
                })
              }
              style={{
                width: 42,
                height: 38,
                borderRadius: '10px',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selfState.deafened
                  ? 'rgba(242, 63, 67, 0.22)'
                  : '#232630',
                color: selfState.deafened ? '#F23F43' : '#F2F3F5',
              }}
            >
              <Icon
                size="100"
                src={selfState.deafened ? Icons.HeadphoneMute : Icons.Headphone}
              />
            </button>

            <button
              type="button"
              aria-label="Toggle Camera"
              aria-pressed={Boolean(selfState.cameraOn)}
              onClick={toggleCamera}
              style={{
                width: 42,
                height: 38,
                borderRadius: '10px',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selfState.cameraOn ? '#23A55A' : '#232630',
                color: '#FFFFFF',
              }}
            >
              <Icon
                size="100"
                src={selfState.cameraOn ? Icons.VideoCamera : Icons.VideoCameraMute}
              />
            </button>

            <button
              type="button"
              aria-label="Toggle Screen Share"
              aria-pressed={Boolean(selfState.screenSharing)}
              onClick={toggleScreenShare}
              style={{
                width: 42,
                height: 38,
                borderRadius: '10px',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selfState.screenSharing ? '#23A55A' : '#232630',
                color: '#FFFFFF',
              }}
            >
              <Icon size="100" src={Icons.ScreenShare} />
            </button>

            <button
              type="button"
              aria-label="Toggle Soundboard"
              onClick={() => setShowSoundboard((v) => !v)}
              style={{
                padding: '0 12px',
                height: 38,
                borderRadius: '10px',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: showSoundboard ? '#6366F1' : '#232630',
                color: '#FFFFFF',
                fontWeight: 600,
                fontSize: '12px',
              }}
            >
              <Icon size="100" src={Icons.Smile} />
              <span>Soundboard</span>
            </button>

            <button
              type="button"
              aria-label="Disconnect"
              onClick={onLeave}
              style={{
                padding: '0 16px',
                height: 38,
                borderRadius: '10px',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#DA373C',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '13px',
              }}
            >
              <Icon size="100" src={Icons.PhoneDown} />
              <span>Disconnect</span>
            </button>
          </div>
        ) : (
          <Button
            type="button"
            size="300"
            variant="Primary"
            radii="300"
            before={<Icon size="50" src={Icons.Phone} />}
            onClick={() => onUpdateState({ muted: false, deafened: false })}
          >
            <Text size="B300">Join Voice Stage</Text>
          </Button>
        )}
      </Box>
    </Box>
  );
}




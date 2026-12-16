import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Check,
  Copy,
  Download,
  Headphones,
  Link2,
  Mic,
  MicOff,
  MonitorUp,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Smile,
  Video,
  VideoOff,
  VolumeX,
} from 'lucide-react';
import { getMessageTextDirection, triggerMediaDownload } from './telegramMessageHelpers';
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
import { TelegramAvatar } from './TelegramAvatar';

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
    for (let i = 0; i < str.length; i += 1) {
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

  for (let i = 0; i < numSamples; i += 1) {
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
  for (let i = 0; i < bytes.byteLength; i += 1) {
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
      onClick={(e) => {
        e.stopPropagation();
        setRevealed((v) => !v);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setRevealed((v) => !v);
        }
      }}
      style={{
        display: 'inline-block',
        padding: '0 6px',
        borderRadius: '5px',
        cursor: 'pointer',
        backgroundColor: revealed
          ? 'color-mix(in srgb, currentColor 14%, transparent)'
          : 'color-mix(in srgb, currentColor 22%, transparent)',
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
    <div className="tg-code-block" dir="ltr" style={{ direction: 'ltr', textAlign: 'left' }}>
      <div className="tg-code-header">
        <span>{language || 'Code'}</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigator.clipboard?.writeText(code).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          style={{
            border: '1px solid var(--tg-border-strong)',
            backgroundColor: 'var(--tg-bg-primary)',
            color: 'var(--tg-text-primary)',
            borderRadius: '6px',
            padding: '2px 8px',
            fontSize: '11px',
            fontWeight: 600,
            textTransform: 'none',
            letterSpacing: 0,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre
        style={{
          margin: 0,
          padding: '10px 12px',
          overflowX: 'auto',
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          fontSize: '0.86em',
          lineHeight: 1.5,
        }}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

function LinkPreviewCard({
  url,
  isOwn = false,
  isDarkTheme = true,
}: {
  url: string;
  isOwn?: boolean;
  isDarkTheme?: boolean;
}) {
  let hostname = url;
  let path = '';
  try {
    const parsed = new URL(url);
    hostname = parsed.hostname.replace(/^www\./, '');
    path = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '';
  } catch {
    // ignore malformed URL
  }

  const highContrastOut = isOwn && isDarkTheme;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '3px',
        marginTop: '6px',
        padding: '8px 11px',
        width: '100%',
        maxWidth: '420px',
        borderRadius: '10px',
        border: highContrastOut
          ? '1px solid rgba(255, 255, 255, 0.24)'
          : '1px solid var(--tg-border-strong)',
        backgroundColor: highContrastOut ? 'rgba(0, 0, 0, 0.22)' : 'var(--tg-bg-secondary)',
        textDecoration: 'none',
        color: 'inherit',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '11.5px',
          fontWeight: 700,
          color: highContrastOut ? '#FFFFFF' : 'var(--tg-accent)',
        }}
      >
        <Link2 size={13} />
        <span>{hostname}</span>
      </div>
      <div
        style={{
          fontSize: '12.5px',
          fontWeight: 500,
          opacity: 0.86,
          wordBreak: 'break-all',
        }}
      >
        {hostname}
        {path}
      </div>
    </a>
  );
}

function findMentionedUser(rawToken: string, users: UserProfile[]): UserProfile | undefined {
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
  onMentionClick?: (user: UserProfile) => void,
  isOwn = false,
  isDarkTheme = true
): React.ReactNode {
  const tokenRegex =
    /(\|\|[^|]+\|\||`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*\n]+\*|https?:\/\/[^\s<>]+|@[a-zA-Z0-9_.-]+(?::[a-zA-Z0-9_.-]+)?)/g;
  const parts = text.split(tokenRegex);
  const highContrastOut = isOwn && isDarkTheme;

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
            borderRadius: '5px',
            backgroundColor: highContrastOut
              ? 'rgba(0, 0, 0, 0.24)'
              : 'color-mix(in srgb, currentColor 12%, transparent)',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '0.88em',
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
          style={{
            color: highContrastOut ? '#FFFFFF' : 'var(--tg-accent)',
            textDecoration: 'underline',
          }}
        >
          {part}
        </a>
      );
    }
    if (/^@[a-zA-Z0-9_.-]+(?::[a-zA-Z0-9_.-]+)?$/.test(part)) {
      const matchedUser = findMentionedUser(part, users);
      const isSelfMention = Boolean(
        matchedUser && currentUserId && matchedUser.userId === currentUserId
      );
      const label = matchedUser ? `@${matchedUser.displayName}` : part;
      const accent = highContrastOut
        ? '#FFFFFF'
        : matchedUser?.powerLevel && matchedUser.powerLevel >= 100
          ? '#D97706'
          : isSelfMention
            ? 'var(--tg-accent)'
            : '#16A34A';

      return (
        <button
          key={key}
          type="button"
          data-testid={`mention-pill-${matchedUser ? matchedUser.username : part.slice(1)}`}
          title={
            matchedUser
              ? `${matchedUser.displayName} (@${matchedUser.username}) · View profile`
              : `${part} · View profile`
          }
          onClick={(e) => {
            e.stopPropagation();
            if (matchedUser && onMentionClick) {
              onMentionClick(matchedUser);
            } else if (onMentionClick && users.length > 0) {
              const q = part.slice(1).toLowerCase();
              const fallback = users.find(
                (u) =>
                  u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q)
              );
              if (fallback) onMentionClick(fallback);
            }
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0 5px',
            margin: '0 1px',
            borderRadius: '5px',
            border: 'none',
            backgroundColor: highContrastOut
              ? 'rgba(255, 255, 255, 0.2)'
              : `color-mix(in srgb, ${accent} 14%, transparent)`,
            color: accent,
            fontWeight: 700,
            fontSize: '0.94em',
            lineHeight: 1.35,
            cursor: matchedUser || users.length > 0 ? 'pointer' : 'default',
            fontFamily: 'inherit',
            verticalAlign: 'baseline',
          }}
        >
          {label}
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
  isOwn = false,
  isDarkTheme = true,
}: {
  text: string;
  users?: UserProfile[];
  currentUserId?: string;
  onMentionClick?: (user: UserProfile) => void;
  isOwn?: boolean;
  isDarkTheme?: boolean;
}) {
  if (!text) return null;
  const blocks = text.split(/(```[\s\S]*?```)/g);
  const urlMatches = text.match(/https?:\/\/[^\s<>`]+/g) || [];
  const firstUrl = urlMatches[0];
  const highContrastOut = isOwn && isDarkTheme;
  const textDir = getMessageTextDirection(text);

  return (
    <div
      dir={textDir}
      style={{
        direction: textDir,
        textAlign: textDir === 'rtl' ? 'right' : 'left',
        unicodeBidi: 'plaintext',
      }}
    >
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
              const lineDir = getMessageTextDirection(line);
              if (line.startsWith('> ')) {
                return (
                  <div
                    key={`q-${lIdx}`}
                    dir={lineDir}
                    style={{
                      padding: '5px 10px',
                      margin: '4px 0',
                      borderRadius: '8px',
                      backgroundColor: highContrastOut
                        ? 'rgba(0, 0, 0, 0.2)'
                        : 'var(--tg-accent-soft)',
                      fontSize: '0.94em',
                      opacity: 0.94,
                      direction: lineDir,
                      textAlign: lineDir === 'rtl' ? 'right' : 'left',
                      unicodeBidi: 'plaintext',
                    }}
                  >
                    {renderInlineTokens(
                      line.slice(2),
                      users,
                      currentUserId,
                      onMentionClick,
                      isOwn,
                      isDarkTheme
                    )}
                  </div>
                );
              }
              return (
                <React.Fragment key={`ln-${lIdx}`}>
                  {lIdx > 0 && <br />}
                  <span
                    dir="auto"
                    style={{
                      unicodeBidi: 'plaintext',
                    }}
                  >
                    {renderInlineTokens(
                      line,
                      users,
                      currentUserId,
                      onMentionClick,
                      isOwn,
                      isDarkTheme
                    )}
                  </span>
                </React.Fragment>
              );
            })}
          </React.Fragment>
        );
      })}
      {firstUrl && (
        <div dir="ltr" style={{ direction: 'ltr', textAlign: 'left' }}>
          <LinkPreviewCard url={firstUrl} isOwn={isOwn} isDarkTheme={isDarkTheme} />
        </div>
      )}
    </div>
  );
}

export function VoiceNotePlayer({
  attachment,
  isOwn = false,
  isDarkTheme = true,
}: {
  attachment: AttachmentMetadata;
  isOwn?: boolean;
  isDarkTheme?: boolean;
}) {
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

  const highContrastOut = isOwn && isDarkTheme;

  return (
    <div
      style={{
        marginTop: '4px',
        padding: '6px 4px',
        maxWidth: '340px',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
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

      <button
        type="button"
        aria-label={playing ? 'Pause Voice Message' : 'Play Voice Message'}
        onClick={(e) => {
          e.stopPropagation();
          togglePlay();
        }}
        style={{
          width: 40,
          height: 40,
          borderRadius: '50%',
          border: 'none',
          backgroundColor: highContrastOut ? '#FFFFFF' : 'var(--tg-accent)',
          color: highContrastOut ? 'var(--tg-accent)' : '#FFFFFF',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
      </button>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '5px' }}>
        <div
          role="slider"
          aria-label="Voice message waveform"
          aria-valuemin={0}
          aria-valuemax={Math.max(1, Math.round(duration))}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            if (audioRef.current && duration > 0) {
              audioRef.current.currentTime = ratio * duration;
              setProgress(ratio);
            }
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '2px',
            height: 26,
            width: '100%',
            cursor: 'pointer',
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
                  backgroundColor: isPlayed
                    ? highContrastOut
                      ? '#FFFFFF'
                      : 'var(--tg-accent)'
                    : 'color-mix(in srgb, currentColor 28%, transparent)',
                  transition: 'background-color 120ms ease',
                }}
              />
            );
          })}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
            fontSize: '11.5px',
            fontVariantNumeric: 'tabular-nums',
            opacity: 0.85,
          }}
        >
          <span>{playing ? formatSec(currentTime) : formatSec(duration)}</span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              aria-label="Download voice message"
              title="Download voice message"
              onClick={(e) => {
                e.stopPropagation();
                triggerMediaDownload(
                  attachment.dataUrl,
                  attachment.name || 'voice-message.wav'
                );
              }}
              style={{
                border: 'none',
                borderRadius: '6px',
                width: 24,
                height: 22,
                padding: 0,
                backgroundColor: 'color-mix(in srgb, currentColor 14%, transparent)',
                color: 'inherit',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Download size={12} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                cycleRate();
              }}
              style={{
                border: 'none',
                borderRadius: '6px',
                padding: '2px 7px',
                backgroundColor: 'color-mix(in srgb, currentColor 14%, transparent)',
                color: 'inherit',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {rate}x
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function InteractivePollCard({
  pollData,
  currentUserId,
  canClose,
  onVote,
  onClosePoll,
  isOwn = false,
  isDarkTheme = true,
}: {
  pollData: PollData;
  currentUserId?: string;
  canClose: boolean;
  onVote: (optionId: string) => void;
  onClosePoll: () => void;
  isOwn?: boolean;
  isDarkTheme?: boolean;
}) {
  const totalVotes = pollData.options.reduce((sum, opt) => sum + opt.voterIds.length, 0);
  const highContrastOut = isOwn && isDarkTheme;

  return (
    <div
      style={{
        marginTop: '4px',
        padding: '10px 12px',
        maxWidth: '400px',
        borderRadius: '12px',
        border: highContrastOut
          ? '1px solid rgba(255, 255, 255, 0.22)'
          : '1px solid var(--tg-border-strong)',
        backgroundColor: highContrastOut ? 'rgba(0, 0, 0, 0.2)' : 'var(--tg-bg-secondary)',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 700, fontSize: '14px' }}>
          <BarChart2 size={16} style={{ color: highContrastOut ? '#FFFFFF' : 'var(--tg-accent)', flexShrink: 0 }} />
          <span dir="auto" style={{ unicodeBidi: 'plaintext' }}>{pollData.question}</span>
        </div>
        {pollData.closed && (
          <span style={{ fontSize: '11.5px', fontWeight: 700, opacity: 0.72, flexShrink: 0 }}>
            Closed
          </span>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {pollData.options.map((opt) => {
          const count = opt.voterIds.length;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const voted = Boolean(currentUserId && opt.voterIds.includes(currentUserId));

          return (
            <button
              key={opt.id}
              type="button"
              disabled={pollData.closed}
              aria-label={`Vote ${opt.text}`}
              onClick={(e) => {
                e.stopPropagation();
                if (!pollData.closed) onVote(opt.id);
              }}
              style={{
                position: 'relative',
                overflow: 'hidden',
                padding: '8px 11px',
                borderRadius: '9px',
                width: '100%',
                textAlign: 'left',
                cursor: pollData.closed ? 'default' : 'pointer',
                border: voted
                  ? highContrastOut
                    ? '1px solid rgba(255,255,255,0.68)'
                    : '1px solid var(--tg-accent)'
                  : highContrastOut
                    ? '1px solid rgba(255,255,255,0.18)'
                    : '1px solid var(--tg-border)',
                backgroundColor: highContrastOut ? 'rgba(0,0,0,0.22)' : 'var(--tg-bg-primary)',
                color: 'inherit',
                fontFamily: 'inherit',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: `${pct}%`,
                  backgroundColor: voted
                    ? highContrastOut
                      ? 'rgba(255,255,255,0.24)'
                      : 'var(--tg-accent-soft)'
                    : 'color-mix(in srgb, currentColor 8%, transparent)',
                  transition: 'width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  pointerEvents: 'none',
                }}
              />
              <div
                style={{
                  position: 'relative',
                  zIndex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  fontSize: '13px',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                  {voted && <Check size={14} />}
                  <span>{opt.text}</span>
                </span>
                <span style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.82, fontSize: '12px' }}>
                  {count} ({pct}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <span style={{ fontSize: '12px', opacity: 0.78, fontVariantNumeric: 'tabular-nums' }}>
          {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
        </span>
        {canClose && !pollData.closed && (
          <button
            type="button"
            className="tg-btn"
            style={{ height: 28, padding: '0 10px', fontSize: '12px' }}
            onClick={(e) => {
              e.stopPropagation();
              onClosePoll();
            }}
          >
            End Poll
          </button>
        )}
      </div>
    </div>
  );
}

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
    // Ignore browser audio policy errors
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
  const streamRef = useRef<MediaStream | null>(null);
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const webrtcMeshRef = useRef<TiziWebRtcMesh | null>(null);
  const [hasHardwareVideo, setHasHardwareVideo] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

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

  useEffect(() => {
    const mesh = webrtcMeshRef.current;
    if (!mesh) return;
    mesh.setDeafened(Boolean(selfState?.deafened));
    mesh.syncParticipants(participants.map((p) => p.userId));
  }, [participants, selfState?.deafened]);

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
        // Ignore when microphone permissions are unavailable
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

  useEffect(() => {
    const mode = selfState?.screenSharing
      ? 'screen'
      : selfState?.cameraOn
        ? 'camera'
        : null;

    const stopCurrentStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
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
      setVideoError(null);

      try {
        let mediaStream: MediaStream | null = null;
        if (mode === 'camera') {
          if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error('Camera access is not supported in this browser.');
          }
          mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else if (mode === 'screen') {
          if (!navigator.mediaDevices?.getDisplayMedia) {
            throw new Error('Screen sharing is not supported in this browser.');
          }
          mediaStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        }

        if (cancelled) {
          if (mediaStream) mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }

        const track = mediaStream?.getVideoTracks()[0];
        if (!mediaStream || !track) {
          throw new Error(
            mode === 'screen'
              ? 'Screen share ended without a video track.'
              : 'No camera video track detected.'
          );
        }

        track.onended = () => {
          if (!cancelled) {
            onUpdateState({ cameraOn: false, screenSharing: false });
          }
        };

        streamRef.current = mediaStream;
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          await videoRef.current.play().catch(() => {});
          setHasHardwareVideo(true);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        stopCurrentStream();
        setVideoError(
          err instanceof Error
            ? err.message
            : mode === 'screen'
              ? 'Screen share was canceled or denied.'
              : 'Camera unavailable or permission denied.'
        );
        onUpdateState({ cameraOn: false, screenSharing: false });
      }
    };

    attachVideoStream();

    return () => {
      cancelled = true;
      stopCurrentStream();
    };
  }, [selfState?.cameraOn, selfState?.screenSharing]);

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
    <section className="tg-call-stage" aria-label={`Voice call in ${roomName}`}>
      {/* Header Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: '10px',
              backgroundColor: 'rgba(49, 181, 69, 0.16)',
              color: '#31B545',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Headphones size={16} />
          </div>
          <div>
            <div style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--tg-text-primary)' }}>
              {roomName}
            </div>
            <div
              style={{
                fontSize: '12px',
                color: '#31B545',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {formatTimer(elapsedSeconds)} ·{' '}
              {hardwareMicStatus === 'live'
                ? `Live Mic (${micLevel}%)`
                : hardwareMicStatus === 'muted'
                  ? 'Mic Muted'
                  : 'No Hardware Mic'}{' '}
              · WebRTC Mesh
            </div>
          </div>
          {activeSoundLabel && (
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--tg-accent)' }}>
              {activeSoundLabel}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="tg-btn"
            style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
            data-testid="verify-webrtc-loopback-btn"
            disabled={runningLoopback}
            onClick={handleRunWebRtcLoopback}
          >
            {runningLoopback ? 'Testing ICE...' : 'Verify WebRTC'}
          </button>
          <span
            style={{
              fontSize: '12px',
              color: 'var(--tg-text-muted)',
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
            }}
          >
            {participants.length} {participants.length === 1 ? 'participant' : 'participants'}
          </span>
        </div>
      </div>

      {videoError && (
        <div
          data-testid="call-video-error"
          role="alert"
          style={{
            padding: '8px 12px',
            borderRadius: '10px',
            backgroundColor: 'rgba(239, 83, 80, 0.12)',
            border: '1px solid rgba(239, 83, 80, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            fontSize: '12.5px',
            color: 'var(--tg-text-primary)',
          }}
        >
          <span>
            <strong style={{ color: '#EF5350' }}>Video Unavailable:</strong> {videoError}
          </span>
          <button
            type="button"
            className="tg-btn tg-btn-ghost"
            style={{ height: 26, padding: '0 8px', fontSize: '11.5px' }}
            onClick={() => setVideoError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Loopback Diagnostic Feedback */}
      {loopbackDiagnostics && (
        <div
          data-testid="webrtc-loopback-result"
          style={{
            padding: '8px 12px',
            borderRadius: '10px',
            backgroundColor: loopbackDiagnostics.ok
              ? 'rgba(49, 181, 69, 0.12)'
              : 'rgba(239, 83, 80, 0.12)',
            border: `1px solid ${
              loopbackDiagnostics.ok ? 'rgba(49, 181, 69, 0.35)' : 'rgba(239, 83, 80, 0.35)'
            }`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            fontSize: '12.5px',
            color: 'var(--tg-text-primary)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <span>
            <strong style={{ color: loopbackDiagnostics.ok ? '#31B545' : '#EF5350' }}>
              {loopbackDiagnostics.ok ? 'WebRTC Transport Verified' : 'WebRTC Warning'}:
            </strong>{' '}
            {loopbackDiagnostics.details}
          </span>
          <button
            type="button"
            className="tg-btn tg-btn-ghost"
            style={{ height: 26, padding: '0 8px', fontSize: '11.5px' }}
            onClick={() => setLoopbackDiagnostics(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Participant Tiles */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '10px',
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

          return (
            <div
              key={p.userId}
              role="button"
              tabIndex={0}
              onClick={() =>
                setSelectedParticipantId((cur) => (cur === p.userId ? null : p.userId))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedParticipantId((cur) => (cur === p.userId ? null : p.userId));
                }
              }}
              style={{
                position: 'relative',
                minHeight: 164,
                borderRadius: '12px',
                cursor: 'pointer',
                overflow: 'hidden',
                backgroundColor:
                  isSelf && (p.cameraOn || p.screenSharing)
                    ? '#090C10'
                    : 'var(--tg-bg-secondary)',
                border: isSpeaking
                  ? '2px solid #31B545'
                  : '1px solid var(--tg-border-strong)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'border-color 140ms ease',
              }}
            >
              {isSelf && (p.cameraOn || p.screenSharing) && hasHardwareVideo ? (
                <div style={{ position: 'absolute', inset: 0, backgroundColor: '#090C10' }}>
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
                      display: 'block',
                    }}
                  />
                </div>
              ) : (
                <>
                  {isSelf && (p.cameraOn || p.screenSharing) && (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{ display: 'none' }}
                    />
                  )}
                  <TelegramAvatar
                    name={name}
                    seed={p.userId}
                    avatarUrl={usr?.avatarUrl}
                    avatarColor={usr?.avatarColor}
                    size={64}
                  />
                </>
              )}

              <div
                style={{
                  position: 'absolute',
                  left: 10,
                  bottom: 10,
                  padding: '4px 9px',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(15, 15, 18, 0.82)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                {p.muted ? (
                  <MicOff size={13} style={{ color: '#EF5350' }} />
                ) : (
                  <Mic size={13} style={{ color: '#31B545' }} />
                )}
                <span>{name}</span>
                {!isSelf && peerStat && (
                  <span style={{ fontSize: '11px', opacity: 0.78, fontVariantNumeric: 'tabular-nums' }}>
                    · {peerStat.iceConnectionState === 'connected' || peerStat.iceConnectionState === 'completed' ? 'SRTP' : peerStat.iceConnectionState}
                  </span>
                )}
              </div>

              {isSelected && !isSelf && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    right: 10,
                    bottom: 10,
                    padding: '6px 10px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--tg-bg-primary)',
                    border: '1px solid var(--tg-border-strong)',
                    width: 132,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '11px',
                      color: 'var(--tg-text-secondary)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <span>Volume</span>
                    <span>{userVol}%</span>
                  </div>
                  <input
                    type="range"
                    className="tg-range"
                    min={0}
                    max={200}
                    value={userVol}
                    onChange={(e) =>
                      setParticipantVolumes((prev) => ({
                        ...prev,
                        [p.userId]: Number(e.target.value),
                      }))
                    }
                  />
                </div>
              )}
            </div>
          );
        })}

        {/* Companion Soundboard & Screen Share Card */}
        <div
          style={{
            minHeight: 164,
            borderRadius: '12px',
            backgroundColor: 'var(--tg-bg-secondary)',
            border: '1px solid var(--tg-border)',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ textAlign: 'center', marginTop: 4 }}>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--tg-text-primary)' }}>
              Voice Stage &amp; Soundboard
            </div>
            <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)', marginTop: 2 }}>
              Trigger audio cues or share screen in #{roomName}
            </div>
          </div>

          {showSoundboard ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center' }}>
              {SOUNDBOARD_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="tg-btn"
                  style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                  aria-label={`Play ${item.label}`}
                  onClick={() => {
                    playSoundboardEffect(item);
                    setActiveSoundLabel(`${item.emoji} ${item.label}`);
                    setTimeout(() => setActiveSoundLabel(null), 1600);
                  }}
                >
                  {item.emoji} {item.label}
                </button>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
              <button
                type="button"
                className="tg-btn"
                style={{ height: 34, fontSize: '12.5px' }}
                onClick={toggleScreenShare}
              >
                <MonitorUp size={15} />
                <span>Share Screen</span>
              </button>
              <button
                type="button"
                className="tg-btn"
                style={{ height: 34, fontSize: '12.5px' }}
                aria-label="Toggle Soundboard"
                onClick={() => setShowSoundboard((v) => !v)}
              >
                <Smile size={15} />
                <span>Soundboard</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Call Dock */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {selfState ? (
          <div
            style={{
              display: 'inline-flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 10px',
              borderRadius: '12px',
              backgroundColor: 'var(--tg-bg-secondary)',
              border: '1px solid var(--tg-border)',
            }}
          >
            <button
              type="button"
              className={`tg-btn ${selfState.muted ? 'tg-btn-danger' : ''}`}
              style={{ width: 40, padding: 0 }}
              aria-label={selfState.muted ? 'Unmute Microphone' : 'Mute Microphone'}
              onClick={() => onUpdateState({ muted: !selfState.muted })}
            >
              {selfState.muted ? <MicOff size={17} /> : <Mic size={17} />}
            </button>

            <button
              type="button"
              className={`tg-btn ${selfState.deafened ? 'tg-btn-danger' : ''}`}
              style={{ width: 40, padding: 0 }}
              aria-label={selfState.deafened ? 'Undeafen' : 'Deafen'}
              onClick={() =>
                onUpdateState({
                  deafened: !selfState.deafened,
                  muted: !selfState.deafened ? true : selfState.muted,
                })
              }
            >
              {selfState.deafened ? <VolumeX size={17} /> : <Headphones size={17} />}
            </button>

            <button
              type="button"
              className={`tg-btn ${selfState.cameraOn ? 'tg-btn-success' : ''}`}
              style={{ width: 40, padding: 0 }}
              aria-label="Toggle Camera"
              aria-pressed={Boolean(selfState.cameraOn)}
              onClick={toggleCamera}
            >
              {selfState.cameraOn ? <Video size={17} /> : <VideoOff size={17} />}
            </button>

            <button
              type="button"
              className={`tg-btn ${selfState.screenSharing ? 'tg-btn-success' : ''}`}
              style={{ width: 40, padding: 0 }}
              aria-label="Toggle Screen Share"
              aria-pressed={Boolean(selfState.screenSharing)}
              onClick={toggleScreenShare}
            >
              <MonitorUp size={17} />
            </button>

            <button
              type="button"
              className={`tg-btn ${showSoundboard ? 'tg-btn-primary' : ''}`}
              style={{ padding: '0 12px', fontSize: '12.5px' }}
              aria-label="Toggle Soundboard"
              onClick={() => setShowSoundboard((v) => !v)}
            >
              <Smile size={16} />
              <span>Soundboard</span>
            </button>

            <button
              type="button"
              className="tg-btn"
              style={{
                backgroundColor: '#EF5350',
                borderColor: '#EF5350',
                color: '#FFFFFF',
                padding: '0 14px',
              }}
              aria-label="Disconnect"
              onClick={onLeave}
            >
              <PhoneOff size={16} />
              <span>Disconnect</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="tg-btn tg-btn-primary"
            onClick={() => onUpdateState({ muted: false, deafened: false })}
          >
            <Phone size={16} />
            <span>Join Voice Stage</span>
          </button>
        )}
      </div>
    </section>
  );
}

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AtSign,
  BarChart2,
  FileText,
  Film,
  Image as ImageIcon,
  Mic,
  Paperclip,
  SendHorizontal,
  Smile,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { fileToDataUrl } from '../cinny-node/CinnyNodeContext';
import { GifItem, StickerItem, TimelineEvent, UserProfile } from '../../shared/types';
import { TelegramAvatar } from './TelegramAvatar';
import { getMessageTextDirection } from './telegramMessageHelpers';
import { EmoticonTab, TelegramEmoticonPicker } from './TelegramEmoticonPicker';
import { deleteLastGrapheme } from './telegramEmoticonData';

export interface TelegramComposerBarProps {
  roomId: string;
  canSendMessages: boolean;
  isMobile: boolean;
  users: UserProfile[];
  stickers: StickerItem[];
  gifs: GifItem[];
  replyingToEvent: TimelineEvent | null;
  replySenderName: string;
  replyPreviewText: string;
  editingEvent: { eventId: string; text: string } | null;
  onCancelReplyOrEdit: () => void;
  focusSignal: number;
  onSendMessage: (
    rawText: string,
    attachmentFile?: File,
    stickerData?: StickerItem,
    gifData?: GifItem
  ) => Promise<void>;
  onEditMessage: (eventId: string, newPlaintext: string) => Promise<void>;
  onSendVoiceMessage: (
    dataUrl: string,
    durationSeconds: number,
    waveform: number[],
    mimeType?: string
  ) => Promise<void>;
  onCreateCustomSticker: (params: {
    packName: string;
    name: string;
    svgOrUrl: string;
  }) => Promise<void>;
  onDeleteCustomSticker: (stickerId: string) => Promise<void>;
  onCreateCustomGif: (params: {
    title: string;
    category: string;
    url: string;
  }) => Promise<void>;
  onDeleteCustomGif: (gifId: string) => Promise<void>;
  onSendTypingIndicator: (isTyping: boolean) => void;
  onOpenPollModal: () => void;
  onMessageSentScroll: () => void;
}

export const TelegramComposerBar = memo(function TelegramComposerBar({
  roomId,
  canSendMessages,
  isMobile,
  users,
  stickers,
  gifs,
  replyingToEvent,
  replySenderName,
  replyPreviewText,
  editingEvent,
  onCancelReplyOrEdit,
  focusSignal,
  onSendMessage,
  onEditMessage,
  onSendVoiceMessage,
  onCreateCustomSticker,
  onDeleteCustomSticker,
  onCreateCustomGif,
  onDeleteCustomGif,
  onSendTypingIndicator,
  onOpenPollModal,
  onMessageSentScroll,
}: TelegramComposerBarProps) {
  const [composerText, setComposerText] = useState('');
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [expressionOpen, setExpressionOpen] = useState(false);
  const [expressionTab, setExpressionTab] = useState<EmoticonTab>('emojis');
  const [showFormatBar, setShowFormatBar] = useState(false);

  // Voice Note recording state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceWave, setVoiceWave] = useState<number[]>(Array.from({ length: 24 }, () => 16));
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceAudioCtxRef = useRef<AudioContext | null>(null);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceWaveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const wasExpandedRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stickerUploadRef = useRef<HTMLInputElement | null>(null);
  const gifUploadRef = useRef<HTMLInputElement | null>(null);
  const attachRef = useRef<HTMLDivElement | null>(null);
  const exprRef = useRef<HTMLDivElement | null>(null);
  const exprTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Populate composer when editing an existing message
  useEffect(() => {
    if (editingEvent) {
      setComposerText(editingEvent.text);
      textareaRef.current?.focus();
    }
  }, [editingEvent]);

  // Focus textarea when reply is triggered externally
  useEffect(() => {
    if (focusSignal > 0) {
      textareaRef.current?.focus();
    }
  }, [focusSignal]);

  // Reset transient menus on room change
  useEffect(() => {
    setAttachMenuOpen(false);
    setExpressionOpen(false);
  }, [roomId]);

  // Close composer popovers on outside click / Escape
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (attachRef.current && !attachRef.current.contains(target)) {
        setAttachMenuOpen(false);
      }
      if (
        exprRef.current &&
        !exprRef.current.contains(target) &&
        (!exprTriggerRef.current || !exprTriggerRef.current.contains(target))
      ) {
        setExpressionOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAttachMenuOpen(false);
        setExpressionOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Cleanup voice timers on unmount
  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      if (voiceWaveTimerRef.current) clearInterval(voiceWaveTimerRef.current);
      if (voiceAudioCtxRef.current) {
        voiceAudioCtxRef.current.close().catch(() => {});
      }
      if (voiceStreamRef.current) {
        voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Auto-resize textarea without forced layout reflow on normal single-line keystrokes
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const baseH = isMobile ? 36 : 40;
    if (!composerText || (!composerText.includes('\n') && composerText.length < 22 && !wasExpandedRef.current)) {
      if (wasExpandedRef.current || ta.style.height !== `${baseH}px`) {
        ta.style.height = `${baseH}px`;
        ta.style.overflowY = 'hidden';
        wasExpandedRef.current = false;
      }
      return;
    }
    ta.style.height = `${baseH}px`;
    const scrollH = ta.scrollHeight;
    const nextHeight = Math.min(136, Math.max(baseH, scrollH));
    ta.style.height = `${nextHeight}px`;
    ta.style.overflowY = scrollH > 136 ? 'auto' : 'hidden';
    wasExpandedRef.current = nextHeight > baseH;
  }, [composerText, isMobile]);

  // Mention autocomplete detection (`@query` at end of input)
  const mentionCandidates = useMemo(() => {
    const m = composerText.match(/@([a-zA-Z0-9_.-]*)$/);
    if (!m) return [];
    const q = m[1].toLowerCase();
    return users
      .filter(
        (u) =>
          u.username.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [composerText, users]);

  const handleSendText = useCallback(() => {
    const text = composerText.trim();
    if (!text || !canSendMessages) return;
    onSendTypingIndicator(false);
    if (editingEvent) {
      const targetId = editingEvent.eventId;
      onCancelReplyOrEdit();
      setComposerText('');
      void onEditMessage(targetId, text);
      return;
    }
    setComposerText('');
    void onSendMessage(text);
    onMessageSentScroll();
  }, [
    composerText,
    canSendMessages,
    editingEvent,
    onSendTypingIndicator,
    onCancelReplyOrEdit,
    onEditMessage,
    onSendMessage,
    onMessageSentScroll,
  ]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canSendMessages) return;
    setAttachMenuOpen(false);
    const caption = composerText.trim();
    setComposerText('');
    await onSendMessage(caption, file);
    onMessageSentScroll();
  };

  const applyFormat = (before: string, after: string = before) => {
    const ta = textareaRef.current;
    if (!ta) {
      setComposerText((prev) => `${prev}${before}text${after}`);
      return;
    }
    const start = ta.selectionStart ?? composerText.length;
    const end = ta.selectionEnd ?? composerText.length;
    const selected = composerText.slice(start, end) || 'text';
    const next = `${composerText.slice(0, start)}${before}${selected}${after}${composerText.slice(end)}`;
    setComposerText(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertMention = (username: string) => {
    setComposerText((prev) => {
      if (/@([a-zA-Z0-9_.-]*)$/.test(prev)) {
        return prev.replace(/@([a-zA-Z0-9_.-]*)$/, `@${username} `);
      }
      const sep = prev.length > 0 && !prev.endsWith(' ') ? ' ' : '';
      return `${prev}${sep}@${username} `;
    });
    textareaRef.current?.focus();
  };

  const stopVoiceCleanup = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceWaveTimerRef.current) {
      clearInterval(voiceWaveTimerRef.current);
      voiceWaveTimerRef.current = null;
    }
    if (voiceAudioCtxRef.current) {
      voiceAudioCtxRef.current.close().catch(() => {});
      voiceAudioCtxRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecordingVoice(false);
    setVoiceSeconds(0);
  };

  const startVoiceRecording = async () => {
    if (!canSendMessages) return;
    setVoiceError(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Microphone recording is unavailable in this browser.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setVoiceError('Microphone permission denied or no microphone available.');
      return;
    }

    voiceStreamRef.current = stream;
    recordedChunksRef.current = [];
    setVoiceWave(Array.from({ length: 24 }, () => 14));
    setIsRecordingVoice(true);
    setVoiceSeconds(0);

    voiceTimerRef.current = setInterval(() => {
      setVoiceSeconds((s) => s + 1);
    }, 1000);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        voiceAudioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.7;
        source.connect(analyser);
        const freqData = new Uint8Array(analyser.frequencyBinCount);
        voiceWaveTimerRef.current = setInterval(() => {
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < freqData.length; i += 1) {
            sum += freqData[i];
          }
          const avg = freqData.length > 0 ? sum / freqData.length : 0;
          const level = Math.max(14, Math.min(96, Math.round((avg / 128) * 100)));
          setVoiceWave((prev) => [...prev.slice(1), level]);
        }, 120);
      }
    } catch {
      // Waveform meter optional if AudioContext is restricted
    }

    try {
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.start();
    } catch {
      stopVoiceCleanup();
      setVoiceError('Unable to start audio recorder.');
    }
  };

  const finishVoiceRecording = async () => {
    const duration = Math.max(1, voiceSeconds);
    const wave = [...voiceWave];
    const recorder = mediaRecorderRef.current;

    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.stop();
      });
    }

    const chunks = [...recordedChunksRef.current];
    const recordedMime = recorder?.mimeType || 'audio/webm';
    stopVoiceCleanup();

    if (chunks.length === 0) {
      setVoiceError('No audio captured from microphone.');
      return;
    }

    const blob = new Blob(chunks, { type: recordedMime });
    if (blob.size === 0) {
      setVoiceError('Recorded audio clip was empty.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void onSendVoiceMessage(reader.result, duration, wave, recordedMime);
        onMessageSentScroll();
      }
    };
    reader.readAsDataURL(blob);
  };

  const handleUploadCustomSticker = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    await onCreateCustomSticker({
      packName: 'Custom',
      name: file.name.replace(/\.[^/.]+$/, ''),
      svgOrUrl: dataUrl,
    });
  };

  const handleUploadCustomGif = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    await onCreateCustomGif({
      title: file.name.replace(/\.[^/.]+$/, ''),
      category: 'Custom',
      url: dataUrl,
    });
  };

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 25,
        padding: isMobile
          ? '4px 8px max(8px, env(safe-area-inset-bottom))'
          : '6px 12px max(14px, env(safe-area-inset-bottom))',
        display: 'flex',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleFileSelected}
        style={{ display: 'none' }}
      />
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileSelected}
        style={{ display: 'none' }}
      />
      <input
        ref={stickerUploadRef}
        type="file"
        accept="image/*"
        onChange={handleUploadCustomSticker}
        style={{ display: 'none' }}
      />
      <input
        ref={gifUploadRef}
        type="file"
        accept="image/gif,image/webp,image/*"
        onChange={handleUploadCustomGif}
        style={{ display: 'none' }}
      />

      <div
        style={{
          width: '100%',
          maxWidth: '728px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          position: 'relative',
        }}
      >
        {/* @Mention Autocomplete Popover */}
        <AnimatePresence>
          {mentionCandidates.length > 0 && (
            <motion.div
              className="tweb-btn-menu tweb-popover-menu tg-scroll"
              role="listbox"
              aria-label="Mention member"
              data-testid="tg-mention-menu"
              initial={{ opacity: 0, scale: 0.92, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 6 }}
              transition={{ duration: 0.14, ease: [0.32, 0.72, 0, 1] }}
              style={{
                position: 'absolute',
                left: 0,
                bottom: 'calc(100% + 8px)',
                width: 'min(320px, 100%)',
                maxWidth: 'min(320px, calc(100vw - 24px))',
                maxHeight: 240,
                transformOrigin: 'bottom left',
              }}
            >
              {mentionCandidates.map((u) => (
                <button
                  key={u.userId}
                  type="button"
                  role="option"
                  className="tweb-btn-menu-item"
                  style={{ height: 42, gap: '10px' }}
                  onClick={() => insertMention(u.username)}
                >
                  <TelegramAvatar
                    name={u.displayName}
                    seed={u.userId}
                    avatarUrl={u.avatarUrl}
                    avatarColor={u.avatarColor}
                    size={28}
                    online={u.presence !== 'offline'}
                  />
                  <span style={{ fontWeight: 600 }}>{u.displayName}</span>
                  <span style={{ color: 'var(--tg-text-muted)', fontSize: '12.5px' }}>
                    @{u.username}
                  </span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Authentic Telegram Emoji / Stickers / GIFs Picker */}
        <div
          ref={exprRef}
          style={{
            position: 'absolute',
            left: 0,
            bottom: 'calc(100% + 10px)',
            zIndex: 80,
            pointerEvents: expressionOpen ? 'auto' : 'none',
          }}
        >
          <AnimatePresence>
            {expressionOpen && (
              <TelegramEmoticonPicker
                activeTab={expressionTab}
                onChangeTab={setExpressionTab}
                stickers={stickers}
                gifs={gifs}
                composerHasText={composerText.length > 0}
                isMobile={isMobile}
                onSelectEmoji={(em) => {
                  setComposerText((prev) => `${prev}${em}`);
                  textareaRef.current?.focus();
                }}
                onBackspace={() => {
                  setComposerText((prev) => deleteLastGrapheme(prev));
                  textareaRef.current?.focus();
                }}
                onSelectSticker={(st) => {
                  void onSendMessage('', undefined, st, undefined);
                  onMessageSentScroll();
                  setExpressionOpen(false);
                }}
                onDeleteSticker={(stickerId) => onDeleteCustomSticker(stickerId)}
                onUploadSticker={() => stickerUploadRef.current?.click()}
                onSelectGif={(g) => {
                  void onSendMessage('', undefined, undefined, g);
                  onMessageSentScroll();
                  setExpressionOpen(false);
                }}
                onDeleteGif={(gifId) => onDeleteCustomGif(gifId)}
                onUploadGif={() => gifUploadRef.current?.click()}
              />
            )}
          </AnimatePresence>
        </div>

        {voiceError && !isRecordingVoice && (
          <div
            role="alert"
            data-testid="voice-recording-error"
            style={{
              marginBottom: '8px',
              padding: '8px 12px',
              borderRadius: '12px',
              backgroundColor: 'rgba(239, 83, 80, 0.14)',
              border: '1px solid rgba(239, 83, 80, 0.35)',
              color: '#EF5350',
              fontSize: '12.5px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <span>{voiceError}</span>
            <button
              type="button"
              className="tg-icon-btn"
              style={{ width: 24, height: 24 }}
              aria-label="Dismiss microphone error"
              onClick={() => setVoiceError(null)}
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Composer Row: Pill Input + Circular Send/Mic FAB */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: isMobile ? '6px' : '8px' }}>
          {/* Main Composer Pill */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              backgroundColor: 'var(--tg-bg-primary)',
              borderRadius: isMobile ? '22px' : '18px',
              border: '1px solid var(--tg-border)',
              boxShadow: 'var(--tg-shadow-float)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'visible',
            }}
          >
            {/* Reply or Edit Banner inside top of Composer Pill */}
            {(replyingToEvent || editingEvent) && (
              <div
                style={{
                  padding: '8px 12px',
                  borderBottom: '1px solid var(--tg-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <div
                  style={{
                    width: 2.5,
                    height: 28,
                    borderRadius: '2px',
                    backgroundColor: 'var(--tg-accent)',
                    flexShrink: 0,
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--tg-accent)' }}>
                    {editingEvent ? 'Edit Message' : `Reply to ${replySenderName}`}
                  </div>
                  <div
                    dir="auto"
                    style={{
                      fontSize: '12.5px',
                      color: 'var(--tg-text-muted)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      unicodeBidi: 'plaintext',
                    }}
                  >
                    {editingEvent ? editingEvent.text : replyPreviewText}
                  </div>
                </div>
                <button
                  type="button"
                  className="tg-icon-btn"
                  style={{ width: 28, height: 28 }}
                  aria-label="Cancel reply or edit"
                  onClick={onCancelReplyOrEdit}
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {/* Optional Formatting Bar */}
            {showFormatBar && (
              <div
                style={{
                  padding: '6px 12px',
                  borderBottom: '1px solid var(--tg-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                {[
                  { label: 'B', title: 'Bold', action: () => applyFormat('**') },
                  { label: 'I', title: 'Italic', action: () => applyFormat('*') },
                  { label: 'S', title: 'Strikethrough', action: () => applyFormat('~~') },
                  { label: '</>', title: 'Code', action: () => applyFormat('`') },
                ].map((fmt) => (
                  <button
                    key={fmt.title}
                    type="button"
                    title={fmt.title}
                    onClick={fmt.action}
                    style={{
                      height: 28,
                      padding: '0 9px',
                      borderRadius: '7px',
                      border: 'none',
                      backgroundColor: 'var(--tg-bg-hover)',
                      color: 'var(--tg-text-primary)',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {fmt.label}
                  </button>
                ))}
                <div style={{ flex: 1 }} />
                <button
                  type="button"
                  className="tg-icon-btn"
                  style={{ width: 26, height: 26 }}
                  aria-label="Hide formatting bar"
                  onClick={() => setShowFormatBar(false)}
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Recording Voice Bar OR Text Input Row */}
            {isRecordingVoice ? (
              <div
                style={{
                  minHeight: 54,
                  padding: '6px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    backgroundColor: '#EF5350',
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: '14px',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    minWidth: 42,
                  }}
                >
                  {Math.floor(voiceSeconds / 60)}:
                  {String(voiceSeconds % 60).padStart(2, '0')}
                </span>
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '3px',
                    height: 24,
                    overflow: 'hidden',
                  }}
                >
                  {voiceWave.map((h, i) => (
                    <span
                      key={i}
                      style={{
                        flex: 1,
                        height: `${Math.max(18, h)}%`,
                        borderRadius: '2px',
                        backgroundColor: 'var(--tg-accent)',
                        opacity: 0.85,
                      }}
                    />
                  ))}
                </div>
                {voiceError && (
                  <span style={{ fontSize: '11.5px', color: '#F59E0B' }}>{voiceError}</span>
                )}
                <button
                  type="button"
                  onClick={stopVoiceCleanup}
                  style={{
                    height: 32,
                    padding: '0 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: '#EF5350',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div
                style={{
                  minHeight: isMobile ? 44 : 54,
                  padding: isMobile ? '3px 4px' : '6px 8px',
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: isMobile ? '2px' : '4px',
                }}
              >
                {/* Left inside pill: Emoji / Stickers / GIFs */}
                <button
                  ref={exprTriggerRef}
                  type="button"
                  className="tg-icon-btn"
                  title="Emoji, Stickers & GIFs"
                  aria-label="Open emoji, stickers, and GIFs"
                  aria-expanded={expressionOpen}
                  data-testid="tg-emoji-trigger"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    setExpressionOpen((v) => !v);
                  }}
                  style={{
                    ...(isMobile ? { width: 38, height: 38 } : undefined),
                    ...(expressionOpen ? { color: 'var(--tg-accent)' } : undefined),
                  }}
                >
                  <Smile size={isMobile ? 20 : 22} />
                </button>

                {/* Message Textarea */}
                <textarea
                  ref={textareaRef}
                  rows={1}
                  dir="auto"
                  disabled={!canSendMessages}
                  value={composerText}
                  onChange={(e) => {
                    setComposerText(e.target.value);
                    onSendTypingIndicator(e.target.value.length > 0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendText();
                    }
                  }}
                  placeholder={
                    canSendMessages
                      ? 'Message'
                      : 'You do not have permission to send messages here'
                  }
                  aria-label="Message"
                  className="tizi-composer-textarea"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: isMobile ? 36 : 40,
                    minHeight: isMobile ? 36 : 40,
                    boxSizing: 'border-box',
                    display: 'block',
                    overflowY: 'hidden',
                    resize: 'none',
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    color: 'var(--tg-text-primary)',
                    fontSize: '15px',
                    lineHeight: '24px',
                    padding: isMobile ? '6px 4px' : '8px 4px',
                    maxHeight: 136,
                    fontFamily: 'inherit',
                    textAlign: composerText
                      ? getMessageTextDirection(composerText) === 'rtl'
                        ? 'right'
                        : 'left'
                      : 'start',
                    unicodeBidi: 'plaintext',
                  }}
                />

                {/* Right inside pill: Paperclip Attach Menu (Photo, File, Poll, Mention, Format) */}
                <div ref={attachRef} style={{ position: 'relative' }}>
                  <button
                    type="button"
                    className="tg-icon-btn"
                    title="Attach media, poll, or tools"
                    aria-label="Attach or open tools menu"
                    aria-expanded={attachMenuOpen}
                    disabled={!canSendMessages}
                    onClick={() => {
                      setExpressionOpen(false);
                      setAttachMenuOpen((v) => !v);
                    }}
                    style={{
                      ...(isMobile ? { width: 38, height: 38 } : undefined),
                      ...(attachMenuOpen ? { color: 'var(--tg-accent)' } : undefined),
                    }}
                  >
                    <Paperclip size={isMobile ? 19 : 21} />
                  </button>

                  <AnimatePresence>
                    {attachMenuOpen && (
                      <motion.div
                        className="tweb-btn-menu tweb-popover-menu"
                        role="menu"
                        data-testid="tg-attach-menu"
                        initial={{ opacity: 0, scale: 0.88, y: 6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 6 }}
                        transition={{ duration: 0.14, ease: [0.32, 0.72, 0, 1] }}
                        style={{
                          position: 'absolute',
                          right: 0,
                          bottom: isMobile ? 46 : 50,
                          minWidth: 222,
                          transformOrigin: 'bottom right',
                        }}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          className="tweb-btn-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            photoInputRef.current?.click();
                          }}
                        >
                          <span
                            className="tweb-btn-menu-item-icon"
                            style={{ color: '#3390EC', opacity: 1 }}
                          >
                            <ImageIcon size={17} />
                          </span>
                          <span>Photo or Video</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tweb-btn-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            fileInputRef.current?.click();
                          }}
                        >
                          <span
                            className="tweb-btn-menu-item-icon"
                            style={{ color: '#8774E1', opacity: 1 }}
                          >
                            <FileText size={17} />
                          </span>
                          <span>Document / File</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tweb-btn-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            onOpenPollModal();
                          }}
                        >
                          <span
                            className="tweb-btn-menu-item-icon"
                            style={{ color: '#F59E0B', opacity: 1 }}
                          >
                            <BarChart2 size={17} />
                          </span>
                          <span>Poll</span>
                        </button>
                        <hr className="tweb-btn-menu-hr" />
                        <button
                          type="button"
                          role="menuitem"
                          className="tweb-btn-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setComposerText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@`);
                            textareaRef.current?.focus();
                          }}
                        >
                          <span
                            className="tweb-btn-menu-item-icon"
                            style={{ color: '#31B545', opacity: 1 }}
                          >
                            <AtSign size={17} />
                          </span>
                          <span>Mention Member</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tweb-btn-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setShowFormatBar((v) => !v);
                          }}
                        >
                          <span className="tweb-btn-menu-item-icon">
                            <Type size={17} />
                          </span>
                          <span>Formatting Tools</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tweb-btn-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setExpressionTab('stickers');
                            setExpressionOpen(true);
                          }}
                        >
                          <span
                            className="tweb-btn-menu-item-icon"
                            style={{ color: '#E17076', opacity: 1 }}
                          >
                            <Sparkles size={17} />
                          </span>
                          <span>Stickers</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tweb-btn-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setExpressionTab('gifs');
                            setExpressionOpen(true);
                          }}
                        >
                          <span
                            className="tweb-btn-menu-item-icon"
                            style={{ color: '#2AABEE', opacity: 1 }}
                          >
                            <Film size={17} />
                          </span>
                          <span>GIFs</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>

          {/* Separate Circular Send / Voice Note FAB (Signature Telegram Web A!) */}
          {isRecordingVoice ? (
            <button
              type="button"
              className="tg-fab"
              style={isMobile ? { width: 44, height: 44 } : undefined}
              aria-label="Send voice message"
              onClick={finishVoiceRecording}
            >
              <SendHorizontal size={isMobile ? 19 : 22} />
            </button>
          ) : composerText.trim().length > 0 ? (
            <button
              type="button"
              className="tg-fab"
              style={isMobile ? { width: 44, height: 44 } : undefined}
              aria-label="Send message"
              onClick={handleSendText}
            >
              <SendHorizontal size={isMobile ? 19 : 22} />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Record voice message"
              disabled={!canSendMessages}
              onClick={startVoiceRecording}
              style={{
                width: isMobile ? 44 : 54,
                height: isMobile ? 44 : 54,
                borderRadius: '50%',
                border: '1px solid var(--tg-border)',
                backgroundColor: 'var(--tg-bg-primary)',
                color: 'var(--tg-text-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
                boxShadow: 'var(--tg-shadow-float)',
              }}
            >
              <Mic size={isMobile ? 20 : 22} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

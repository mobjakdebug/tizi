import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  AtSign,
  BarChart2,
  Bookmark,
  Check,
  CheckCheck,
  Clock,
  Code,
  CornerUpLeft,
  Download,
  FileText,
  Film,
  Forward,
  Image as ImageIcon,
  Lock,
  Mic,
  MoreVertical,
  PanelRight,
  Paperclip,
  Pencil,
  Phone,
  Pin,
  Plus,
  Search,
  SendHorizontal,
  Smile,
  Sparkles,
  Square,
  Star,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useCinnyNode, fileToDataUrl } from '../cinny-node/CinnyNodeContext';
import {
  InteractivePollCard,
  RichMarkdownBody,
  RoomCallStageBar,
  VoiceNotePlayer,
} from './TelegramRichMedia';
import { formatUserPresenceSubtitle, timeHourMinute } from '../utils/time';
import { TimelineEvent, UserProfile } from '../../shared/types';
import { TelegramAvatar } from './TelegramAvatar';
import {
  getMessageTextDirection,
  getWelcomeGreetingText,
  triggerMediaDownload,
} from './telegramMessageHelpers';
import {
  TelegramCustomPrefs,
  formatTelegramDateLabel,
  getTelegramSenderColor,
  groupTimelineMessages,
  resolveDmPartner,
} from './telegramTheme';
import { isNearTimelineBottom, shouldSendOnEnter } from './telegramUx';
import { useDialogFocus } from './useDialogFocus';

const QUICK_EMOJIS = [
  '😀', '😂', '🥹', '😍', '🥰', '😎', '🤔', '🫡', '🥳', '😭',
  '🤯', '🔥', '🚀', '🎉', '❤️', '💜', '💙', '💚', '🧡', '👍',
  '👎', '🙌', '👏', '🤝', '🙏', '👀', '✨', '💯', '⚡', '☕',
  '🍕', '🎮', '💻', '🔒', '🛡️', '🌟', '🎯', '🏆', '💎', '🌈',
];

const QUICK_REACTIONS = ['👍', '❤️', '🔥', '🎉', '😂', '👀'];

interface TelegramChatColumnProps {
  tgPrefs: TelegramCustomPrefs;
  isDarkTheme: boolean;
  showRightColumn: boolean;
  onToggleRightColumn: () => void;
  onOpenChatInfo: () => void;
  onOpenUserProfile: (user: UserProfile) => void;
  onMobileBack: () => void;
  isMobile: boolean;
}

export function TelegramChatColumn({
  tgPrefs,
  isDarkTheme,
  showRightColumn,
  onToggleRightColumn,
  onOpenChatInfo,
  onOpenUserProfile,
  onMobileBack,
  isMobile,
}: TelegramChatColumnProps) {
  const reducedMotion = useReducedMotion();
  const {
    rooms,
    selectedRoomId,
    users,
    currentUser,
    effectivePermissions,
    stickers,
    gifs,
    eventsByRoom,
    decryptedMap,
    replyingToEvent,
    setReplyingToEvent,
    editingEvent,
    setEditingEvent,
    setForwardingEvent,
    setInspectedEvent,
    setIsRoomSettingsOpen,
    openContextMenu,
    sendMessage,
    sendVoiceMessage,
    createPoll,
    votePoll,
    closePoll,
    toggleBookmarkEvent,
    joinOrUpdateRoomCall,
    leaveRoomCall,
    callsByRoom,
    editMessage,
    deleteMessage,
    toggleReaction,
    togglePinEvent,
    toggleFavoriteRoom,
    rotateRoomRatchet,
    createCustomSticker,
    deleteCustomSticker,
    createCustomGif,
    deleteCustomGif,
    typingByRoom,
    readWatermarks,
    sendTypingIndicator,
    sendWebRtcSignal,
    subscribeWebRtcSignals,
    roomHasMoreHistory,
    loadOlderRoomMessages,
  } = useCinnyNode();

  const currentRoom = useMemo(
    () => rooms.find((r) => r.roomId === selectedRoomId) || rooms[0] || null,
    [rooms, selectedRoomId]
  );

  const dmPartner = useMemo(
    () => resolveDmPartner(currentRoom, currentUser, users),
    [currentRoom, currentUser, users]
  );

  const rawEvents = useMemo(
    () => (currentRoom ? eventsByRoom[currentRoom.roomId] || [] : []),
    [eventsByRoom, currentRoom]
  );

  const [composerText, setComposerText] = useState('');
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState('');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [expressionOpen, setExpressionOpen] = useState(false);
  const [expressionTab, setExpressionTab] = useState<'emojis' | 'stickers' | 'gifs'>('emojis');
  const [showFormatBar, setShowFormatBar] = useState(false);
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [pinnedIndex, setPinnedIndex] = useState(0);
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);
  useDialogFocus(showPollModal || Boolean(lightboxImage));
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  // Drafts are account-scoped in memory, never written to browser storage.
  const draftsRef = useRef<Record<string, string>>({});
  const draftRoomRef = useRef(currentRoom?.roomId);
  const composerValueRef = useRef(composerText);
  composerValueRef.current = composerText;
  const nearBottomRef = useRef(true);
  const scrollRoomRef = useRef<string>();
  const previousFirstEventRef = useRef<string>();
  const sendingRef = useRef(false);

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

  // Refs
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stickerUploadRef = useRef<HTMLInputElement | null>(null);
  const gifUploadRef = useRef<HTMLInputElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const attachRef = useRef<HTMLDivElement | null>(null);
  const exprRef = useRef<HTMLDivElement | null>(null);

  // Populate composer when editing an existing message
  useEffect(() => {
    if (editingEvent) {
      setComposerText(editingEvent.text);
      textareaRef.current?.focus();
    }
  }, [editingEvent?.eventId]);

  // Reset per-room transient UI on room change
  useEffect(() => {
    if (draftRoomRef.current) draftsRef.current[draftRoomRef.current] = composerValueRef.current;
    const roomId = currentRoom?.roomId;
    draftRoomRef.current = roomId;
    setComposerText(roomId ? draftsRef.current[roomId] || '' : '');
    setEditingEvent(null);
    setReplyingToEvent(null);
    setSendError('');
    setInChatSearchOpen(false);
    setInChatSearchQuery('');
    setMoreMenuOpen(false);
    setAttachMenuOpen(false);
    setExpressionOpen(false);
    setPinnedIndex(0);
    setShowScrollDown(false);
  }, [currentRoom?.roomId]);

  // Close popovers on outside click / Escape
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
      if (attachRef.current && !attachRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
      if (exprRef.current && !exprRef.current.contains(e.target as Node)) {
        setExpressionOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setAttachMenuOpen(false);
        setExpressionOpen(false);
        setShowPollModal(false);
        setLightboxImage(null);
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

  // Follow new messages only when already at the bottom, never while reading history.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const changedRoom = scrollRoomRef.current !== currentRoom?.roomId;
    const prepended = !changedRoom && previousFirstEventRef.current && rawEvents[0]?.eventId !== previousFirstEventRef.current;
    if (changedRoom || nearBottomRef.current && !prepended) {
      el.scrollTop = el.scrollHeight;
    }
    scrollRoomRef.current = currentRoom?.roomId;
    previousFirstEventRef.current = rawEvents[0]?.eventId;
  }, [rawEvents.length, currentRoom?.roomId]);

  // Auto-resize textarea (40px desktop / 36px mobile base)
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const baseH = isMobile ? 36 : 40;
    ta.style.height = `${baseH}px`;
    const nextHeight = Math.min(136, Math.max(baseH, ta.scrollHeight));
    ta.style.height = `${nextHeight}px`;
    ta.style.overflowY = ta.scrollHeight > 136 ? 'auto' : 'hidden';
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

  const displayedEvents = useMemo(() => {
    const q = inChatSearchQuery.trim().toLowerCase();
    if (!q) return rawEvents;
    return rawEvents.filter((ev) => {
      if (ev.redacted) return false;
      const text =
        decryptedMap[ev.eventId]?.plaintext ||
        ev.plaintextFallback ||
        ev.pollData?.question ||
        ev.attachment?.name ||
        '';
      return text.toLowerCase().includes(q);
    });
  }, [rawEvents, inChatSearchQuery, decryptedMap]);

  const groupedItems = useMemo(() => groupTimelineMessages(displayedEvents), [displayedEvents]);

  const pinnedEvents = useMemo(() => {
    if (!currentRoom) return [];
    return (currentRoom.pinnedEventIds || [])
      .map((id) => rawEvents.find((e) => e.eventId === id))
      .filter((e): e is TimelineEvent => Boolean(e && !e.redacted));
  }, [currentRoom, rawEvents]);

  const activePinned = pinnedEvents[pinnedIndex % Math.max(1, pinnedEvents.length)] || null;
  const activeCallParticipants = currentRoom ? callsByRoom[currentRoom.roomId] || [] : [];
  const typingUsers = useMemo(() => {
    if (!currentRoom) return [];
    const rawIds = typingByRoom[currentRoom.roomId] || [];
    return rawIds
      .filter((id) => id !== currentUser?.userId)
      .map((id) => {
        const u = users.find((user) => user.userId === id);
        return u?.displayName || id.split(':')[0].replace(/^@/, '');
      });
  }, [currentRoom, typingByRoom, currentUser?.userId, users]);

  const canSendMessages =
    Boolean(currentUser) &&
    (currentUser!.powerLevel >= 100 || effectivePermissions.sendMessages !== false);

  const scrollToEvent = (eventId: string) => {
    const node = document.getElementById(`tg-msg-${eventId}`);
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedEventId(eventId);
      setTimeout(() => setHighlightedEventId(null), 1600);
    }
  };

  const handleSendText = async () => {
    const text = composerText.trim();
    if (!text || !currentRoom || !canSendMessages || sendingRef.current) return;
    const roomId = currentRoom.roomId;
    const editId = editingEvent?.eventId;
    sendingRef.current = true;
    setSending(true);
    setSendError('');
    sendTypingIndicator(false);
    try {
      if (editId) await editMessage(editId, text);
      else await sendMessage(text);
      draftsRef.current[roomId] = '';
      if (draftRoomRef.current === roomId) {
        setComposerText('');
        setEditingEvent(null);
        requestAnimationFrame(() => {
          if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        });
      }
    } catch (cause) {
      if (draftRoomRef.current === roomId) setSendError(cause instanceof Error ? cause.message : 'Message not sent. Your draft is still here.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const sendAttachment = async (file: File) => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true); setSendError('');
    try { await sendMessage(composerText.trim(), file); setComposerText(''); }
    catch (cause) { setSendError(cause instanceof Error ? cause.message : 'Upload failed. Please try again.'); }
    finally { sendingRef.current = false; setSending(false); }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canSendMessages) return;
    setAttachMenuOpen(false);
    await sendAttachment(file);
  };

  const handleDropFile = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && canSendMessages) {
      await sendAttachment(file);
    }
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

  const handleCreatePollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = pollQuestion.trim();
    const opts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!q || opts.length < 2) return;
    await createPoll(q, opts, pollAllowMultiple);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollAllowMultiple(false);
    setShowPollModal(false);
  };

  // Voice Note recording helpers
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
        sendVoiceMessage(reader.result, duration, wave, recordedMime);
      }
    };
    reader.readAsDataURL(blob);
  };

  const handleUploadCustomSticker = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    await createCustomSticker({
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
    await createCustomGif({
      title: file.name.replace(/\.[^/.]+$/, ''),
      category: 'Custom',
      url: dataUrl,
    });
  };

  const handleOpenMention = (username: string) => {
    const found = users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (found) {
      onOpenUserProfile(found);
    }
  };

  if (!currentRoom) {
    return (
      <main className="tg-middle-column" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="tg-chat-wallpaper" />
        {tgPrefs.wallpaperStyle === 'pattern' && <div className="tg-chat-wallpaper-pattern" />}
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            padding: '10px 18px',
            borderRadius: '999px',
            backgroundColor: 'var(--tg-date-pill-bg)',
            color: 'var(--tg-date-pill-text)',
            fontSize: '14px',
            fontWeight: 600,
          }}
        >
          Select a chat to start messaging
        </div>
      </main>
    );
  }

  const headerSubtitle = typingUsers.length > 0
    ? `${typingUsers.join(', ')} typing...`
    : dmPartner
    ? dmPartner.statusText || formatUserPresenceSubtitle(dmPartner)
    : `${currentRoom.memberIds.length} ${currentRoom.memberIds.length === 1 ? 'member' : 'members'}${
        activeCallParticipants.length > 0 ? ` · ${activeCallParticipants.length} in voice` : ''
      }`;

  return (
    <main
      className="tg-middle-column"
      data-testid="tg-chat-column"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDropFile}
    >
      {/* Background Wallpaper + Optional Pattern */}
      <div className="tg-chat-wallpaper" />
      {tgPrefs.wallpaperStyle === 'pattern' && <div className="tg-chat-wallpaper-pattern" />}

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

      {/* ================================================================ */}
      {/* 1. TELEGRAM TOP CHAT HEADER (52px mobile / 56px desktop)         */}
      {/* ================================================================ */}
      <header
        style={{
          height: isMobile ? 52 : 56,
          padding: isMobile ? '0 4px 0 6px' : '0 10px 0 12px',
          backgroundColor: 'var(--tg-bg-primary)',
          borderBottom: '1px solid var(--tg-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: isMobile ? '2px' : '8px',
          position: 'relative',
          zIndex: 20,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isMobile ? '4px' : '8px',
            flex: 1,
            minWidth: 0,
          }}
        >
          {isMobile && (
            <button
              type="button"
              className="tg-icon-btn"
              style={{ width: 38, height: 38 }}
              aria-label="Back to chat list"
              onClick={onMobileBack}
            >
              <ArrowLeft size={20} />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenChatInfo}
            aria-label={`Open info for ${dmPartner?.displayName || currentRoom.name}`}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              gap: isMobile ? '9px' : '11px',
              background: 'transparent',
              border: 'none',
              padding: isMobile ? '4px' : '4px 6px',
              borderRadius: '10px',
              textAlign: 'left',
              color: 'inherit',
              cursor: 'pointer',
            }}
          >
            <TelegramAvatar
              name={dmPartner?.displayName || currentRoom.name}
              seed={dmPartner?.userId || currentRoom.roomId}
              avatarUrl={dmPartner?.avatarUrl || currentRoom.avatarUrl}
              avatarColor={dmPartner?.avatarColor}
              size={isMobile ? 36 : 40}
              online={Boolean(dmPartner && dmPartner.presence !== 'offline')}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
                <span
                  style={{
                    fontSize: isMobile ? '15px' : '15.5px',
                    fontWeight: 700,
                    color: 'var(--tg-text-primary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {currentRoom.isDirect ? dmPartner?.displayName || currentRoom.name : currentRoom.name}
                </span>
                {currentRoom.isEncrypted && (
                  <Lock
                    size={12}
                    style={{ color: '#31B545', flexShrink: 0 }}
                    aria-label="Client-side encryption; see security documentation for limitations"
                  />
                )}
              </div>
              <div
                style={{
                  fontSize: isMobile ? '11.5px' : '12.5px',
                  color:
                    typingUsers.length > 0 || (dmPartner && dmPartner.presence !== 'offline')
                      ? 'var(--tg-accent)'
                      : 'var(--tg-text-muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {headerSubtitle}
              </div>
            </div>
          </button>
        </div>

        {/* Right Header Action Icons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '0px' : '2px', flexShrink: 0 }}>
          {!isMobile && (
            <button
              type="button"
              className="tg-icon-btn"
              title="Search in chat"
              aria-label="Search in chat"
              onClick={() => setInChatSearchOpen((v) => !v)}
              style={inChatSearchOpen ? { color: 'var(--tg-accent)' } : undefined}
            >
              <Search size={19} />
            </button>
          )}

          <button
            type="button"
            className="tg-icon-btn"
            title="Start or join voice call"
            aria-label="Voice call"
            onClick={() => {
              const alreadyIn = activeCallParticipants.some(
                (p) => p.userId === currentUser?.userId
              );
              if (alreadyIn) {
                leaveRoomCall(currentRoom.roomId);
              } else {
                joinOrUpdateRoomCall(currentRoom.roomId, { muted: false });
              }
            }}
            style={
              activeCallParticipants.length > 0 ? { color: '#31B545' } : undefined
            }
          >
            <Phone size={19} />
          </button>

          {!isMobile && (
            <button
              type="button"
              className="tg-icon-btn"
              title="Toggle chat info"
              aria-label="Toggle chat info"
              onClick={onToggleRightColumn}
              style={showRightColumn ? { color: 'var(--tg-accent)' } : undefined}
            >
              <PanelRight size={19} />
            </button>
          )}

          <div ref={moreMenuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="tg-icon-btn"
              title="More options"
              aria-label="More chat options"
              aria-expanded={moreMenuOpen}
              onClick={() => setMoreMenuOpen((v) => !v)}
            >
              <MoreVertical size={19} />
            </button>

            {moreMenuOpen && (
              <div
                className="tg-menu-popover"
                role="menu"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 44,
                  minWidth: 215,
                }}
              >
                {isMobile && (
                  <button
                    type="button"
                    role="menuitem"
                    className="tg-menu-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setInChatSearchOpen((v) => !v);
                    }}
                  >
                    <Search size={17} style={{ color: 'var(--tg-text-muted)' }} />
                    <span>{inChatSearchOpen ? 'Close Search' : 'Search in Chat'}</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className="tg-menu-item"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onOpenChatInfo();
                  }}
                >
                  <PanelRight size={17} style={{ color: 'var(--tg-text-muted)' }} />
                  <span>Chat Info &amp; Members</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="tg-menu-item"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    toggleFavoriteRoom(currentRoom.roomId);
                  }}
                >
                  <Star
                    size={17}
                    style={{
                      color: currentRoom.isFavorite ? '#F59E0B' : 'var(--tg-text-muted)',
                    }}
                  />
                  <span>{currentRoom.isFavorite ? 'Unpin Chat' : 'Pin Chat to Top'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="tg-menu-item"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setShowPollModal(true);
                  }}
                >
                  <BarChart2 size={17} style={{ color: 'var(--tg-text-muted)' }} />
                  <span>Create Poll</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="tg-menu-item"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setIsRoomSettingsOpen(true);
                  }}
                >
                  <Pencil size={17} style={{ color: 'var(--tg-text-muted)' }} />
                  <span>Edit Group / Settings</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="tg-menu-item"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    rotateRoomRatchet(currentRoom.roomId);
                  }}
                >
                  <Lock size={17} style={{ color: '#31B545' }} />
                  <span>Rotate E2EE Key</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* In-Chat Search Strip */}
      {inChatSearchOpen && (
        <div
          style={{
            padding: '8px 14px',
            backgroundColor: 'var(--tg-bg-primary)',
            borderBottom: '1px solid var(--tg-border)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            position: 'relative',
            zIndex: 18,
            flexShrink: 0,
          }}
        >
          <Search size={16} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
          <input
            type="text"
            autoFocus
            value={inChatSearchQuery}
            onChange={(e) => setInChatSearchQuery(e.target.value)}
            placeholder={`Search in ${currentRoom.name}...`}
            aria-label="Search messages in this chat"
            style={{
              flex: 1,
              minWidth: 0,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: 'var(--tg-text-primary)',
              fontSize: '14px',
            }}
          />
          <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            {displayedEvents.length} {displayedEvents.length === 1 ? 'result' : 'results'}
          </span>
          <button
            type="button"
            className="tg-icon-btn"
            style={{ width: 32, height: 32 }}
            aria-label="Close chat search"
            onClick={() => {
              setInChatSearchOpen(false);
              setInChatSearchQuery('');
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Telegram Pinned Message Bar */}
      {activePinned && (
        <div
          style={{
            height: 48,
            padding: '0 14px',
            backgroundColor: 'var(--tg-bg-primary)',
            borderBottom: '1px solid var(--tg-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            position: 'relative',
            zIndex: 16,
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={() => {
              scrollToEvent(activePinned.eventId);
              if (pinnedEvents.length > 1) {
                setPinnedIndex((i) => (i + 1) % pinnedEvents.length);
              }
            }}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              background: 'transparent',
              border: 'none',
              padding: 0,
              textAlign: 'left',
              cursor: 'pointer',
              color: 'inherit',
            }}
          >
            <div
              style={{
                width: 2.5,
                height: 30,
                borderRadius: '2px',
                backgroundColor: 'var(--tg-accent)',
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--tg-accent)' }}>
                Pinned Message {pinnedEvents.length > 1 ? `#${(pinnedIndex % pinnedEvents.length) + 1}` : ''}
              </div>
              <div
                dir="auto"
                style={{
                  fontSize: '13px',
                  color: 'var(--tg-text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  unicodeBidi: 'plaintext',
                }}
              >
                {decryptedMap[activePinned.eventId]?.plaintext ||
                  activePinned.plaintextFallback ||
                  activePinned.pollData?.question ||
                  'Pinned media'}
              </div>
            </div>
          </button>
          <Pin size={15} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
        </div>
      )}

      {/* Active WebRTC Voice Call Bar */}
      {activeCallParticipants.length > 0 && currentUser && (
        <div style={{ position: 'relative', zIndex: 15, flexShrink: 0, padding: '8px 12px 0' }}>
          <RoomCallStageBar
            roomId={currentRoom.roomId}
            roomName={currentRoom.name}
            participants={activeCallParticipants}
            currentUser={currentUser}
            users={users}
            onUpdateState={(st) => joinOrUpdateRoomCall(currentRoom.roomId, st)}
            onLeave={() => leaveRoomCall(currentRoom.roomId)}
            sendWebRtcSignal={sendWebRtcSignal}
            subscribeWebRtcSignals={subscribeWebRtcSignals}
          />
        </div>
      )}

      {/* ================================================================ */}
      {/* 2. TELEGRAM MESSAGE TIMELINE                                     */}
      {/* ================================================================ */}
      <div
        ref={scrollRef}
        className="tg-scroll"
        onScroll={(e) => {
          const el = e.currentTarget;
          nearBottomRef.current = isNearTimelineBottom(el.scrollHeight, el.scrollTop, el.clientHeight);
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          setShowScrollDown(distFromBottom > 260);
        }}
        style={{
          flex: 1,
          minHeight: 0,
          position: 'relative',
          zIndex: 5,
          padding: isMobile ? '8px 0 10px' : '14px 0 18px',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 'var(--messages-container-width)',
            margin: '0 auto',
            display: 'flex',
            flexDirection: 'column',
            minHeight: '100%',
            justifyContent: groupedItems.length === 0 ? 'center' : 'flex-end',
          }}
        >
          {/* Load Older History Button */}
          {roomHasMoreHistory[currentRoom.roomId] && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
              <button
                type="button"
                disabled={loadingOlder}
                onClick={async () => {
                  setLoadingOlder(true);
                  try {
                    await loadOlderRoomMessages(currentRoom.roomId);
                  } finally {
                    setLoadingOlder(false);
                  }
                }}
                style={{
                  height: 32,
                  padding: '0 14px',
                  borderRadius: '999px',
                  border: 'none',
                  backgroundColor: 'var(--tg-date-pill-bg)',
                  color: 'var(--tg-date-pill-text)',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {loadingOlder ? 'Loading earlier messages...' : 'Load older messages'}
              </button>
            </div>
          )}

          {/* Empty State Card (Telegram style centered card over wallpaper) */}
          {groupedItems.length === 0 ? (
            <div
              style={{
                margin: 'auto',
                padding: '24px 26px',
                maxWidth: '340px',
                borderRadius: '18px',
                backgroundColor: 'var(--tg-date-pill-bg)',
                color: '#FFFFFF',
                textAlign: 'center',
                backdropFilter: 'blur(10px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <TelegramAvatar
                name={dmPartner?.displayName || currentRoom.name}
                seed={dmPartner?.userId || currentRoom.roomId}
                avatarUrl={dmPartner?.avatarUrl || currentRoom.avatarUrl}
                avatarColor={dmPartner?.avatarColor}
                size={68}
              />
              <div style={{ fontSize: '17px', fontWeight: 700 }}>
                {currentRoom.isDirect ? dmPartner?.displayName || currentRoom.name : `#${currentRoom.name}`}
              </div>
              <div style={{ fontSize: '13.5px', opacity: 0.85, lineHeight: 1.45 }}>
                {currentRoom.topic ||
                  (currentRoom.isDirect
                    ? 'Send a message to start chatting.'
                    : 'Send a message to break the ice.')}
              </div>
              {canSendMessages && (
                <div style={{ display: 'flex', gap: '8px', marginTop: '4px', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    type="button"
                    data-testid="tg-say-hello-btn"
                    onClick={() => { setComposerText(getWelcomeGreetingText(currentRoom.isDirect)); textareaRef.current?.focus(); }}
                    style={{
                      height: 34,
                      padding: '0 14px',
                      borderRadius: '999px',
                      border: 'none',
                      backgroundColor: 'var(--tg-accent)',
                      color: '#FFFFFF',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Say hello
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPollModal(true)}
                    style={{
                      height: 34,
                      padding: '0 14px',
                      borderRadius: '999px',
                      border: '1px solid rgba(255,255,255,0.25)',
                      backgroundColor: 'rgba(255,255,255,0.1)',
                      color: '#FFFFFF',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Create Poll
                  </button>
                </div>
              )}
            </div>
          ) : (
            groupedItems.map(({ event: ev, isFirstInGroup, isLastInGroup, showDateDivider }) => {
              const isOwn = ev.senderId === currentUser?.userId;
              const sender = users.find((u) => u.userId === ev.senderId);
              const senderName = sender?.displayName || ev.senderId.split(':')[0].replace('@', '');
              const decrypted = decryptedMap[ev.eventId];
              const bodyText = ev.redacted
                ? 'This message was deleted'
                : decrypted?.plaintext || ev.plaintextFallback || '';
              const replyTarget = ev.replyTo?.eventId
                ? rawEvents.find((e) => e.eventId === ev.replyTo?.eventId)
                : null;
              const replyAuthor = replyTarget
                ? users.find((u) => u.userId === replyTarget.senderId)?.displayName || 'Member'
                : ev.replyTo
                ? users.find((u) => u.userId === ev.replyTo?.senderId)?.displayName || 'Member'
                : null;
              const replySnippet = replyTarget
                ? decryptedMap[replyTarget.eventId]?.plaintext ||
                  replyTarget.plaintextFallback ||
                  replyTarget.pollData?.question ||
                  'Message'
                : ev.replyTo?.previewText || null;
              const reactionsEntries = Object.entries(ev.reactions || {}).filter(
                ([, list]) => list.length > 0
              );
              const isBookmarked = Boolean(
                currentUser && (ev.bookmarkedBy || []).includes(currentUser.userId)
              );
              const isPinned = (currentRoom.pinnedEventIds || []).includes(ev.eventId);
              const isHighlighted = highlightedEventId === ev.eventId;
              const showGroupAvatar = !isOwn && !currentRoom.isDirect;

              return (
                <React.Fragment key={ev.eventId}>
                  {/* Centered Floating Telegram Date Pill */}
                  {showDateDivider && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'center',
                        margin: '14px 0 10px',
                      }}
                    >
                      <span
                        style={{
                          padding: '4px 12px',
                          borderRadius: '999px',
                          backgroundColor: 'var(--tg-date-pill-bg)',
                          color: 'var(--tg-date-pill-text)',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          backdropFilter: 'blur(8px)',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatTelegramDateLabel(ev.timestamp)}
                      </span>
                    </div>
                  )}

                    {/* Message Row */}
                  <motion.div
                    id={`tg-msg-${ev.eventId}`}
                    className="tg-msg-row-wrap"
                    initial={reducedMotion ? false : { opacity: 0, y: 6, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: reducedMotion ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
                    style={{
                      justifyContent: isOwn ? 'flex-end' : 'flex-start',
                      marginTop: isFirstInGroup ? '8px' : '2px',
                      backgroundColor: isHighlighted ? 'var(--tg-accent-soft)' : 'transparent',
                      transition: 'background-color 350ms ease',
                      borderRadius: '10px',
                    }}
                    onContextMenu={(e: React.MouseEvent<HTMLDivElement>) => {
                      e.preventDefault();
                      e.stopPropagation();
                      openContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        kind: 'message',
                        room: currentRoom,
                        event: ev,
                      });
                    }}
                  >
                    {/* Left Avatar in Group Chats (on last message of sender burst, authentic Telegram) */}
                    {showGroupAvatar && (
                      <div
                        style={{
                          width: isMobile ? 30 : 34,
                          flexShrink: 0,
                          display: 'flex',
                          justifyContent: 'center',
                        }}
                      >
                        {isLastInGroup ? (
                          <button
                            type="button"
                            aria-label={`View profile for ${senderName}`}
                            onClick={() => sender && onOpenUserProfile(sender)}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              padding: 0,
                              cursor: 'pointer',
                              borderRadius: '50%',
                            }}
                          >
                            <TelegramAvatar
                              name={senderName}
                              seed={ev.senderId}
                              avatarUrl={sender?.avatarUrl}
                              avatarColor={sender?.avatarColor}
                              size={isMobile ? 30 : 34}
                            />
                          </button>
                        ) : null}
                      </div>
                    )}

                    {/* Message Bubble (tap/click opens Telegram message + Seen-by menu) */}
                    <div
                      data-testid={`tg-msg-bubble-${ev.eventId}`}
                      className={`tg-msg-bubble tg-selectable ${
                        isOwn ? 'tg-msg-bubble-out' : 'tg-msg-bubble-in'
                      }`}
                      data-tail={isLastInGroup && !ev.stickerData ? 'true' : 'false'}
                      onClick={(e) => {
                        const selText =
                          typeof window !== 'undefined'
                            ? window.getSelection()?.toString()?.trim()
                            : '';
                        if (selText) return;
                        const targetEl = e.target as HTMLElement | null;
                        if (
                          targetEl?.closest(
                            'a, button, input, textarea, audio, video, [role="button"], .tg-no-bubble-menu'
                          )
                        ) {
                          return;
                        }
                        e.stopPropagation();
                        openContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          kind: 'message',
                          room: currentRoom,
                          event: ev,
                        });
                      }}
                      style={{
                        opacity: ev.redacted ? 0.65 : 1,
                        fontStyle: ev.redacted ? 'italic' : 'normal',
                        cursor: 'pointer',
                      }}
                    >

                      {/* Forwarded Header */}
                      {ev.forwardedFrom && !ev.redacted && (
                        <div
                          style={{
                            fontSize: '12px',
                            fontWeight: 600,
                            color: isOwn ? 'var(--tg-text-meta-out)' : 'var(--tg-accent)',
                            marginBottom: '3px',
                          }}
                        >
                          Forwarded from {ev.forwardedFrom.senderName}
                        </div>
                      )}

                      {/* Sender Name in Groups (first message of burst, incoming only) */}
                      {!isOwn && !currentRoom.isDirect && isFirstInGroup && (
                        <button
                          type="button"
                          onClick={() => sender && onOpenUserProfile(sender)}
                          style={{
                            display: 'block',
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            marginBottom: '2px',
                            fontSize: '13.5px',
                            fontWeight: 700,
                            color: getTelegramSenderColor(ev.senderId, isDarkTheme),
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          {senderName}
                        </button>
                      )}

                      {/* Inline Reply Quote */}
                      {replyTarget && !ev.redacted && (
                        <button
                          type="button"
                          onClick={() => scrollToEvent(replyTarget.eventId)}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'stretch',
                            gap: '8px',
                            padding: '4px 8px',
                            marginBottom: '5px',
                            borderRadius: '7px',
                            border: 'none',
                            backgroundColor: isOwn
                              ? 'rgba(0, 0, 0, 0.16)'
                              : 'var(--tg-accent-soft)',
                            textAlign: 'left',
                            cursor: 'pointer',
                            color: 'inherit',
                          }}
                        >
                          <span
                            style={{
                              width: 2.5,
                              borderRadius: '2px',
                              backgroundColor: isOwn ? '#FFFFFF' : 'var(--tg-accent)',
                              flexShrink: 0,
                            }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                              style={{
                                fontSize: '12px',
                                fontWeight: 700,
                                color: isOwn ? '#FFFFFF' : 'var(--tg-accent)',
                              }}
                            >
                              {replyAuthor}
                            </div>
                            <div
                              dir="auto"
                              style={{
                                fontSize: '12px',
                                opacity: 0.82,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                unicodeBidi: 'plaintext',
                              }}
                            >
                              {replySnippet}
                            </div>
                          </div>
                        </button>
                      )}

                      {/* Sticker */}
                      {ev.stickerData && !ev.redacted && (
                        <div style={{ marginBottom: '4px' }}>
                          {ev.stickerData.url || ev.stickerData.svgOrUrl?.startsWith('data:') || ev.stickerData.svgOrUrl?.startsWith('http') || ev.stickerData.svgOrUrl?.startsWith('/') ? (
                            <img
                              src={ev.stickerData.url || ev.stickerData.svgOrUrl}
                              alt={ev.stickerData.name || 'Sticker'}
                              referrerPolicy="no-referrer"
                              style={{ maxWidth: 168, maxHeight: 168, borderRadius: '10px', display: 'block' }}
                            />
                          ) : (
                            <div style={{ fontSize: '56px', lineHeight: 1.1 }}>{ev.stickerData.svgOrUrl}</div>
                          )}
                        </div>
                      )}

                      {/* GIF */}
                      {ev.gifData && !ev.redacted && (
                        <div className="tg-media-wrap" style={{ marginBottom: '4px' }}>
                          <img
                            src={ev.gifData.url || ev.gifData.previewUrl}
                            alt={ev.gifData.title || 'GIF'}
                            referrerPolicy="no-referrer"
                            style={{ maxWidth: 'min(280px, 100%)', maxHeight: 240, borderRadius: '10px', display: 'block' }}
                          />
                          {(ev.gifData.url || ev.gifData.previewUrl) && (
                            <button
                              type="button"
                              className="tg-media-dl-btn tg-no-bubble-menu"
                              aria-label={`Download ${ev.gifData.title || 'GIF'}`}
                              title="Download GIF"
                              data-testid={`tg-download-btn-${ev.eventId}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                const url = ev.gifData!.url || ev.gifData!.previewUrl!;
                                triggerMediaDownload(url, `${ev.gifData!.title || 'gif'}.gif`);
                              }}
                            >
                              <Download size={15} />
                            </button>
                          )}
                        </div>
                      )}

                      {/* Voice Note */}
                      {ev.msgtype === 'm.audio' && ev.attachment && !ev.redacted && (
                        <div style={{ marginBottom: '4px', minWidth: isMobile ? 'min(200px, 100%)' : 220, maxWidth: '100%' }}>
                          <VoiceNotePlayer
                            attachment={ev.attachment}
                            isOwn={isOwn}
                            isDarkTheme={isDarkTheme}
                          />
                        </div>
                      )}

                      {/* Image, Video, or File Attachment */}
                      {ev.attachment && ev.msgtype !== 'm.audio' && !ev.redacted && (
                        <div style={{ marginBottom: bodyText ? '6px' : '2px' }}>
                          {ev.attachment.mimeType.startsWith('image/') ? (
                            <div className="tg-media-wrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxImage({
                                    url: ev.attachment!.dataUrl,
                                    name: ev.attachment!.name,
                                  })
                                }
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  padding: 0,
                                  cursor: 'zoom-in',
                                  display: 'block',
                                  borderRadius: '10px',
                                  overflow: 'hidden',
                                }}
                              >
                                <img
                                  src={ev.attachment.dataUrl}
                                  alt={ev.attachment.name}
                                  referrerPolicy="no-referrer"
                                  style={{
                                    maxWidth: '100%',
                                    maxHeight: 320,
                                    display: 'block',
                                    borderRadius: '10px',
                                    objectFit: 'cover',
                                  }}
                                />
                              </button>
                              <button
                                type="button"
                                className="tg-media-dl-btn tg-no-bubble-menu"
                                aria-label={`Download ${ev.attachment.name}`}
                                title={`Download ${ev.attachment.name}`}
                                data-testid={`tg-download-btn-${ev.eventId}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerMediaDownload(ev.attachment!.dataUrl, ev.attachment!.name);
                                }}
                              >
                                <Download size={15} />
                              </button>
                            </div>
                          ) : ev.attachment.mimeType.startsWith('video/') ? (
                            <div className="tg-media-wrap">
                              <video
                                controls
                                playsInline
                                src={ev.attachment.dataUrl}
                                className="tg-no-bubble-menu"
                                style={{
                                  maxWidth: '100%',
                                  maxHeight: 320,
                                  borderRadius: '10px',
                                  display: 'block',
                                  backgroundColor: '#000',
                                }}
                              />
                              <button
                                type="button"
                                className="tg-media-dl-btn tg-no-bubble-menu"
                                aria-label={`Download ${ev.attachment.name}`}
                                title={`Download ${ev.attachment.name}`}
                                data-testid={`tg-download-btn-${ev.eventId}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerMediaDownload(ev.attachment!.dataUrl, ev.attachment!.name);
                                }}
                              >
                                <Download size={15} />
                              </button>
                            </div>
                          ) : (
                            <a
                              href={ev.attachment.dataUrl}
                              download={ev.attachment.name}
                              data-testid={`tg-download-btn-${ev.eventId}`}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                triggerMediaDownload(ev.attachment!.dataUrl, ev.attachment!.name);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                padding: '8px 10px',
                                borderRadius: '10px',
                                backgroundColor: 'rgba(0,0,0,0.16)',
                                color: 'inherit',
                                textDecoration: 'none',
                              }}
                            >
                              <div
                                style={{
                                  width: 38,
                                  height: 38,
                                  borderRadius: '50%',
                                  backgroundColor: 'var(--tg-accent)',
                                  color: '#FFFFFF',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                <FileText size={18} />
                              </div>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div
                                  style={{
                                    fontSize: '13.5px',
                                    fontWeight: 600,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {ev.attachment.name}
                                </div>
                                <div style={{ fontSize: '11.5px', opacity: 0.78 }}>
                                  {(ev.attachment.size / 1024).toFixed(1)} KB
                                </div>
                              </div>
                              <Download size={17} style={{ flexShrink: 0, opacity: 0.85 }} />
                            </a>
                          )}
                        </div>
                      )}

                      {/* Interactive Poll */}
                      {ev.pollData && !ev.redacted && (
                        <div style={{ marginBottom: '4px', minWidth: isMobile ? 'min(220px, 100%)' : 250, maxWidth: '100%' }}>
                          <InteractivePollCard
                            pollData={ev.pollData}
                            currentUserId={currentUser?.userId}
                            canClose={Boolean(
                              ev.senderId === currentUser?.userId ||
                                (currentUser?.powerLevel || 0) >= 50
                            )}
                            isOwn={isOwn}
                            isDarkTheme={isDarkTheme}
                            onVote={(optId) => votePoll(currentRoom.roomId, ev.eventId, optId)}
                            onClosePoll={() => closePoll(currentRoom.roomId, ev.eventId)}
                          />
                        </div>
                      )}

                      {/* Message Text Body + Inline Telegram Timestamp & Double Check */}
                      {bodyText && (
                        <div style={{ position: 'relative' }}>
                          <RichMarkdownBody
                            text={bodyText}
                            users={users}
                            currentUserId={currentUser?.userId}
                            isOwn={isOwn}
                            isDarkTheme={isDarkTheme}
                            onMentionClick={(u) => onOpenUserProfile(u)}
                          />
                        </div>
                      )}

                      {/* Reactions inside / bottom of bubble */}
                      {reactionsEntries.length > 0 && !ev.redacted && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                          {reactionsEntries.map(([emoji, userIds]) => {
                            const mine = Boolean(currentUser && userIds.includes(currentUser.userId));
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => toggleReaction(ev.eventId, emoji)}
                                style={{
                                  height: 24,
                                  padding: '0 8px',
                                  borderRadius: '999px',
                                  border: mine
                                    ? '1px solid rgba(255,255,255,0.45)'
                                    : '1px solid transparent',
                                  backgroundColor: isOwn
                                    ? 'rgba(0, 0, 0, 0.2)'
                                    : mine
                                    ? 'var(--tg-accent-soft)'
                                    : 'var(--tg-bg-hover)',
                                  color: isOwn ? '#FFFFFF' : 'var(--tg-text-primary)',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  cursor: 'pointer',
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                <span>{emoji}</span>
                                <span>{userIds.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Timestamp + Edited + Pinned + Real Sent/Seen Status */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'flex-end',
                          gap: '4px',
                          marginTop: '3px',
                          fontSize: '11px',
                          color: isOwn ? 'var(--tg-text-meta-out)' : 'var(--tg-text-muted)',
                          fontVariantNumeric: 'tabular-nums',
                          lineHeight: 1,
                        }}
                      >
                        {isPinned && <Pin size={10} />}
                        {isBookmarked && <Bookmark size={10} />}
                        {ev.editedAt && <span>edited</span>}
                        <span>{timeHourMinute(ev.timestamp)}</span>
                        {isOwn && !ev.redacted && (() => {
                          const roomWatermarks = readWatermarks[currentRoom.roomId] || {};
                          const seenByIds = new Set<string>(
                            (ev.readBy || []).filter((uid) => uid !== ev.senderId)
                          );
                          for (const [uid, readTs] of Object.entries(roomWatermarks)) {
                            if (
                              uid !== ev.senderId &&
                              typeof readTs === 'number' &&
                              readTs >= ev.timestamp
                            ) {
                              seenByIds.add(uid);
                            }
                          }
                          const isSeen = seenByIds.size > 0;
                          const tooltip = isSeen
                            ? `Seen by ${Array.from(seenByIds)
                                .map(
                                  (uid) =>
                                    users.find((u) => u.userId === uid)?.displayName ||
                                    uid.split(':')[0].replace(/^@/, '')
                                )
                                .join(', ')}`
                             : ev.eventId.startsWith('temp_') ? 'Sending' : 'Sent';
                          return (
                            <span
                              title={tooltip}
                              aria-label={tooltip}
                              data-testid={isSeen ? 'msg-status-seen' : 'msg-status-sent'}
                              data-seen={isSeen ? 'true' : 'false'}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                color: isSeen ? 'inherit' : 'var(--tg-text-meta-out)',
                                opacity: isSeen ? 1 : 0.72,
                                flexShrink: 0,
                              }}
                            >
                              {ev.eventId.startsWith('temp_') ? <Clock size={14} /> : isSeen ? (
                                <CheckCheck size={14} style={{ flexShrink: 0 }} />
                              ) : (
                                <Check size={14} style={{ flexShrink: 0 }} />
                              )}
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Hover Quick Action Pill (Desktop) */}
                    {!ev.redacted && !isMobile && (
                      <div
                        className="tg-msg-hover-actions"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '2px',
                          padding: '3px 5px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--tg-bg-primary)',
                          border: '1px solid var(--tg-border)',
                          boxShadow: 'var(--tg-shadow-float)',
                          alignSelf: 'center',
                          order: isOwn ? -1 : 1,
                        }}
                      >
                        <button
                          type="button"
                          title="Like"
                          aria-label="React thumbs up"
                          onClick={() => toggleReaction(ev.eventId, '👍')}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: '7px',
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            fontSize: '14px',
                          }}
                        >
                          👍
                        </button>
                        <button
                          type="button"
                          title="Reply"
                          aria-label="Reply to message"
                          onClick={() => {
                            setReplyingToEvent(ev);
                            textareaRef.current?.focus();
                          }}
                          className="tg-icon-btn"
                          style={{ width: 28, height: 28 }}
                        >
                          <CornerUpLeft size={14} />
                        </button>
                        <button
                          type="button"
                          title="Forward"
                          aria-label="Forward message"
                          onClick={() => setForwardingEvent(ev)}
                          className="tg-icon-btn"
                          style={{ width: 28, height: 28 }}
                        >
                          <Forward size={14} />
                        </button>
                        <button
                          type="button"
                          title={isPinned ? 'Unpin' : 'Pin'}
                          aria-label={isPinned ? 'Unpin message' : 'Pin message'}
                          onClick={() => togglePinEvent(ev.eventId)}
                          className="tg-icon-btn"
                          style={{ width: 28, height: 28 }}
                        >
                          <Pin size={14} />
                        </button>
                        <button
                          type="button"
                          title={isBookmarked ? 'Remove bookmark' : 'Save message'}
                          aria-label="Toggle bookmark"
                          onClick={() => toggleBookmarkEvent(currentRoom.roomId, ev.eventId)}
                          className="tg-icon-btn"
                          style={{ width: 28, height: 28 }}
                        >
                          <Bookmark size={14} />
                        </button>
                        {isOwn && bodyText && (
                          <button
                            type="button"
                            title="Edit"
                            aria-label="Edit message"
                            onClick={() =>
                              setEditingEvent({ eventId: ev.eventId, text: bodyText })
                            }
                            className="tg-icon-btn"
                            style={{ width: 28, height: 28 }}
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                        {(isOwn || (currentUser?.powerLevel || 0) >= 50) && (
                          <button
                            type="button"
                            title="Delete"
                            aria-label="Delete message"
                            onClick={() => deleteMessage(ev.eventId)}
                            className="tg-icon-btn"
                            style={{ width: 28, height: 28, color: '#EF5350' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    )}
                  </motion.div>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>

      {/* Scroll to Bottom Floating Button (Telegram Web K style with unread badge) */}
      <AnimatePresence>
        {showScrollDown && (
          <motion.button
            type="button"
            aria-label="Scroll to bottom"
            initial={{ opacity: 0, y: 12, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.85 }}
            transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              if (scrollRef.current) {
                scrollRef.current.scrollTo({
                  top: scrollRef.current.scrollHeight,
                  behavior: 'smooth',
                });
              }
            }}
            style={{
              position: 'absolute',
              right: isMobile ? 14 : 20,
              bottom: 'calc(84px + env(safe-area-inset-bottom, 0px))',
              zIndex: 22,
              width: 44,
              height: 44,
              borderRadius: '50%',
              border: '1px solid var(--tg-border)',
              backgroundColor: 'var(--tg-bg-primary)',
              color: 'var(--tg-text-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'var(--tg-shadow-float)',
              cursor: 'pointer',
            }}
          >
            <ArrowDown size={20} />
            {currentRoom.unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: -7,
                  minWidth: 20,
                  height: 20,
                  padding: '0 6px',
                  borderRadius: '999px',
                  backgroundColor: 'var(--tg-accent)',
                  color: '#FFFFFF',
                  fontSize: '11px',
                  fontWeight: 700,
                  lineHeight: '20px',
                  textAlign: 'center',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {currentRoom.unreadCount > 99 ? '99+' : currentRoom.unreadCount}
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Drag & Drop File Overlay */}
      {isDraggingFile && (
        <div
          style={{
            position: 'absolute',
            inset: 16,
            zIndex: 45,
            borderRadius: '18px',
            border: '2px dashed var(--tg-accent)',
            backgroundColor: 'rgba(15, 15, 20, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            color: '#FFFFFF',
            pointerEvents: 'none',
          }}
        >
          <Upload size={34} style={{ color: 'var(--tg-accent)' }} />
          <div style={{ fontSize: '16px', fontWeight: 700 }}>Drop file to send</div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 3. FLOATING TELEGRAM COMPOSER BAR                                */}
      {/* ================================================================ */}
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
        <div
          style={{
            width: '100%',
            maxWidth: 'var(--messages-container-width)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            position: 'relative',
          }}
        >
          {sendError && <div className="tg-send-error" role="alert"><span>{sendError}</span><button type="button" className="tg-btn tg-btn-ghost" disabled={sending} onClick={handleSendText}>Retry</button><button type="button" className="tg-icon-btn" aria-label="Dismiss send error" onClick={() => setSendError('')}><X size={16} /></button></div>}
          {/* @Mention Autocomplete Popover */}
          {mentionCandidates.length > 0 && (
            <div
              className="tg-menu-popover"
              style={{
                position: 'absolute',
                left: 0,
                bottom: 'calc(100% + 8px)',
                width: 'min(320px, 100%)',
                maxHeight: 240,
                overflowY: 'auto',
              }}
            >
              {mentionCandidates.map((u) => (
                <button
                  key={u.userId}
                  type="button"
                  className="tg-menu-item"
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
            </div>
          )}

          {/* Emoji / Stickers / GIFs Popover */}
          {expressionOpen && (
            <div
              ref={exprRef}
              className="tg-menu-popover"
              style={{
                position: 'absolute',
                left: 0,
                bottom: 'calc(100% + 10px)',
                width: 'min(360px, calc(100vw - 24px))',
                padding: '10px',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', gap: '4px', borderBottom: '1px solid var(--tg-border)', paddingBottom: '8px' }}>
                {(
                  [
                    { id: 'emojis', label: 'Emoji' },
                    { id: 'stickers', label: `Stickers (${stickers.length})` },
                    { id: 'gifs', label: `GIFs (${gifs.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setExpressionTab(t.id)}
                    style={{
                      flex: 1,
                      height: 32,
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor:
                        expressionTab === t.id ? 'var(--tg-accent-soft)' : 'transparent',
                      color:
                        expressionTab === t.id ? 'var(--tg-accent)' : 'var(--tg-text-muted)',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {expressionTab === 'emojis' && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(8, 1fr)',
                    gap: '4px',
                    maxHeight: 210,
                    overflowY: 'auto',
                  }}
                >
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setComposerText((prev) => `${prev}${em}`);
                        textareaRef.current?.focus();
                      }}
                      style={{
                        height: 36,
                        borderRadius: '8px',
                        border: 'none',
                        background: 'transparent',
                        fontSize: '21px',
                        cursor: 'pointer',
                      }}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {expressionTab === 'stickers' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, 1fr)',
                      gap: '8px',
                      maxHeight: 190,
                      overflowY: 'auto',
                    }}
                  >
                    {stickers.length === 0 ? (
                      <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '18px 8px', fontSize: '13px', color: 'var(--tg-text-muted)' }}>
                        No custom stickers yet. Upload one below.
                      </div>
                    ) : (
                      stickers.map((st) => (
                        <div key={st.stickerId} style={{ position: 'relative' }}>
                          <button
                            type="button"
                            onClick={() => {
                              sendMessage('', undefined, st, undefined);
                              setExpressionOpen(false);
                            }}
                            style={{
                              width: '100%',
                              aspectRatio: '1',
                              borderRadius: '10px',
                              border: '1px solid var(--tg-border)',
                              backgroundColor: 'var(--tg-bg-hover)',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '6px',
                            }}
                          >
                            {st.url || st.svgOrUrl?.startsWith('data:') || st.svgOrUrl?.startsWith('http') || st.svgOrUrl?.startsWith('/') ? (
                              <img
                                src={st.url || st.svgOrUrl}
                                alt={st.name}
                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                              />
                            ) : (
                              <span style={{ fontSize: '30px' }}>{st.svgOrUrl}</span>
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete sticker ${st.name}`}
                            onClick={() => deleteCustomSticker(st.stickerId)}
                            style={{
                              position: 'absolute',
                              top: -4,
                              right: -4,
                              width: 18,
                              height: 18,
                              borderRadius: '50%',
                              border: 'none',
                              backgroundColor: '#EF5350',
                              color: '#FFFFFF',
                              fontSize: '10px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => stickerUploadRef.current?.click()}
                    style={{
                      height: 34,
                      borderRadius: '9px',
                      border: '1px solid var(--tg-border)',
                      backgroundColor: 'var(--tg-bg-hover)',
                      color: 'var(--tg-text-primary)',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <Plus size={15} />
                    <span>Upload Sticker</span>
                  </button>
                </div>
              )}

              {expressionTab === 'gifs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, 1fr)',
                      gap: '8px',
                      maxHeight: 190,
                      overflowY: 'auto',
                    }}
                  >
                    {gifs.length === 0 ? (
                      <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '18px 8px', fontSize: '13px', color: 'var(--tg-text-muted)' }}>
                        No GIFs uploaded yet.
                      </div>
                    ) : (
                      gifs.map((g) => (
                        <div key={g.gifId} style={{ position: 'relative' }}>
                          <button
                            type="button"
                            onClick={() => {
                              sendMessage('', undefined, undefined, g);
                              setExpressionOpen(false);
                            }}
                            style={{
                              width: '100%',
                              height: 88,
                              borderRadius: '10px',
                              border: '1px solid var(--tg-border)',
                              overflow: 'hidden',
                              padding: 0,
                              cursor: 'pointer',
                              backgroundColor: 'var(--tg-bg-hover)',
                            }}
                          >
                            <img
                              src={g.previewUrl || g.url}
                              alt={g.title}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete GIF ${g.title}`}
                            onClick={() => deleteCustomGif(g.gifId)}
                            style={{
                              position: 'absolute',
                              top: 4,
                              right: 4,
                              width: 20,
                              height: 20,
                              borderRadius: '50%',
                              border: 'none',
                              backgroundColor: 'rgba(0,0,0,0.65)',
                              color: '#FFFFFF',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => gifUploadRef.current?.click()}
                    style={{
                      height: 34,
                      borderRadius: '9px',
                      border: '1px solid var(--tg-border)',
                      backgroundColor: 'var(--tg-bg-hover)',
                      color: 'var(--tg-text-primary)',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <Plus size={15} />
                    <span>Upload GIF</span>
                  </button>
                </div>
              )}
            </div>
          )}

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
              className="tg-composer-surface"
              style={{
                flex: 1,
                minWidth: 0,
                backgroundColor: 'var(--tg-bg-primary)',
                borderRadius: 'var(--composer-pill-radius)',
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
                      {editingEvent
                        ? 'Edit Message'
                        : `Reply to ${
                            users.find((u) => u.userId === replyingToEvent?.senderId)?.displayName ||
                            'Member'
                          }`}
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
                      {editingEvent
                        ? editingEvent.text
                        : replyingToEvent
                        ? decryptedMap[replyingToEvent.eventId]?.plaintext ||
                          replyingToEvent.plaintextFallback ||
                          'Message'
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="tg-icon-btn"
                    style={{ width: 28, height: 28 }}
                    aria-label="Cancel reply or edit"
                    onClick={() => {
                      setReplyingToEvent(null);
                      setEditingEvent(null);
                    }}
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
                    type="button"
                    className="tg-icon-btn"
                    title="Emoji, Stickers & GIFs"
                    aria-label="Open emoji, stickers, and GIFs"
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
                    disabled={!canSendMessages || sending}
                    value={composerText}
                    onChange={(e) => {
                      setComposerText(e.target.value);
                      sendTypingIndicator(e.target.value.length > 0);
                    }}
                    onKeyDown={(e) => {
                      if (shouldSendOnEnter({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing, keyCode: e.nativeEvent.keyCode })) {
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

                    {attachMenuOpen && (
                      <div
                        className="tg-menu-popover"
                        role="menu"
                        data-testid="tg-attach-menu"
                        style={{
                          position: 'absolute',
                          right: 0,
                          bottom: isMobile ? 46 : 50,
                          minWidth: 210,
                          maxWidth: 'calc(100vw - 20px)',
                        }}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          className="tg-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            photoInputRef.current?.click();
                          }}
                        >
                          <ImageIcon size={18} style={{ color: '#3390EC' }} />
                          <span>Photo or Video</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tg-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            fileInputRef.current?.click();
                          }}
                        >
                          <FileText size={18} style={{ color: '#8774E1' }} />
                          <span>Document / File</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tg-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setShowPollModal(true);
                          }}
                        >
                          <BarChart2 size={18} style={{ color: '#F59E0B' }} />
                          <span>Poll</span>
                        </button>
                        <div style={{ height: 1, backgroundColor: 'var(--tg-border)', margin: '2px 6px' }} />
                        <button
                          type="button"
                          role="menuitem"
                          className="tg-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setComposerText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@`);
                            textareaRef.current?.focus();
                          }}
                        >
                          <AtSign size={18} style={{ color: '#31B545' }} />
                          <span>Mention Member</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tg-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setShowFormatBar((v) => !v);
                          }}
                        >
                          <Type size={18} style={{ color: 'var(--tg-text-muted)' }} />
                          <span>Formatting Tools</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tg-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setExpressionTab('stickers');
                            setExpressionOpen(true);
                          }}
                        >
                          <Sparkles size={18} style={{ color: '#E17076' }} />
                          <span>Stickers</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="tg-menu-item"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setExpressionTab('gifs');
                            setExpressionOpen(true);
                          }}
                        >
                          <Film size={18} style={{ color: '#2AABEE' }} />
                          <span>GIFs</span>
                        </button>
                      </div>
                    )}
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
                disabled={sending}
                onClick={handleSendText}
              >
                {sending ? <Clock size={22} /> : <SendHorizontal size={isMobile ? 19 : 22} />}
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

      {/* ================================================================ */}
      {/* 4. TELEGRAM POLL CREATION MODAL                                  */}
      {/* ================================================================ */}
      {showPollModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New Poll"
          onClick={() => setShowPollModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 200,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <form
            onSubmit={handleCreatePollSubmit}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              backgroundColor: 'var(--tg-bg-primary)',
              borderRadius: '16px',
              border: '1px solid var(--tg-border)',
              boxShadow: 'var(--tg-shadow-float)',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '17px', fontWeight: 700 }}>New Poll</span>
              <button
                type="button"
                className="tg-icon-btn"
                style={{ width: 32, height: 32 }}
                aria-label="Close poll dialog"
                onClick={() => setShowPollModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <input
              type="text"
              required
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Ask a question..."
              aria-label="Poll question"
              style={{
                width: '100%',
                height: 42,
                padding: '0 12px',
                borderRadius: '10px',
                border: '1px solid var(--tg-border-strong)',
                backgroundColor: 'var(--tg-bg-input)',
                color: 'var(--tg-text-primary)',
                fontSize: '14.5px',
                outline: 'none',
              }}
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tg-accent)' }}>
                Poll Options
              </div>
              {pollOptions.map((opt, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const copy = [...pollOptions];
                      copy[idx] = e.target.value;
                      setPollOptions(copy);
                    }}
                    placeholder={`Option ${idx + 1}`}
                    style={{
                      flex: 1,
                      height: 38,
                      padding: '0 12px',
                      borderRadius: '9px',
                      border: '1px solid var(--tg-border)',
                      backgroundColor: 'var(--tg-bg-input)',
                      color: 'var(--tg-text-primary)',
                      fontSize: '14px',
                      outline: 'none',
                    }}
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      className="tg-icon-btn"
                      style={{ width: 38, height: 38 }}
                      aria-label={`Remove option ${idx + 1}`}
                      onClick={() =>
                        setPollOptions(pollOptions.filter((_, i) => i !== idx))
                      }
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              ))}
              {pollOptions.length < 6 && (
                <button
                  type="button"
                  onClick={() => setPollOptions([...pollOptions, ''])}
                  style={{
                    height: 34,
                    borderRadius: '9px',
                    border: '1px dashed var(--tg-border-strong)',
                    background: 'transparent',
                    color: 'var(--tg-accent)',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  + Add an Option
                </button>
              )}
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '13.5px',
                color: 'var(--tg-text-secondary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={pollAllowMultiple}
                onChange={(e) => setPollAllowMultiple(e.target.checked)}
              />
              <span>Multiple Answers</span>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setShowPollModal(false)}
                style={{
                  height: 38,
                  padding: '0 16px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: 'var(--tg-text-muted)',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={{
                  height: 38,
                  padding: '0 18px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: 'var(--tg-accent)',
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Create Poll
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================ */}
      {/* 5. IMAGE LIGHTBOX WITH DOWNLOAD & CLOSE CONTROLS                 */}
      {/* ================================================================ */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.name}
          data-testid="tg-image-lightbox"
          onClick={() => setLightboxImage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 250,
            backgroundColor: 'rgba(0, 0, 0, 0.9)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            gap: '14px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: 'max(14px, env(safe-area-inset-top))',
              right: 16,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              zIndex: 255,
            }}
          >
            <button
              type="button"
              data-testid="tg-lightbox-download"
              aria-label={`Download ${lightboxImage.name}`}
              title={`Download ${lightboxImage.name}`}
              onClick={() => triggerMediaDownload(lightboxImage.url, lightboxImage.name)}
              style={{
                height: 40,
                padding: '0 14px',
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.2)',
                backgroundColor: 'rgba(255,255,255,0.12)',
                color: '#FFFFFF',
                fontSize: '13.5px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                cursor: 'pointer',
              }}
            >
              <Download size={17} />
              <span>Download</span>
            </button>
            <button
              type="button"
              aria-label="Close image viewer"
              onClick={() => setLightboxImage(null)}
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                border: '1px solid rgba(255,255,255,0.2)',
                backgroundColor: 'rgba(255,255,255,0.12)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={20} />
            </button>
          </div>
          <img
            src={lightboxImage.url}
            alt={lightboxImage.name}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '92vw',
              maxHeight: '78vh',
              borderRadius: '12px',
              objectFit: 'contain',
              boxShadow: '0 16px 48px rgba(0,0,0,0.65)',
            }}
          />
          <div style={{ color: 'rgba(255,255,255,0.88)', fontSize: '13.5px', fontWeight: 500 }}>
            {lightboxImage.name}
          </div>
        </div>
      )}
    </main>
  );
}

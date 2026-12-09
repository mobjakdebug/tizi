import React, { useEffect, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import {
  Avatar,
  Badge,
  Box,
  Button,
  Chip,
  Header,
  Icon,
  IconButton,
  Icons,
  Input,
  Line,
  Menu,
  MenuItem,
  Modal,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  PopOut,
  RectCords,
  Scroll,
  Text,
  Tooltip,
  TooltipProvider,
  color,
  config,
  toRem,
} from 'folds';
import { Page, PageHeader } from '../components/page';
import { RoomTopicViewer } from '../components/room-topic-viewer';
import { SequenceCard } from '../components/sequence-card';
import { TypingIndicator } from '../components/typing-indicator';
import {
  CompactLayout,
  ModernLayout,
  MessageBase,
  AvatarBase,
  Username,
  UsernameBold,
  MessageTextBody,
} from '../components/message/layout';
import * as editorCss from '../components/editor/Editor.css';
import * as roomInputCss from '../features/room/RoomInputPlaceholder.css';
import { ContainerColor } from '../styles/ContainerColor.css';
import { nameInitials } from '../utils/common';
import { timeDayMonthYear, timeHourMinute } from '../utils/time';
import { TimelineEvent } from '../../shared/types';
import { fileToDataUrl, useCinnyNode } from './CinnyNodeContext';
import { CinnyMembersDrawer } from './CinnyMembersDrawer';
import {
  InteractivePollCard,
  RichMarkdownBody,
  RoomCallStageBar,
  VoiceNotePlayer,
} from './CinnyRichMediaComponents';

const QUICK_EMOJIS = [
  '😀',
  '😂',
  '🥹',
  '😍',
  '🥰',
  '😎',
  '🤔',
  '🫡',
  '🥳',
  '😭',
  '🤯',
  '🔥',
  '🚀',
  '🎉',
  '❤️',
  '💜',
  '💙',
  '💚',
  '🧡',
  '👍',
  '👎',
  '🙌',
  '👏',
  '🤝',
  '🙏',
  '👀',
  '✨',
  '💯',
  '⚡',
  '☕',
  '🍕',
  '🎮',
  '💻',
  '🔒',
  '🛡️',
  '🌟',
  '🎯',
  '🏆',
  '💎',
  '🌈',
];

const QUICK_REACTIONS = ['👍', '❤️', '🔥', '🚀', '🎉', '👀'];

export function CinnyRoomView({
  onMobileBack,
}: {
  onMobileBack?: () => void;
} = {}) {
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
    showMembersDrawer,
    setShowMembersDrawer,
    messageLayout,
    setMessageLayout,
    replyingToEvent,
    setReplyingToEvent,
    editingEvent,
    setEditingEvent,
    setForwardingEvent,
    setInspectedEvent,
    setViewingProfileUser,
    setIsRoomSettingsOpen,
    setIsQuickSwitcherOpen,
    setActiveTab,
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
    createCustomSticker,
    deleteCustomSticker,
    createCustomGif,
    deleteCustomGif,
    typingByRoom,
    sendTypingIndicator,
    chatFontScale,
    messageSpacing,
    sendWebRtcSignal,
    subscribeWebRtcSignals,
    roomHasMoreHistory,
    loadOlderRoomMessages,
  } = useCinnyNode();

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [loadingOlderHistory, setLoadingOlderHistory] = useState(false);
  const [historySyncStatus, setHistorySyncStatus] = useState<string | null>(null);

  const [composerText, setComposerText] = useState('');
  const [isComposerFocused, setIsComposerFocused] = useState(false);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [viewTopic, setViewTopic] = useState(false);
  const [pinAnchor, setPinAnchor] = useState<RectCords>();
  const [emojiAnchor, setEmojiAnchor] = useState<RectCords>();
  const [pollAnchor, setPollAnchor] = useState<RectCords>();
  const [attachMenuAnchor, setAttachMenuAnchor] = useState<RectCords>();
  const plusBtnRef = useRef<HTMLButtonElement | null>(null);
  const emojiBtnRef = useRef<HTMLButtonElement | null>(null);
  const [mediaTab, setMediaTab] = useState<'stickers' | 'gifs' | 'emojis'>('emojis');
  const [hoveredPickerItem, setHoveredPickerItem] = useState<{
    icon: string;
    title: string;
    subtitle: string;
  }>({
    icon: '😊',
    title: 'Select an expression',
    subtitle: 'tizi Expression Studio',
  });
  const [menuAnchor, setMenuAnchor] = useState<RectCords>();
  const [showToolbar, setShowToolbar] = useState(false);
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);
  const [pinnedBannerIndex, setPinnedBannerIndex] = useState(0);

  // Lightbox, Event Source Inspector (Element X ViewSourceEventView) & Drag-and-Drop state
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);
  const [sourceEventModal, setSourceEventModal] = useState<TimelineEvent | null>(null);
  const [copiedSourceId, setCopiedSourceId] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Poll Creator state
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);

  // Voice Note Recording state with live WebAudio Analyser
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceRecordSeconds, setVoiceRecordSeconds] = useState(0);
  const [liveVoiceWaveform, setLiveVoiceWaveform] = useState<number[]>(
    Array.from({ length: 24 }, () => 14)
  );
  const [voiceMicStatus, setVoiceMicStatus] = useState<'connecting' | 'live' | 'unavailable'>('connecting');
  const [voicePermissionError, setVoicePermissionError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceAnalyserTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceAudioCtxRef = useRef<AudioContext | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const collectedPeaksRef = useRef<number[]>([]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinAnchor(undefined);
        setEmojiAnchor(undefined);
        setPollAnchor(undefined);
        setAttachMenuAnchor(undefined);
        setMenuAnchor(undefined);
        setViewTopic(false);
        setLightboxImage(null);
        setSourceEventModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      if (voiceAnalyserTimerRef.current) clearInterval(voiceAnalyserTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (voiceStreamRef.current) {
        voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (voiceAudioCtxRef.current) {
        voiceAudioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Sticker & GIF Upload State
  const [stickerNameInput, setStickerNameInput] = useState('');
  const [gifTitleInput, setGifTitleInput] = useState('');
  const [gifSearch, setGifSearch] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stickerFileInputRef = useRef<HTMLInputElement | null>(null);
  const gifFileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollBottomRef = useRef<HTMLDivElement | null>(null);
  const messageInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentRoom = useMemo(
    () => rooms.find((r) => r.roomId === selectedRoomId) || rooms[0],
    [rooms, selectedRoomId]
  );

  const roomEvents = useMemo(
    () => (currentRoom ? eventsByRoom[currentRoom.roomId] || [] : []),
    [currentRoom, eventsByRoom]
  );

  const pinnedEvents = useMemo(() => {
    if (!currentRoom) return [];
    return roomEvents.filter((ev) => currentRoom.pinnedEventIds.includes(ev.eventId));
  }, [currentRoom, roomEvents]);

  const userMap = useMemo(() => {
    const m = new Map<string, { displayName: string; avatarColor: string; avatarUrl?: string }>();
    for (const u of users) {
      m.set(u.userId, {
        displayName: u.displayName,
        avatarColor: u.avatarColor,
        avatarUrl: u.avatarUrl,
      });
    }
    return m;
  }, [users]);

  const filteredGifs = useMemo(() => {
    const q = gifSearch.trim().toLowerCase();
    if (!q) return gifs;
    return gifs.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        (g.tags || []).some((t) => t.toLowerCase().includes(q))
    );
  }, [gifs, gifSearch]);

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [roomEvents.length, selectedRoomId]);

  useEffect(() => {
    if (editingEvent) {
      setComposerText(editingEvent.text);
      messageInputRef.current?.focus();
    }
  }, [editingEvent]);

  const handleInputChange = (val: string) => {
    setComposerText(val);
    sendTypingIndicator(val.trim().length > 0);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      sendTypingIndicator(false);
    }, 2500);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = composerText;
    if (!text.trim()) return;

    // Handle quick local slash commands
    const trimmed = text.trim();
    if (trimmed === '/shrug') {
      setComposerText('');
      sendTypingIndicator(false);
      sendMessage('¯\\_(ツ)_/¯');
      return;
    }
    if (trimmed === '/tableflip') {
      setComposerText('');
      sendTypingIndicator(false);
      sendMessage('(╯°□°)╯︵ ┻━┻');
      return;
    }
    if (trimmed === '/unflip') {
      setComposerText('');
      sendTypingIndicator(false);
      sendMessage('┬─┬ノ( º _ ºノ)');
      return;
    }
    if (trimmed === '/call' && currentRoom) {
      setComposerText('');
      sendTypingIndicator(false);
      joinOrUpdateRoomCall(currentRoom.roomId, { muted: false, deafened: false });
      return;
    }

    // Clear composer immediately for 0ms responsiveness
    setComposerText('');
    sendTypingIndicator(false);

    if (editingEvent) {
      editMessage(editingEvent.eventId, text);
    } else {
      sendMessage(text);
    }
  };

  const slashSuggestions = useMemo(() => {
    if (!composerText.startsWith('/') || composerText.includes(' ')) return [];
    const q = composerText.slice(1).toLowerCase();
    const cmds = [
      { cmd: '/me ', desc: 'Send an italicized action message' },
      { cmd: '/shrug', desc: 'Append ¯\\_(ツ)_/¯ to your message' },
      { cmd: '/tableflip', desc: 'Append (╯°□°)╯︵ ┻━┻' },
      { cmd: '/spoiler ', desc: 'Wrap text in a hidden ||spoiler|| tag' },
      { cmd: '/call', desc: 'Start or join the channel voice call' },
    ];
    return cmds.filter((c) => c.cmd.slice(1).startsWith(q));
  }, [composerText]);

  const [selectedMentionIdx, setSelectedMentionIdx] = useState(0);

  const mentionSuggestions = useMemo(() => {
    const match = composerText.match(/(?:^|\s)@([a-zA-Z0-9_.-]*)$/);
    if (!match) return [];
    const q = match[1].toLowerCase();
    return users
      .filter(
        (u) =>
          !q ||
          u.username.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [composerText, users]);

  useEffect(() => {
    setSelectedMentionIdx(0);
  }, [mentionSuggestions.length, composerText]);

  const applyMentionSuggestion = (targetUsername: string) => {
    setComposerText((prev) => {
      if (/(?:^|\s)@([a-zA-Z0-9_.-]*)$/.test(prev)) {
        return prev.replace(/(?:^|\s)@([a-zA-Z0-9_.-]*)$/, (m) =>
          m.startsWith(' ') ? ` @${targetUsername} ` : `@${targetUsername} `
        );
      }
      const needsSpace = prev.length > 0 && !prev.endsWith(' ');
      return `${prev}${needsSpace ? ' ' : ''}@${targetUsername} `;
    });
    setTimeout(() => {
      messageInputRef.current?.focus();
    }, 0);
  };

  useEffect(() => {
    const onInsertMention = (ev: Event) => {
      const custom = ev as CustomEvent<{ username?: string }>;
      const uname = custom.detail?.username;
      if (uname) {
        applyMentionSuggestion(uname);
      }
    };
    window.addEventListener('tizi:insert-mention', onInsertMention as EventListener);
    return () => window.removeEventListener('tizi:insert-mention', onInsertMention as EventListener);
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = composerText;
    setComposerText('');
    await sendMessage(text, file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleStickerFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    const defaultName = file.name.replace(/\.[^.]+$/, '') || 'Sticker';
    const finalName = stickerNameInput.trim() || defaultName;
    await createCustomSticker({
      packName: 'Custom',
      name: finalName,
      svgOrUrl: dataUrl,
    });
    setStickerNameInput('');
    if (stickerFileInputRef.current) stickerFileInputRef.current.value = '';
  };

  const handleGifFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    const defaultTitle = file.name.replace(/\.[^.]+$/, '') || 'GIF';
    const finalTitle = gifTitleInput.trim() || defaultTitle;
    await createCustomGif({
      title: finalTitle,
      category: 'Uploaded',
      url: dataUrl,
    });
    setGifTitleInput('');
    if (gifFileInputRef.current) gifFileInputRef.current.value = '';
  };

  const insertFormatting = (prefix: string, suffix = prefix) => {
    setComposerText((prev) => `${prev}${prefix}text${suffix}`);
    messageInputRef.current?.focus();
  };

  const cleanupVoiceAudioResources = () => {
    if (voiceAnalyserTimerRef.current) {
      clearInterval(voiceAnalyserTimerRef.current);
      voiceAnalyserTimerRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
    if (voiceAudioCtxRef.current) {
      voiceAudioCtxRef.current.close().catch(() => {});
      voiceAudioCtxRef.current = null;
    }
  };

  const startVoiceRecording = async () => {
    setVoicePermissionError(null);
    recordedChunksRef.current = [];
    collectedPeaksRef.current = [];

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceMicStatus('unavailable');
      setVoicePermissionError(
        'Your browser does not expose navigator.mediaDevices.getUserMedia in this context.'
      );
      return;
    }

    try {
      // Request real microphone hardware immediately inside the user click gesture
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      voiceStreamRef.current = stream;
      setVoiceMicStatus('live');
      setIsRecordingVoice(true);
      setVoiceRecordSeconds(0);
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = setInterval(() => {
        setVoiceRecordSeconds((s) => s + 1);
      }, 1000);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        voiceAudioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);
        const freqData = new Uint8Array(analyser.frequencyBinCount);

        voiceAnalyserTimerRef.current = setInterval(() => {
          analyser.getByteFrequencyData(freqData);
          const bars = Array.from({ length: 24 }, (_, idx) => {
            const bin = Math.min(freqData.length - 1, Math.floor((idx / 24) * freqData.length));
            return Math.max(12, Math.min(98, Math.round((freqData[bin] / 255) * 100)));
          });
          const avgPeak = Math.round(bars.reduce((a, b) => a + b, 0) / bars.length);
          collectedPeaksRef.current.push(avgPeak);
          setLiveVoiceWaveform(bars);
        }, 90);
      }

      const mimeType =
        typeof MediaRecorder !== 'undefined' &&
        MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };
      recorder.start(200);
    } catch (err) {
      cleanupVoiceAudioResources();
      mediaRecorderRef.current = null;
      setIsRecordingVoice(false);
      setVoiceMicStatus('unavailable');
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setVoicePermissionError(
          'Microphone permission was blocked by your browser. Click the site permissions icon in your browser address bar to allow Microphone access, then click Request Microphone Permission.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setVoicePermissionError(
          'No physical microphone device was detected on your system. Connect a microphone or headset and click Request Microphone Permission.'
        );
      } else {
        setVoicePermissionError(
          `Could not access microphone (${err instanceof Error ? err.message : 'permission required'}). Check browser microphone permissions and try again.`
        );
      }
    }
  };

  const cancelVoiceRecording = () => {
    if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    voiceTimerRef.current = null;
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {}
      mediaRecorderRef.current = null;
    }
    cleanupVoiceAudioResources();
    recordedChunksRef.current = [];
    setIsRecordingVoice(false);
    setVoiceRecordSeconds(0);
  };

  const stopAndSendVoiceRecording = async () => {
    const duration = Math.max(1, voiceRecordSeconds || 1);
    const peaks = [...collectedPeaksRef.current];
    if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    voiceTimerRef.current = null;

    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    setIsRecordingVoice(false);
    setVoiceRecordSeconds(0);

    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.stop();
      });
      cleanupVoiceAudioResources();

      if (recordedChunksRef.current.length > 0) {
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        const file = new File([blob], `voice-${Date.now()}.webm`, {
          type: blob.type || 'audio/webm',
        });
        const dataUrl = await fileToDataUrl(file);
        const waveform =
          peaks.length >= 4
            ? Array.from({ length: 28 }, (_, idx) => {
                const sampleIdx = Math.min(peaks.length - 1, Math.floor((idx / 28) * peaks.length));
                return Math.max(14, Math.min(96, peaks[sampleIdx]));
              })
            : Array.from({ length: 28 }, () => 24);
        await sendVoiceMessage(dataUrl, duration, waveform, file.type);
        return;
      }
    } else {
      cleanupVoiceAudioResources();
    }

    setVoicePermissionError(
      'No microphone audio frames were captured. Please verify your microphone is unmuted and allowed in browser settings.'
    );
  };

  const handleCreatePollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || validOpts.length < 2) return;
    await createPoll(pollQuestion.trim(), validOpts, pollAllowMultiple);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollAllowMultiple(false);
    setPollAnchor(undefined);
  };

  const jumpToEvent = (eventId: string) => {
    setHighlightedEventId(eventId);
    const el = document.getElementById(`event-${eventId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setTimeout(() => setHighlightedEventId(null), 2200);
  };

  if (!currentRoom) return null;

  const typingUserNames = (typingByRoom[currentRoom.roomId] || [])
    .filter((id) => id !== currentUser?.userId)
    .map((id) => userMap.get(id)?.displayName || id);

  const activeCallParticipants = callsByRoom[currentRoom.roomId] || [];
  const isInCurrentRoomCall = Boolean(
    currentUser && activeCallParticipants.some((p) => p.userId === currentUser.userId)
  );

  const renderMessageItem = (ev: TimelineEvent, index: number) => {
    const prevEvent = index > 0 ? roomEvents[index - 1] : undefined;
    const sender = userMap.get(ev.senderId) || {
      displayName: ev.senderId,
      avatarColor: '#85E0BA',
    };
    const dec = decryptedMap[ev.eventId] || {
      plaintext: ev.plaintextFallback || '',
      verified: true,
      sessionId: ev.encryptedPayload.sessionId,
      ratchetIndex: ev.encryptedPayload.ratchetIndex,
    };

    const isSameAuthorAsPrev =
      prevEvent &&
      prevEvent.senderId === ev.senderId &&
      ev.timestamp - prevEvent.timestamp < 5 * 60 * 1000 &&
      !ev.replyTo;

    const isCollapsed = Boolean(isSameAuthorAsPrev && messageLayout !== 'bubble');
    const isHovered = hoveredEventId === ev.eventId;
    const isPinned = currentRoom.pinnedEventIds.includes(ev.eventId);

    const avatarNode = !isCollapsed ? (
      <AvatarBase>
        <Avatar
          size="300"
          radii="Pill"
          style={{ cursor: 'pointer' }}
          onClick={() => {
            const fullUser = users.find((u) => u.userId === ev.senderId);
            if (fullUser) setViewingProfileUser(fullUser);
          }}
        >
          {sender.avatarUrl ? (
            <img
              src={sender.avatarUrl}
              alt={sender.displayName}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Box
              alignItems="Center"
              justifyContent="Center"
              style={{
                width: '100%',
                height: '100%',
                backgroundColor: sender.avatarColor,
                color: '#1A1A1A',
                fontWeight: 600,
              }}
            >
              <Text as="span" size="H6">
                {nameInitials(sender.displayName)}
              </Text>
            </Box>
          )}
        </Avatar>
      </AvatarBase>
    ) : null;

    const isBookmarked = Boolean(
      currentUser && (ev.bookmarkedBy || []).includes(currentUser.userId)
    );
    const showDateDivider =
      !prevEvent ||
      timeDayMonthYear(prevEvent.timestamp) !== timeDayMonthYear(ev.timestamp);

    const headerNode = !isCollapsed ? (
      <Box alignItems="Baseline" gap="100" wrap="Wrap">
        <Username
          as="button"
          type="button"
          style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '15px' }}
          onClick={() => {
            const fullUser = users.find((u) => u.userId === ev.senderId);
            if (fullUser) setViewingProfileUser(fullUser);
          }}
        >
          <UsernameBold>{sender.displayName}</UsernameBold>
        </Username>

        {'pronouns' in sender && Boolean(sender.pronouns) && (
          <span
            style={{ color: '#9CA3AF', fontSize: '12px', fontWeight: 500 }}
          >
            {`${String(sender.pronouns)} ·`}
          </span>
        )}

        <Text
          as="span"
          size="T200"
          priority="300"
          className="tizi-tabular"
          style={{
            fontVariantNumeric: 'tabular-nums',
            color: '#9CA3AF',
            fontSize: '12px',
          }}
        >
          {`Today at ${timeHourMinute(ev.timestamp, true)}`}
        </Text>

        {isPinned && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 600,
              color: 'var(--tizi-accent)',
            }}
          >
            <span aria-hidden="true" style={{ color: 'var(--tizi-text-muted)' }}>·</span>
            <Icon size="50" src={Icons.Pin} filled />
            <span>Pinned</span>
          </span>
        )}

        {isBookmarked && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 600,
              color: 'var(--tizi-text-secondary)',
            }}
          >
            <span aria-hidden="true" style={{ color: 'var(--tizi-text-muted)' }}>·</span>
            <Icon size="50" src={Icons.Bookmark} filled />
            <span>Saved</span>
          </span>
        )}

        {ev.editedAt && !ev.redacted && (
          <Text as="span" size="T200" priority="300">
            · (edited)
          </Text>
        )}
      </Box>
    ) : null;

    const forwardedBannerNode = ev.forwardedFrom ? (
      <Box
        alignItems="Center"
        gap="100"
        style={{
          padding: `${config.space.S100} ${config.space.S200}`,
          borderRadius: config.radii.R300,
          backgroundColor: 'rgba(255, 255, 255, 0.04)',
          border: '1px solid var(--tizi-border-subtle)',
          marginBottom: config.space.S100,
        }}
      >
        <Icon size="50" src={Icons.ArrowGoRight} />
        <Text size="T200" priority="300">
          Forwarded from <b>{ev.forwardedFrom.senderName}</b>
          {ev.forwardedFrom.roomName ? ` in #${ev.forwardedFrom.roomName}` : ''}
        </Text>
      </Box>
    ) : null;

    const replyTargetUser = ev.replyTo
      ? users.find((u) => u.userId === ev.replyTo!.senderId)
      : undefined;
    const replyBannerNode = ev.replyTo ? (
      <button
        type="button"
        onClick={() => jumpToEvent(ev.replyTo!.eventId)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '7px',
          cursor: 'pointer',
          padding: '2px 4px 3px 0',
          border: 'none',
          backgroundColor: 'transparent',
          color: '#D1D5DB',
          marginBottom: '2px',
          maxWidth: '100%',
          textAlign: 'left',
          position: 'relative',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: '22px',
            height: '11px',
            borderLeft: '2px solid #4B5563',
            borderTop: '2px solid #4B5563',
            borderTopLeftRadius: '6px',
            marginRight: '2px',
            marginBottom: '-5px',
            flexShrink: 0,
          }}
        />
        <span
          style={{
            width: '16px',
            height: '16px',
            borderRadius: '50%',
            overflow: 'hidden',
            backgroundColor: replyTargetUser?.avatarColor || '#5865F2',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '9px',
            fontWeight: 700,
            color: '#FFFFFF',
            flexShrink: 0,
          }}
        >
          {replyTargetUser?.avatarUrl ? (
            <img
              src={replyTargetUser.avatarUrl}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            nameInitials(replyTargetUser?.displayName || ev.replyTo.senderId, 1)
          )}
        </span>
        <Text size="T200" priority="400" truncate style={{ fontSize: '13px', color: '#D1D5DB' }}>
          <b style={{ color: '#F3F4F6', fontWeight: 700 }}>
            @{replyTargetUser?.username || replyTargetUser?.displayName || ev.replyTo.senderId}
          </b>{' '}
          <span style={{ color: '#9CA3AF' }}>{ev.replyTo.previewText}</span>
        </Text>
      </button>
    ) : null;

    const stickerNode =
      ev.stickerData && !ev.redacted ? (
        <Box
          direction="Column"
          alignItems="Start"
          gap="100"
          style={{ marginTop: config.space.S100 }}
        >
          <img
            src={ev.stickerData.svgOrUrl}
            alt={ev.stickerData.name}
            style={{
              width: toRem(120),
              height: toRem(120),
              objectFit: 'contain',
            }}
          />
        </Box>
      ) : null;

    const gifNode =
      ev.gifData && !ev.redacted ? (
        <Box
          direction="Column"
          alignItems="Start"
          gap="100"
          style={{ marginTop: config.space.S100 }}
        >
          <Box
            onClick={() =>
              setLightboxImage({ url: ev.gifData!.url, name: ev.gifData!.title || 'GIF' })
            }
            style={{
              position: 'relative',
              borderRadius: config.radii.R400,
              overflow: 'hidden',
              cursor: 'zoom-in',
              border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
            }}
          >
            <img
              src={ev.gifData.url}
              alt={ev.gifData.title}
              style={{
                display: 'block',
                maxWidth: toRem(280),
                maxHeight: toRem(200),
                objectFit: 'contain',
              }}
            />
          </Box>
        </Box>
      ) : null;

    const pollNode =
      ev.pollData && !ev.redacted ? (
        <InteractivePollCard
          pollData={ev.pollData}
          currentUserId={currentUser?.userId}
          canClose={
            ev.senderId === currentUser?.userId || Boolean(effectivePermissions.manageRooms)
          }
          onVote={(optId) => votePoll(ev.roomId, ev.eventId, optId)}
          onClosePoll={() => closePoll(ev.roomId, ev.eventId)}
        />
      ) : null;

    const attachmentNode =
      ev.attachment && !ev.redacted ? (
        ev.msgtype === 'm.audio' || ev.attachment.mimeType.startsWith('audio/') ? (
          <VoiceNotePlayer attachment={ev.attachment} />
        ) : (
          <SequenceCard
            variant="SurfaceVariant"
            direction="Column"
            gap="200"
            style={{
              marginTop: config.space.S100,
              padding: config.space.S200,
              maxWidth: toRem(420),
              borderRadius: config.radii.R300,
            }}
          >
            {ev.attachment.mimeType.startsWith('image/') && (
              <img
                src={ev.attachment.dataUrl}
                alt={ev.attachment.name}
                onClick={() =>
                  setLightboxImage({
                    url: ev.attachment!.dataUrl,
                    name: ev.attachment!.name,
                  })
                }
                style={{
                  maxWidth: '100%',
                  maxHeight: toRem(240),
                  borderRadius: config.radii.R300,
                  objectFit: 'cover',
                  cursor: 'zoom-in',
                }}
              />
            )}
            {ev.attachment.mimeType.startsWith('video/') && (
              <video
                src={ev.attachment.dataUrl}
                controls
                style={{
                  maxWidth: '100%',
                  maxHeight: toRem(260),
                  borderRadius: config.radii.R300,
                }}
              />
            )}
            <Box alignItems="Center" justifyContent="SpaceBetween" gap="200">
              <Box alignItems="Center" gap="100" style={{ minWidth: 0 }}>
                <Icon size="200" src={Icons.File} />
                <Box direction="Column" style={{ minWidth: 0 }}>
                  <Text size="T200" truncate>
                    <b>{ev.attachment.name}</b>
                  </Text>
                  <Text size="T200" priority="300" truncate>
                    {(ev.attachment.size / 1024).toFixed(1)} KB
                  </Text>
                </Box>
              </Box>
              <Button
                as="a"
                href={ev.attachment.dataUrl}
                download={ev.attachment.name}
                size="300"
                variant="Secondary"
                fill="Soft"
                radii="300"
              >
                <Text size="B300">Download</Text>
              </Button>
            </Box>
          </SequenceCard>
        )
      ) : null;

    const reactionEntries = Object.entries(ev.reactions || {});
    const reactionsNode =
      reactionEntries.length > 0 ? (
        <Box wrap="Wrap" alignItems="Center" gap="100" style={{ marginTop: '6px' }}>
          {reactionEntries.map(([emoji, userIds]) => {
            const active = currentUser ? userIds.includes(currentUser.userId) : false;
            return (
              <button
                key={emoji}
                type="button"
                aria-pressed={active}
                onClick={() => toggleReaction(ev.eventId, emoji)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  height: '30px',
                  padding: '0 10px',
                  borderRadius: '8px',
                  border: active
                    ? '1px solid #5865F2'
                    : '1px solid rgba(255,255,255,0.05)',
                  backgroundColor: active
                    ? 'rgba(88, 101, 242, 0.22)'
                    : '#131419',
                  color: '#FFFFFF',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'background-color 120ms ease, border-color 120ms ease',
                }}
              >
                <span>{emoji}</span>
                <span
                  className="tizi-tabular"
                  style={{
                    fontVariantNumeric: 'tabular-nums',
                    fontSize: '13px',
                    fontWeight: 700,
                    color: '#FFFFFF',
                  }}
                >
                  {userIds.length}
                </span>
              </button>
            );
          })}
        </Box>
      ) : null;

    const hoverActionsNode = isHovered ? (
      <Box
        alignItems="Center"
        gap="100"
        role="toolbar"
        aria-label="Message actions"
        style={{
          position: 'absolute',
          top: toRem(-14),
          right: config.space.S400,
          zIndex: 4,
          padding: '3px 4px',
          borderRadius: '8px',
          backgroundColor: 'var(--tizi-bg-popover)',
          border: '1px solid var(--tizi-border-strong)',
          boxShadow: 'var(--tizi-shadow-float)',
        }}
      >
        {QUICK_REACTIONS.slice(0, 4).map((emoji) => (
          <IconButton
            key={emoji}
            size="300"
            radii="300"
            variant="SurfaceVariant"
            aria-label={`React ${emoji}`}
            onClick={() => toggleReaction(ev.eventId, emoji)}
          >
            <Text size="T200">{emoji}</Text>
          </IconButton>
        ))}
        <IconButton
          size="300"
          radii="300"
          variant="SurfaceVariant"
          aria-label="Reply"
          onClick={() => setReplyingToEvent(ev)}
        >
          <Icon size="50" src={Icons.ReplyArrow} />
        </IconButton>
        <IconButton
          size="300"
          radii="300"
          variant="SurfaceVariant"
          aria-label="Forward Message"
          onClick={() => setForwardingEvent(ev)}
        >
          <Icon size="50" src={Icons.ArrowGoRight} />
        </IconButton>
        <IconButton
          size="300"
          radii="300"
          variant="SurfaceVariant"
          aria-label={isBookmarked ? 'Remove Bookmark' : 'Bookmark Message'}
          onClick={() => toggleBookmarkEvent(ev.roomId, ev.eventId)}
        >
          <Icon size="50" src={Icons.Bookmark} filled={isBookmarked} />
        </IconButton>
        <IconButton
          size="300"
          radii="300"
          variant="SurfaceVariant"
          aria-label={isPinned ? 'Unpin' : 'Pin'}
          onClick={() => togglePinEvent(ev.eventId)}
        >
          <Icon size="50" src={Icons.Pin} filled={isPinned} />
        </IconButton>
        <IconButton
          size="300"
          radii="300"
          variant="SurfaceVariant"
          aria-label="View Event Source"
          onClick={() => setSourceEventModal(ev)}
        >
          <Icon size="50" src={Icons.Code} />
        </IconButton>
        {ev.senderId === currentUser?.userId && !ev.redacted && (
          <IconButton
            size="300"
            radii="300"
            variant="SurfaceVariant"
            aria-label="Edit"
            onClick={() => setEditingEvent({ eventId: ev.eventId, text: dec.plaintext })}
          >
            <Icon size="50" src={Icons.Pencil} />
          </IconButton>
        )}
        {!ev.redacted && (
          <IconButton
            size="300"
            radii="300"
            variant="SurfaceVariant"
            aria-label="Delete"
            onClick={() => deleteMessage(ev.eventId)}
          >
            <Icon size="50" src={Icons.Delete} />
          </IconButton>
        )}
      </Box>
    ) : null;

    const bodyNode = (
      <Box direction="Column" gap="100">
        {forwardedBannerNode}
        {replyBannerNode}
        {ev.msgtype !== 'm.sticker' &&
          ev.msgtype !== 'm.gif' &&
          ev.msgtype !== 'm.poll' &&
          ev.msgtype !== 'm.audio' && (
            <MessageTextBody
              emote={ev.msgtype === 'm.emote'}
              style={{
                opacity: ev.redacted ? 0.55 : 1,
                fontStyle: ev.redacted || ev.msgtype === 'm.emote' ? 'italic' : 'normal',
                fontSize: `${chatFontScale}px`,
                lineHeight: 1.46,
              }}
            >
              {ev.msgtype === 'm.emote' ? `* ${sender.displayName} ` : ''}
              <RichMarkdownBody
                text={dec.plaintext}
                users={users}
                currentUserId={currentUser?.userId}
                onMentionClick={(u) => setViewingProfileUser(u)}
              />
            </MessageTextBody>
          )}
        {pollNode}
        {stickerNode}
        {gifNode}
        {attachmentNode}
        {reactionsNode}
      </Box>
    );

    const mentionsCurrentUser = Boolean(
      currentUser &&
        dec.plaintext &&
        (dec.plaintext.toLowerCase().includes(`@${currentUser.username.toLowerCase()}`) ||
          dec.plaintext.toLowerCase().includes(`@${currentUser.displayName.toLowerCase()}`) ||
          dec.plaintext.toLowerCase().includes('@everyone'))
    );

    return (
      <React.Fragment key={ev.eventId}>
        {showDateDivider && (
          <Box
            alignItems="Center"
            gap="200"
            style={{ padding: '12px 16px 6px 16px' }}
          >
            <Text
              size="L400"
              style={{
                color: '#9CA3AF',
                fontSize: '11.5px',
                fontWeight: 700,
                letterSpacing: '0.01em',
                flexShrink: 0,
              }}
            >
              {timeDayMonthYear(ev.timestamp)}
            </Text>
            <Line variant="Surface" size="300" style={{ flex: 1, opacity: 0.55 }} />
          </Box>
        )}
        <MessageBase
          id={`event-${ev.eventId}`}
          space="200"
          collapse={isCollapsed}
          highlight={highlightedEventId === ev.eventId || mentionsCurrentUser}
          onMouseEnter={() => setHoveredEventId(ev.eventId)}
          onMouseLeave={() => setHoveredEventId((prev) => (prev === ev.eventId ? null : prev))}
          onContextMenu={(e: any) => {
            e.preventDefault();
            e.stopPropagation();
            openContextMenu({
              x: e.clientX,
              y: e.clientY,
              kind: 'message',
              event: ev,
            });
          }}
          style={{
            position: 'relative',
            marginTop: isCollapsed
              ? messageLayout === 'bubble'
                ? '3px'
                : 0
              : `${messageSpacing}px`,
            borderRadius: '10px',
            borderLeft: mentionsCurrentUser ? '3px solid var(--tizi-accent)' : undefined,
            backgroundColor:
              messageLayout === 'bubble'
                ? mentionsCurrentUser
                  ? 'color-mix(in srgb, var(--tizi-accent) 8%, transparent)'
                  : 'transparent'
                : isHovered
                  ? 'var(--tizi-bg-hover)'
                  : mentionsCurrentUser
                    ? 'color-mix(in srgb, var(--tizi-accent) 8%, transparent)'
                    : undefined,
            transition: 'background-color 100ms ease',
          }}
        >
          {hoverActionsNode}

          {messageLayout === 'compact' && (
            <CompactLayout
              before={
                <Text
                  as="span"
                  size="T200"
                  priority="300"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {timeHourMinute(ev.timestamp, true)}
                </Text>
              }
              >{headerNode}{bodyNode}</CompactLayout>
          )}

          {messageLayout === 'modern' && (
            <ModernLayout before={!isCollapsed ? avatarNode : undefined}>
              {!isCollapsed && headerNode}
              {bodyNode}
            </ModernLayout>
          )}

          {messageLayout === 'bubble' && (() => {
            const isOwnMsg = ev.senderId === currentUser?.userId;
            return (
              <div
                data-testid={isOwnMsg ? 'bubble-outgoing' : 'bubble-incoming'}
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: isOwnMsg ? 'flex-end' : 'flex-start',
                  gap: '10px',
                  width: '100%',
                  padding: isMobile ? '0 2px' : '0 6px',
                }}
              >
                {!isOwnMsg && (
                  <div style={{ width: '36px', flexShrink: 0 }}>
                    {!isCollapsed ? avatarNode : null}
                  </div>
                )}

                <div
                  style={{
                    maxWidth: isMobile ? '84%' : 'min(640px, 72%)',
                    minWidth: '88px',
                    padding: '9px 13px 7px',
                    borderRadius: isOwnMsg
                      ? isCollapsed
                        ? '16px 6px 6px 16px'
                        : '18px 18px 4px 18px'
                      : isCollapsed
                        ? '6px 16px 16px 6px'
                        : '18px 18px 18px 4px',
                    backgroundColor: isOwnMsg
                      ? 'color-mix(in srgb, var(--tizi-accent) 82%, #1C2032)'
                      : '#222634',
                    border: isOwnMsg
                      ? '1px solid rgba(255,255,255,0.12)'
                      : '1px solid rgba(255,255,255,0.06)',
                    color: '#F3F4F6',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.16)',
                  }}
                >
                  {!isOwnMsg && !isCollapsed && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: '6px',
                        marginBottom: '3px',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const fullUser = users.find((u) => u.userId === ev.senderId);
                          if (fullUser) setViewingProfileUser(fullUser);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          margin: 0,
                          color: '#A5B4FC',
                          fontWeight: 700,
                          fontSize: '13px',
                          cursor: 'pointer',
                        }}
                      >
                        {sender.displayName}
                      </button>
                      {'pronouns' in sender && Boolean(sender.pronouns) && (
                        <span style={{ color: '#9CA3AF', fontSize: '11px' }}>
                          {String(sender.pronouns)}
                        </span>
                      )}
                    </div>
                  )}

                  {bodyNode}

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: '5px',
                      marginTop: '4px',
                      fontSize: '11px',
                      color: isOwnMsg ? 'rgba(255,255,255,0.72)' : '#9CA3AF',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {isPinned && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                        <Icon size="50" src={Icons.Pin} filled />
                      </span>
                    )}
                    {isBookmarked && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                        <Icon size="50" src={Icons.Bookmark} filled />
                      </span>
                    )}
                    {ev.editedAt && !ev.redacted && <span>edited</span>}
                    <span>{timeHourMinute(ev.timestamp, true)}</span>
                    {isOwnMsg && (
                      <Icon
                        size="50"
                        src={Icons.CheckTwice}
                        style={{ color: 'rgba(255,255,255,0.88)' }}
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </MessageBase>
      </React.Fragment>
    );
  };

  return (
    <Box
      grow="Yes"
      style={{ minWidth: 0, height: '100%', position: 'relative' }}
      onDragOver={(e: any) => {
        e.preventDefault();
        if (!isDraggingFile) setIsDraggingFile(true);
      }}
      onDragLeave={(e: any) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={async (e: any) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer?.files?.[0];
        if (file) {
          await sendMessage(composerText, file);
          setComposerText('');
        }
      }}
    >
      {/* Drag & Drop File Overlay */}
      {isDraggingFile && (
        <Box
          direction="Column"
          alignItems="Center"
          justifyContent="Center"
          gap="200"
          style={{
            position: 'absolute',
            inset: config.space.S300,
            zIndex: 50,
            borderRadius: config.radii.R500,
            backgroundColor: 'rgba(15, 20, 28, 0.86)',
            border: `2px dashed ${color.Primary.Main}`,
            pointerEvents: 'none',
          }}
        >
          <Icon size="600" src={Icons.File} />
          <Text size="H4">Drop file to upload to #{currentRoom.name}</Text>
          <Text size="T200" priority="300">
            Images, audio, video, and documents are encrypted and shared immediately
          </Text>
        </Box>
      )}

      {/* Full-Screen Image Lightbox */}
      {lightboxImage && (
        <Overlay open backdrop={<OverlayBackdrop onClick={() => setLightboxImage(null)} />}>
          <OverlayCenter>
            <Box
              direction="Column"
              alignItems="Center"
              gap="200"
              onClick={(e: any) => e.stopPropagation()}
              style={{
                maxWidth: '92vw',
                maxHeight: '90vh',
                padding: config.space.S300,
                borderRadius: config.radii.R400,
                backgroundColor: color.Surface.Container,
                border: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
              }}
            >
              <Box
                alignItems="Center"
                justifyContent="SpaceBetween"
                gap="300"
                style={{ width: '100%' }}
              >
                <Text size="H6" truncate>
                  {lightboxImage.name}
                </Text>
                <Box alignItems="Center" gap="100">
                  <Button
                    as="a"
                    href={lightboxImage.url}
                    download={lightboxImage.name}
                    size="300"
                    variant="Secondary"
                    fill="Soft"
                    radii="300"
                    before={<Icon size="50" src={Icons.Download} />}
                  >
                    <Text size="B300">Download</Text>
                  </Button>
                  <IconButton
                    size="300"
                    radii="300"
                    variant="SurfaceVariant"
                    aria-label="Close Lightbox"
                    onClick={() => setLightboxImage(null)}
                  >
                    <Icon size="50" src={Icons.Cross} />
                  </IconButton>
                </Box>
              </Box>
              <img
                src={lightboxImage.url}
                alt={lightboxImage.name}
                style={{
                  maxWidth: '88vw',
                  maxHeight: '78vh',
                  objectFit: 'contain',
                  borderRadius: config.radii.R300,
                }}
              />
            </Box>
          </OverlayCenter>
        </Overlay>
      )}

      {/* Element X ViewSourceEventView Modal (packages/shared-components/src/room/timeline/event-tile/body/ViewSourceEventView) */}
      {sourceEventModal && (
        <Overlay open backdrop={<OverlayBackdrop onClick={() => setSourceEventModal(null)} />}>
          <OverlayCenter>
            <Box
              direction="Column"
              gap="200"
              onClick={(e: any) => e.stopPropagation()}
              style={{
                width: 'min(580px, 92vw)',
                maxHeight: '86vh',
                padding: '18px 20px',
                borderRadius: '12px',
                backgroundColor: 'var(--tizi-bg-popover)',
                border: '1px solid var(--tizi-border-strong)',
                boxShadow: 'var(--tizi-shadow-float)',
                overflowY: 'auto',
              }}
            >
              <Box alignItems="Center" justifyContent="SpaceBetween">
                <Box alignItems="Center" gap="100">
                  <Icon size="100" src={Icons.Code} style={{ color: 'var(--tizi-accent)' }} />
                  <Text size="H5" style={{ fontWeight: 700 }}>
                    View Event Source
                  </Text>
                </Box>
                <IconButton
                  size="300"
                  radii="300"
                  variant="SurfaceVariant"
                  aria-label="Close Event Source"
                  onClick={() => setSourceEventModal(null)}
                >
                  <Icon size="50" src={Icons.Cross} />
                </IconButton>
              </Box>
              <Text size="T200" priority="300" className="tizi-tabular" style={{ fontFamily: 'var(--tizi-font-mono)', fontSize: '11.5px' }}>
                Room ID: {sourceEventModal.roomId} · Event ID: {sourceEventModal.eventId}
              </Text>
              <Line variant="Surface" size="300" />
              <Text size="L400">Decrypted Event Payload (m.room.message)</Text>
              <pre
                style={{
                  margin: 0,
                  padding: '10px 12px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--tizi-bg-canvas)',
                  border: '1px solid var(--tizi-border-subtle)',
                  color: 'var(--tizi-text-primary)',
                  fontFamily: 'var(--tizi-font-mono)',
                  fontSize: '11.5px',
                  lineHeight: 1.45,
                  overflowX: 'auto',
                }}
              >
                {JSON.stringify(
                  {
                    type: 'm.room.message',
                    room_id: sourceEventModal.roomId,
                    event_id: sourceEventModal.eventId,
                    sender: sourceEventModal.senderId,
                    origin_server_ts: sourceEventModal.timestamp,
                    content: {
                      msgtype: sourceEventModal.msgtype,
                      body:
                        decryptedMap[sourceEventModal.eventId]?.plaintext ||
                        sourceEventModal.plaintextFallback,
                    },
                  },
                  null,
                  2
                )}
              </pre>
              <Text size="L400">Encrypted Wire Envelope (m.room.encrypted · AES-GCM-256)</Text>
              <pre
                style={{
                  margin: 0,
                  padding: '10px 12px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--tizi-bg-canvas)',
                  border: '1px solid var(--tizi-border-subtle)',
                  color: 'var(--tizi-text-secondary)',
                  fontFamily: 'var(--tizi-font-mono)',
                  fontSize: '11.5px',
                  lineHeight: 1.45,
                  overflowX: 'auto',
                }}
              >
                {JSON.stringify(sourceEventModal.encryptedPayload, null, 2)}
              </pre>
              <Box alignItems="Center" justifyContent="End" gap="200">
                <Button
                  type="button"
                  size="300"
                  variant="Primary"
                  radii="300"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      JSON.stringify(sourceEventModal, null, 2)
                    );
                    setCopiedSourceId(sourceEventModal.eventId);
                    setTimeout(() => setCopiedSourceId(null), 1800);
                  }}
                >
                  <Text size="B300">
                    {copiedSourceId === sourceEventModal.eventId ? 'Copied Event JSON' : 'Copy Event JSON'}
                  </Text>
                </Button>
              </Box>
            </Box>
          </OverlayCenter>
        </Overlay>
      )}

      <Page style={{ backgroundColor: 'var(--tizi-bg-canvas)', color: 'var(--tizi-text-primary)' }}>
        {/* Clean Theme-Reactive Room Header + 3-Lens Workspace Switcher */}
        <PageHeader outlined={false}>
          <Box
            grow="Yes"
            gap="200"
            alignItems="Center"
            justifyContent="SpaceBetween"
            style={{
              height: '100%',
              padding: `0 ${config.space.S200}`,
              backgroundColor: 'var(--tizi-bg-canvas)',
              borderBottom: '1px solid var(--tizi-border-subtle)',
            }}
          >
            <Box
              grow="Yes"
              alignItems="Center"
              gap="100"
              style={{ minWidth: 0 }}
            >
              {/* Telegram / Signal Mobile Back Button */}
              {onMobileBack && (
                <button
                  type="button"
                  data-testid="mobile-back-btn"
                  aria-label="Back to Chats"
                  onClick={onMobileBack}
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M19 12H5" />
                    <path d="M12 19l-7-7 7-7" />
                  </svg>
                </button>
              )}

              {/* RoomHeader Info Wrapper (click opens Room Info / Members Sheet) */}
              <Box
                alignItems="Center"
                gap="200"
                style={{
                  minWidth: 0,
                  cursor: 'pointer',
                  padding: '4px 8px 4px 4px',
                  borderRadius: '8px',
                }}
                onClick={() => setShowMembersDrawer((v) => !v)}
              >
                {currentRoom.isDirect || currentRoom.avatarUrl ? (
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      overflow: 'hidden',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: 'var(--tizi-accent)',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '11.5px',
                    }}
                  >
                    {currentRoom.avatarUrl ? (
                      <img
                        src={currentRoom.avatarUrl}
                        alt={currentRoom.name}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                    ) : (
                      nameInitials(currentRoom.name)
                    )}
                  </div>
                ) : (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '28px',
                      height: '28px',
                      borderRadius: '9px',
                      backgroundColor: 'rgba(114, 137, 218, 0.14)',
                      color: '#A5B4FC',
                      flexShrink: 0,
                    }}
                  >
                    <Icon
                      size="100"
                      src={currentRoom.joinRule === 'invite' ? Icons.Lock : Icons.Hash}
                    />
                  </span>
                )}

                <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                  <Text
                    size="H5"
                    truncate
                    style={{
                      color: '#FFFFFF',
                      fontWeight: 800,
                      fontSize: '15.5px',
                      letterSpacing: '-0.02em',
                      flexShrink: 0,
                    }}
                  >
                    {currentRoom.isDirect
                      ? currentRoom.name
                      : currentRoom.name.replace(/^\//, '')}
                  </Text>
                  {currentRoom.topic && !isMobile && (
                    <>
                      <span
                        aria-hidden="true"
                        style={{
                          width: '1px',
                          height: '16px',
                          backgroundColor: 'rgba(255,255,255,0.14)',
                          flexShrink: 0,
                        }}
                      />
                      <Text
                        size="T200"
                        truncate
                        style={{
                          color: '#D1D5DB',
                          fontSize: '13.5px',
                          fontWeight: 600,
                        }}
                      >
                        {currentRoom.topic}
                      </Text>
                    </>
                  )}
                </Box>
              </Box>
            </Box>

            {/* Right Header Actions & Inline Search Pill */}
            <Box shrink="No" alignItems="Center" gap="100">
              {/* Voice / Video Call Toggle */}
              <TooltipProvider
                position="Bottom"
                tooltip={
                  <Tooltip>
                    <Text>
                      {isInCurrentRoomCall
                        ? 'Disconnect from Call'
                        : activeCallParticipants.length > 0
                        ? `Join Active Call (${activeCallParticipants.length})`
                        : 'Start Voice Call'}
                    </Text>
                  </Tooltip>
                }
              >
                {(triggerRef) => (
                  <IconButton
                    ref={triggerRef}
                    size="300"
                    radii="300"
                    variant={
                      isInCurrentRoomCall
                        ? 'Success'
                        : activeCallParticipants.length > 0
                        ? 'Primary'
                        : 'Surface'
                    }
                    aria-label="Start or Join Voice Call"
                    aria-pressed={isInCurrentRoomCall}
                    onClick={async () => {
                      if (isInCurrentRoomCall) {
                        leaveRoomCall(currentRoom.roomId);
                      } else {
                        if (navigator.mediaDevices?.getUserMedia) {
                          try {
                            const permStream = await navigator.mediaDevices.getUserMedia({
                              audio: true,
                            });
                            permStream.getTracks().forEach((t) => t.stop());
                            setVoicePermissionError(null);
                          } catch {
                            // Handled inside call stage
                          }
                        }
                        joinOrUpdateRoomCall(currentRoom.roomId, {
                          muted: false,
                          deafened: false,
                          cameraOn: false,
                          screenSharing: false,
                        });
                      }
                    }}
                  >
                    <Icon
                      size="200"
                      src={isInCurrentRoomCall ? Icons.PhoneDown : Icons.Phone}
                      filled={activeCallParticipants.length > 0}
                    />
                  </IconButton>
                )}
              </TooltipProvider>

              {/* Pinned Messages PopOut */}
              <PopOut
                anchor={pinAnchor}
                position="Bottom"
                align="End"
                onClick={() => setPinAnchor(undefined)}
                content={
                  <Menu
                    onClick={(e: any) => e.stopPropagation()}
                    style={{ width: toRem(320), padding: config.space.S200 }}
                  >
                    <Box direction="Column" gap="200">
                      <Box alignItems="Center" justifyContent="SpaceBetween">
                        <Text size="L400">Pinned Messages ({pinnedEvents.length})</Text>
                        <IconButton
                          size="300"
                          radii="300"
                          variant="Surface"
                          aria-label="Close Pinned Messages"
                          onClick={() => setPinAnchor(undefined)}
                        >
                          <Icon size="50" src={Icons.Cross} />
                        </IconButton>
                      </Box>
                      <Line variant="Surface" size="300" />
                      {pinnedEvents.length === 0 ? (
                        <Text size="T200" priority="300">
                          No pinned messages in #{currentRoom.name}.
                        </Text>
                      ) : (
                        pinnedEvents.map((pev) => {
                          const dec = decryptedMap[pev.eventId];
                          const sender = userMap.get(pev.senderId);
                          return (
                            <SequenceCard
                              key={pev.eventId}
                              variant="SurfaceVariant"
                              direction="Column"
                              gap="100"
                              style={{ padding: config.space.S200, cursor: 'pointer' }}
                              onClick={() => {
                                jumpToEvent(pev.eventId);
                                setPinAnchor(undefined);
                              }}
                            >
                              <Text size="T200">
                                <b>{sender?.displayName || pev.senderId}</b> ·{' '}
                                {timeHourMinute(pev.timestamp)}
                              </Text>
                              <Text size="T200" priority="300" truncate>
                                {dec?.plaintext || pev.plaintextFallback}
                              </Text>
                            </SequenceCard>
                          );
                        })
                      )}
                    </Box>
                  </Menu>
                }
              >
                <TooltipProvider
                  position="Bottom"
                  tooltip={
                    <Tooltip>
                      <Text>Pinned Messages ({pinnedEvents.length})</Text>
                    </Tooltip>
                  }
                >
                  {(triggerRef) => (
                    <IconButton
                      ref={triggerRef}
                      size="300"
                      radii="300"
                      variant="Surface"
                      aria-label="Pinned Messages"
                      aria-pressed={!!pinAnchor}
                      onClick={(e: any) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setEmojiAnchor(undefined);
                        setMenuAnchor(undefined);
                        setPollAnchor(undefined);
                        setPinAnchor((cur) => (cur ? undefined : rect));
                      }}
                    >
                      <Icon size="200" src={Icons.Pin} filled={pinnedEvents.length > 0} />
                    </IconButton>
                  )}
                </TooltipProvider>
              </PopOut>

              {/* Toggle Members Drawer */}
              <TooltipProvider
                position="Bottom"
                tooltip={
                  <Tooltip>
                    <Text>{showMembersDrawer ? 'Hide Member List' : 'Show Member List'}</Text>
                  </Tooltip>
                }
              >
                {(triggerRef) => (
                  <IconButton
                    ref={triggerRef}
                    size="300"
                    radii="300"
                    variant="Surface"
                    aria-pressed={showMembersDrawer}
                    aria-label="Toggle Members Drawer"
                    onClick={() => setShowMembersDrawer((v) => !v)}
                  >
                    <Icon size="200" src={Icons.User} filled={showMembersDrawer} />
                  </IconButton>
                )}
              </TooltipProvider>

              {/* Inline Search Pill */}
              <style>{`
                @media (max-width: 768px) {
                  .tizi-desktop-search-pill {
                    display: none !important;
                  }
                }
              `}</style>
              <div
                className="tizi-desktop-search-pill"
                role="button"
                tabIndex={0}
                aria-label="Search Messages"
                onClick={() => setActiveTab('search')}
                onKeyDown={(e: any) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveTab('search');
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '7px 16px',
                  borderRadius: '999px',
                  backgroundColor: '#262934',
                  border: '1px solid rgba(255,255,255,0.04)',
                  color: '#9CA3AF',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  minWidth: '198px',
                }}
              >
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Search messages...
                </span>
              </div>

              {/* Room Options Menu */}
              <PopOut
                anchor={menuAnchor}
                position="Bottom"
                align="End"
                onClick={() => setMenuAnchor(undefined)}
                content={
                  <Menu
                    onClick={(e: any) => e.stopPropagation()}
                    style={{ width: toRem(230), padding: config.space.S100 }}
                  >
                    <Box direction="Column" gap="100">
                      <MenuItem
                        size="300"
                        radii="300"
                        before={<Icon size="100" src={Icons.Setting} />}
                        onClick={() => {
                          setIsRoomSettingsOpen(true);
                          setMenuAnchor(undefined);
                        }}
                      >
                        <Text size="T300">Channel Settings</Text>
                      </MenuItem>
                      <MenuItem
                        size="300"
                        radii="300"
                        before={
                          <Icon
                            size="100"
                            src={Icons.Star}
                            filled={Boolean(currentRoom.isFavorite)}
                          />
                        }
                        onClick={() => {
                          toggleFavoriteRoom(currentRoom.roomId);
                          setMenuAnchor(undefined);
                        }}
                      >
                        <Text size="T300">
                          {currentRoom.isFavorite ? 'Remove from Favourites' : 'Add to Favourites'}
                        </Text>
                      </MenuItem>
                      <MenuItem
                        size="300"
                        radii="300"
                        before={<Icon size="100" src={Icons.Category} />}
                        onClick={() => {
                          setMessageLayout(
                            messageLayout === 'modern'
                              ? 'compact'
                              : messageLayout === 'compact'
                              ? 'bubble'
                              : 'modern'
                          );
                          setMenuAnchor(undefined);
                        }}
                      >
                        <Text size="T300">Layout: {messageLayout}</Text>
                      </MenuItem>
                      <MenuItem
                        size="300"
                        radii="300"
                        before={<Icon size="100" src={Icons.Search} />}
                        onClick={() => {
                          setIsQuickSwitcherOpen(true);
                          setMenuAnchor(undefined);
                        }}
                      >
                        <Text size="T300">Quick Switcher (Ctrl+K)</Text>
                      </MenuItem>
                    </Box>
                  </Menu>
                }
              >
                <IconButton
                  size="300"
                  radii="300"
                  variant="Surface"
                  aria-label="Channel Options"
                  aria-pressed={!!menuAnchor}
                  onClick={(e: any) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setPinAnchor(undefined);
                    setEmojiAnchor(undefined);
                    setPollAnchor(undefined);
                    setMenuAnchor((cur) => (cur ? undefined : rect));
                  }}
                >
                  <Icon size="200" src={Icons.VerticalDots} />
                </IconButton>
              </PopOut>
            </Box>
          </Box>
        </PageHeader>

        {/* Element X PinnedMessageBanner */}
        {pinnedEvents.length > 0 && (() => {
          const safeIdx = pinnedBannerIndex % pinnedEvents.length;
          const activePin = pinnedEvents[safeIdx];
          const pinSender = userMap.get(activePin.senderId);
          const pinDec = decryptedMap[activePin.eventId];
          return (
            <Box
              alignItems="Center"
              justifyContent="SpaceBetween"
              gap="200"
              style={{
                padding: '6px 16px',
                backgroundColor: color.SurfaceVariant.Container,
                borderBottom: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
                flexShrink: 0,
              }}
            >
              <Box
                grow="Yes"
                alignItems="Center"
                gap="200"
                style={{ minWidth: 0, cursor: 'pointer' }}
                onClick={() => {
                  jumpToEvent(activePin.eventId);
                  setPinnedBannerIndex((i) => (i + 1) % pinnedEvents.length);
                }}
              >
                <Icon size="100" src={Icons.Pin} filled style={{ color: 'var(--tizi-accent)', flexShrink: 0 }} />
                {pinnedEvents.length > 1 && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                      flexShrink: 0,
                    }}
                  >
                    {pinnedEvents.slice(0, 4).map((p, idx) => (
                      <span
                        key={p.eventId}
                        style={{
                          width: '3px',
                          height: '6px',
                          borderRadius: '2px',
                          backgroundColor:
                            idx === safeIdx ? 'var(--tizi-accent)' : color.Surface.ContainerLine,
                        }}
                      />
                    ))}
                  </div>
                )}
                <Box direction="Column" style={{ minWidth: 0 }}>
                  <Text size="T200" style={{ fontSize: '11px', fontWeight: 600, color: 'var(--tizi-accent)' }}>
                    Pinned Message {pinnedEvents.length > 1 ? `#${safeIdx + 1} of ${pinnedEvents.length}` : ''}
                  </Text>
                  <Text size="T200" truncate priority="300">
                    <b>{pinSender?.displayName || activePin.senderId}:</b>{' '}
                    {pinDec?.plaintext || activePin.plaintextFallback}
                  </Text>
                </Box>
              </Box>
              <Button
                type="button"
                size="300"
                variant="Secondary"
                fill="Soft"
                radii="300"
                onClick={() => setShowMembersDrawer(true)}
              >
                <Text size="B300">View all ({pinnedEvents.length})</Text>
              </Button>
            </Box>
          );
        })()}

        {/* Live Voice / Video / Screen-Share Call Stage */}
        {activeCallParticipants.length > 0 && currentUser && (
          <RoomCallStageBar
            roomId={currentRoom.roomId}
            roomName={currentRoom.name}
            participants={activeCallParticipants}
            currentUser={currentUser}
            users={users}
            onUpdateState={(opts) => joinOrUpdateRoomCall(currentRoom.roomId, opts)}
            onLeave={() => leaveRoomCall(currentRoom.roomId)}
            sendWebRtcSignal={sendWebRtcSignal}
            subscribeWebRtcSignals={subscribeWebRtcSignals}
          />
        )}

        {/* Room Topic Modal */}
        {viewTopic && (
          <Overlay open backdrop={<OverlayBackdrop onClick={() => setViewTopic(false)} />}>
            <OverlayCenter>
              <Modal variant="Surface" size="300">
                <RoomTopicViewer
                  name={currentRoom.name}
                  topic={currentRoom.topic}
                  requestClose={() => setViewTopic(false)}
                />
              </Modal>
            </OverlayCenter>
          </Overlay>
        )}

        {/* Room Timeline Viewport */}
        <Box
          grow="Yes"
          direction="Column"
          style={{
            position: 'relative',
            minHeight: 0,
            backgroundColor: '#15171F',
            backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.035) 1px, transparent 0)',
            backgroundSize: '22px 22px',
            color: 'var(--tizi-text-primary)',
          }}
        >
          <Scroll variant="Surface" size="300" visibility="Hover" hideTrack>
            <Box
              direction="Column"
              justifyContent={roomEvents.length === 0 ? 'Center' : 'End'}
              style={{
                minHeight: '100%',
                padding: isMobile
                  ? `${config.space.S300} 10px ${config.space.S200}`
                  : `${config.space.S400} ${config.space.S400} ${config.space.S200}`,
              }}
            >
              {/* Custom Uploaded Room Banner Image Only */}
              {currentRoom.bannerUrl && (
                <Box
                  direction="Column"
                  justifyContent="End"
                  style={{
                    height: toRem(128),
                    marginBottom: config.space.S300,
                    padding: config.space.S400,
                    borderRadius: config.radii.R400,
                    background: `linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.75) 100%), url(${currentRoom.bannerUrl}) center/cover no-repeat`,
                    border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
                  }}
                >
                  <Text size="H3" style={{ color: '#FFFFFF' }}>
                    #{currentRoom.name}
                  </Text>
                </Box>
              )}

              {/* First Watch: Centered Telegram / Signal Welcome Card when channel has no messages yet */}
              {roomEvents.length === 0 ? (
                <div
                  data-testid="empty-channel-welcome-card"
                  style={{
                    width: '100%',
                    maxWidth: '460px',
                    margin: '24px auto',
                    padding: isMobile ? '22px 18px' : '28px 26px',
                    borderRadius: '20px',
                    backgroundColor: '#1E212B',
                    border: '1px solid rgba(255,255,255,0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: '14px',
                  }}
                >
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: '20px',
                      backgroundColor: 'var(--tizi-accent-soft)',
                      border: '1px solid rgba(114, 137, 218, 0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--tizi-accent)',
                      overflow: 'hidden',
                    }}
                  >
                    {currentRoom.avatarUrl ? (
                      <img
                        src={currentRoom.avatarUrl}
                        alt={currentRoom.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : currentRoom.isDirect ? (
                      <span style={{ fontWeight: 800, fontSize: '20px' }}>
                        {nameInitials(currentRoom.name)}
                      </span>
                    ) : (
                      <Icon size="500" src={Icons.Hash} />
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <h2
                      style={{
                        margin: 0,
                        color: '#FFFFFF',
                        fontWeight: 800,
                        fontSize: '21px',
                        letterSpacing: '-0.02em',
                      }}
                    >
                      {currentRoom.isDirect
                        ? currentRoom.name
                        : `Welcome to #${currentRoom.name}`}
                    </h2>
                    <p
                      style={{
                        margin: 0,
                        color: '#A1A7B5',
                        fontSize: '13.5px',
                        lineHeight: 1.5,
                      }}
                    >
                      {currentRoom.topic ||
                        `Start the conversation in ${
                          currentRoom.isDirect ? currentRoom.name : `#${currentRoom.name}`
                        }. Use the + button below for polls, files, stickers, GIFs, mentions, or voice notes.`}
                    </p>
                  </div>

                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      padding: '6px 12px',
                      borderRadius: '10px',
                      backgroundColor: 'rgba(114, 137, 218, 0.12)',
                      color: '#B8C5F2',
                      fontSize: '12px',
                      fontWeight: 600,
                    }}
                  >
                    <Icon size="50" src={Icons.ShieldLock} />
                    <span>End-to-end encrypted with AES-256-GCM</span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: '8px',
                      width: '100%',
                      marginTop: '4px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '7px',
                        height: '38px',
                        padding: '0 12px',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.08)',
                        backgroundColor: '#262A36',
                        color: '#F3F4F6',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Icon size="100" src={Icons.File} />
                      <span>Attach File</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const rect = plusBtnRef.current?.getBoundingClientRect();
                        if (rect) {
                          setAttachMenuAnchor(undefined);
                          setEmojiAnchor(undefined);
                          setPollAnchor(rect);
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '7px',
                        height: '38px',
                        padding: '0 12px',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.08)',
                        backgroundColor: '#262A36',
                        color: '#F3F4F6',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Icon size="100" src={Icons.Sort} />
                      <span>Create Poll</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        joinOrUpdateRoomCall(currentRoom.roomId, {
                          muted: false,
                          deafened: false,
                          cameraOn: false,
                          screenSharing: false,
                        })
                      }
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '7px',
                        height: '38px',
                        padding: '0 12px',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.08)',
                        backgroundColor: '#262A36',
                        color: '#F3F4F6',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Icon size="100" src={Icons.Phone} />
                      <span>Voice Call</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsRoomSettingsOpen(true)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '7px',
                        height: '38px',
                        padding: '0 12px',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.08)',
                        backgroundColor: '#262A36',
                        color: '#F3F4F6',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Icon size="100" src={Icons.Setting} />
                      <span>Settings</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Compact Top-of-History Header when messages exist */}
                  <Box
                    direction="Column"
                    gap="200"
                    style={{
                      padding: `${config.space.S300} 0 ${config.space.S300}`,
                    }}
                  >
                    <Box alignItems="Center" gap="300">
                      <div
                        style={{
                          width: 52,
                          height: 52,
                          borderRadius: '16px',
                          backgroundColor: 'var(--tizi-accent-soft)',
                          border: '1px solid var(--tizi-border-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--tizi-accent)',
                          flexShrink: 0,
                          overflow: 'hidden',
                        }}
                      >
                        {currentRoom.avatarUrl ? (
                          <img
                            src={currentRoom.avatarUrl}
                            alt={currentRoom.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : currentRoom.isDirect ? (
                          <span style={{ fontWeight: 800, fontSize: '18px' }}>
                            {nameInitials(currentRoom.name)}
                          </span>
                        ) : (
                          <Icon size="400" src={Icons.Hash} />
                        )}
                      </div>

                      <Box direction="Column" gap="100" style={{ minWidth: 0 }}>
                        <Text
                          size="H3"
                          style={{
                            color: 'var(--tizi-text-primary)',
                            fontWeight: 800,
                            fontSize: '20px',
                            letterSpacing: '-0.02em',
                          }}
                        >
                          {currentRoom.isDirect
                            ? currentRoom.name
                            : `Welcome to #${currentRoom.name}`}
                        </Text>
                        <Text
                          size="T300"
                          style={{ color: 'var(--tizi-text-muted)', fontSize: '13px' }}
                        >
                          {currentRoom.topic ||
                            `This is the start of the ${
                              currentRoom.isDirect ? currentRoom.name : `#${currentRoom.name}`
                            } channel.`}
                          {historySyncStatus ? ` · ${historySyncStatus}` : ''}
                        </Text>
                      </Box>
                    </Box>

                    <Box alignItems="Center" wrap="Wrap" gap="200">
                      <button
                        type="button"
                        onClick={() => setIsRoomSettingsOpen(true)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '5px 10px',
                          borderRadius: '7px',
                          border: '1px solid var(--tizi-border-subtle)',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          color: 'var(--tizi-text-secondary)',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <Icon size="50" src={Icons.Setting} />
                        <span>Edit Channel</span>
                      </button>

                      {!showMembersDrawer && (
                        <button
                          type="button"
                          onClick={() => setShowMembersDrawer(true)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '5px 10px',
                            borderRadius: '7px',
                            border: '1px solid var(--tizi-border-subtle)',
                            backgroundColor: 'var(--tizi-bg-elevated)',
                            color: 'var(--tizi-text-secondary)',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          <Icon size="50" src={Icons.User} />
                          <span>Members ({users.length})</span>
                        </button>
                      )}

                      <button
                        type="button"
                        data-testid="load-older-messages-btn"
                        disabled={loadingOlderHistory}
                        onClick={async () => {
                          if (!currentRoom) return;
                          setLoadingOlderHistory(true);
                          try {
                            const { loadedCount } = await loadOlderRoomMessages(currentRoom.roomId);
                            setHistorySyncStatus(
                              loadedCount > 0
                                ? `Loaded ${loadedCount} older messages`
                                : 'Start of history'
                            );
                          } finally {
                            setLoadingOlderHistory(false);
                          }
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: '7px',
                          border: '1px solid transparent',
                          backgroundColor: 'transparent',
                          color: 'var(--tizi-text-muted)',
                          fontSize: '12px',
                          fontWeight: 500,
                          cursor: loadingOlderHistory ? 'wait' : 'pointer',
                        }}
                      >
                        <span>
                          {loadingOlderHistory
                            ? 'Loading...'
                            : roomHasMoreHistory[currentRoom.roomId]
                            ? 'Load older messages'
                            : 'History synced'}
                        </span>
                      </button>
                    </Box>
                  </Box>

                  <Line variant="Surface" size="300" />

                  {/* Messages List */}
                  <Box
                    direction="Column"
                    gap="100"
                    style={{ paddingTop: config.space.S300, paddingBottom: config.space.S200 }}
                  >
                    {roomEvents.map((ev, index) => renderMessageItem(ev, index))}
                  </Box>
                </>
              )}

              <div ref={scrollBottomRef} />
            </Box>
          </Scroll>
        </Box>

        {/* Clean Telegram / Signal Chat Composer */}
        <div
          style={{
            padding: isMobile ? '4px 10px 10px 10px' : '0 16px 16px 16px',
            flexShrink: 0,
            backgroundColor: 'var(--tizi-bg-canvas)',
          }}
        >
          {/* Typing Indicator Pill above Chatbar */}
          {typingUserNames.length > 0 && (
            <Box
              alignItems="Center"
              gap="200"
              style={{ padding: '0 8px 6px 8px' }}
            >
              <TypingIndicator size="300" />
              <Text size="T200" priority="300">
                <b>{typingUserNames.join(', ')}</b>{' '}
                {typingUserNames.length === 1 ? 'is' : 'are'} typing...
              </Text>
            </Box>
          )}

          {/* Stoat-Style Slash Command & @Mention Autocomplete Popover */}
          {(slashSuggestions.length > 0 || mentionSuggestions.length > 0) && (
            <div
              data-testid="mention-autocomplete-popover"
              style={{
                marginBottom: '8px',
                padding: '8px',
                borderRadius: '12px',
                backgroundColor: 'var(--tizi-bg-popover)',
                border: '1px solid var(--tizi-border-strong)',
                boxShadow: 'var(--tizi-shadow-float)',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '2px 8px 4px',
                }}
              >
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: 'var(--tizi-text-muted)',
                  }}
                >
                  {slashSuggestions.length > 0 ? 'Slash Commands' : 'Members Matching @Mention'}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--tizi-text-muted)' }}>
                  ↑↓ to navigate · Enter or Tab to tag
                </span>
              </div>

              {slashSuggestions.length > 0 && (
                <Box wrap="Wrap" gap="100" style={{ padding: '0 4px' }}>
                  {slashSuggestions.map((s) => (
                    <Chip
                      key={s.cmd}
                      type="button"
                      size="400"
                      radii="300"
                      variant="SurfaceVariant"
                      onClick={() => {
                        if (s.cmd === '/spoiler ') {
                          setComposerText('||spoiler||');
                        } else {
                          setComposerText(s.cmd);
                        }
                        messageInputRef.current?.focus();
                      }}
                    >
                      <Text size="T200">
                        <b>{s.cmd.trim()}</b> · {s.desc}
                      </Text>
                    </Chip>
                  ))}
                </Box>
              )}

              {mentionSuggestions.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {mentionSuggestions.map((u, idx) => {
                    const isSelected = idx === selectedMentionIdx;
                    const presenceColor =
                      u.presence === 'idle'
                        ? '#F59E0B'
                        : u.presence === 'dnd'
                          ? '#EF4444'
                          : u.presence === 'offline'
                            ? '#64748B'
                            : '#10B981';
                    return (
                      <button
                        key={u.userId}
                        type="button"
                        data-testid={`mention-option-${u.username}`}
                        onMouseEnter={() => setSelectedMentionIdx(idx)}
                        onClick={() => applyMentionSuggestion(u.username)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          width: '100%',
                          padding: '7px 10px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: isSelected
                            ? 'var(--tizi-accent-soft)'
                            : 'transparent',
                          color: 'var(--tizi-text-primary)',
                          cursor: 'pointer',
                          textAlign: 'left',
                          transition: 'background-color 100ms ease',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                          <div style={{ position: 'relative', width: 28, height: 28, flexShrink: 0 }}>
                            <div
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: '50%',
                                overflow: 'hidden',
                                backgroundColor: u.avatarColor || 'var(--tizi-accent)',
                                color: '#FFFFFF',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '11px',
                              }}
                            >
                              {u.avatarUrl ? (
                                <img
                                  src={u.avatarUrl}
                                  alt={u.displayName}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              ) : (
                                nameInitials(u.displayName, 2)
                              )}
                            </div>
                            <span
                              style={{
                                position: 'absolute',
                                right: -1,
                                bottom: -1,
                                width: 9,
                                height: 9,
                                borderRadius: '50%',
                                backgroundColor: presenceColor,
                                border: '2px solid var(--tizi-bg-popover)',
                              }}
                            />
                          </div>
                          <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--tizi-text-primary)' }}>
                            {u.displayName}
                          </span>
                          <span style={{ fontSize: '12px', color: 'var(--tizi-text-muted)', fontFamily: 'monospace' }}>
                            @{u.username}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          {u.powerLevel >= 100 ? (
                            <span
                              style={{
                                padding: '2px 7px',
                                borderRadius: '5px',
                                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                                color: '#F59E0B',
                                fontSize: '10.5px',
                                fontWeight: 700,
                              }}
                            >
                              Owner
                            </span>
                          ) : u.powerLevel >= 50 ? (
                            <span
                              style={{
                                padding: '2px 7px',
                                borderRadius: '5px',
                                backgroundColor: 'rgba(99, 102, 241, 0.14)',
                                color: '#818CF8',
                                fontSize: '10.5px',
                                fontWeight: 700,
                              }}
                            >
                              Moderator
                            </span>
                          ) : (
                            <span style={{ fontSize: '11px', color: 'var(--tizi-text-muted)' }}>
                              Member
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Hidden File Inputs */}
          <input
            ref={fileInputRef}
            type="file"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <input
            ref={stickerFileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            style={{ display: 'none' }}
            onChange={handleStickerFileUpload}
          />
          <input
            ref={gifFileInputRef}
            type="file"
            accept="image/gif,image/webp,image/*"
            style={{ display: 'none' }}
            onChange={handleGifFileUpload}
          />

          {/* Restricted Channel Notice (only shown when current user lacks permission to post) */}
          {(currentRoom.minSendPowerLevel || 0) > (currentUser?.powerLevel ?? 0) && (
            <Box
              alignItems="Center"
              justifyContent="SpaceBetween"
              gap="200"
              style={{
                marginBottom: '6px',
                padding: '6px 12px',
                borderRadius: '8px',
                backgroundColor: 'var(--tizi-bg-elevated)',
                border: '1px solid var(--tizi-border-subtle)',
                fontSize: '11.5px',
                color: 'var(--tizi-text-muted)',
              }}
            >
              <Box alignItems="Center" gap="100">
                <Icon size="50" src={Icons.Lock} />
                <span>
                  Read-only channel (Power Level {currentRoom.minSendPowerLevel} required to post)
                </span>
              </Box>
            </Box>
          )}

          {/* Elevated Telegram / Signal Rounded Composer Bar */}
          <div
            className="tizi-composer-shell"
            style={{
              borderRadius: replyingToEvent || editingEvent || showToolbar ? '18px' : '26px',
              backgroundColor: '#1E212B',
              border: `1px solid ${
                isComposerFocused
                  ? 'rgba(114, 137, 218, 0.55)'
                  : 'rgba(255,255,255,0.09)'
              }`,
              boxShadow: isComposerFocused
                ? '0 6px 24px rgba(0, 0, 0, 0.34)'
                : '0 4px 18px rgba(0, 0, 0, 0.24)',
              transition: 'border-color 140ms ease, background-color 180ms ease, box-shadow 140ms ease',
              overflow: 'hidden',
            }}
          >
            {/* Reply / Edit Context Banner */}
            {(replyingToEvent || editingEvent) && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '6px 12px',
                  backgroundColor: 'var(--tizi-bg-elevated)',
                  borderBottom: '1px solid var(--tizi-border-subtle)',
                }}
              >
                <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                  <Icon
                    size="100"
                    src={editingEvent ? Icons.Pencil : Icons.ReplyArrow}
                    style={{ color: 'var(--tizi-accent)' }}
                  />
                  <Text size="T200" truncate style={{ color: 'var(--tizi-text-primary)' }}>
                    {editingEvent ? (
                      <>
                        <b>Editing message:</b> {editingEvent.text}
                      </>
                    ) : (
                      <>
                        <b>
                          Replying to{' '}
                          {userMap.get(replyingToEvent!.senderId)?.displayName ||
                            replyingToEvent!.senderId}
                          :
                        </b>{' '}
                        {decryptedMap[replyingToEvent!.eventId]?.plaintext ||
                          replyingToEvent!.plaintextFallback}
                      </>
                    )}
                  </Text>
                </Box>
                <button
                  type="button"
                  aria-label="Cancel reply or edit"
                  onClick={() => {
                    setReplyingToEvent(null);
                    setEditingEvent(null);
                    setComposerText('');
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--tizi-text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '4px',
                  }}
                >
                  <Icon size="50" src={Icons.Cross} />
                </button>
              </div>
            )}

            {/* Optional Markdown Formatting Toolbar */}
            {showToolbar && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '6px 12px',
                  backgroundColor: 'var(--tizi-bg-elevated)',
                  borderBottom: '1px solid var(--tizi-border-subtle)',
                }}
              >
                <Box alignItems="Center" gap="100" wrap="Wrap">
                  {[
                    { label: 'Bold', icon: Icons.Bold, fn: () => insertFormatting('**') },
                    { label: 'Italic', icon: Icons.Italic, fn: () => insertFormatting('*') },
                    { label: 'Underline', icon: Icons.Underline, fn: () => insertFormatting('__') },
                    { label: 'Strikethrough', icon: Icons.Strike, fn: () => insertFormatting('~~') },
                    { label: 'Spoiler', icon: Icons.EyeBlind, fn: () => insertFormatting('||') },
                    { label: 'Inline Code', icon: Icons.Code, fn: () => insertFormatting('`') },
                    {
                      label: 'Code Block',
                      icon: Icons.BlockCode,
                      fn: () => insertFormatting('```\n', '\n```'),
                    },
                    {
                      label: 'Blockquote',
                      icon: Icons.BlockQuote,
                      fn: () => insertFormatting('> ', ''),
                    },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      aria-label={btn.label}
                      onClick={btn.fn}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: 'var(--tizi-bg-chip)',
                        color: 'var(--tizi-text-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size="100" src={btn.icon} />
                    </button>
                  ))}
                </Box>
                <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '11px' }}>
                  Press Up Arrow when empty to edit last message
                </Text>
              </div>
            )}

            {voicePermissionError && (
              <div
                data-testid="voice-permission-error-banner"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '10px 14px',
                  borderBottom: '1px solid rgba(245, 158, 11, 0.35)',
                  backgroundColor: 'rgba(245, 158, 11, 0.12)',
                  color: 'var(--tizi-text-primary)',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 260px' }}>
                  <Icon size="100" src={Icons.Warning} style={{ color: '#F59E0B', flexShrink: 0 }} />
                  <span style={{ fontSize: '12px', fontWeight: 600, lineHeight: 1.35 }}>
                    {voicePermissionError}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    style={{
                      height: '28px',
                      padding: '0 12px',
                      borderRadius: '7px',
                      border: 'none',
                      backgroundColor: 'var(--tizi-accent)',
                      color: '#FFFFFF',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Request Microphone Permission
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoicePermissionError(null)}
                    style={{
                      height: '28px',
                      padding: '0 10px',
                      borderRadius: '7px',
                      border: '1px solid var(--tizi-border-subtle)',
                      backgroundColor: 'var(--tizi-bg-sidebar)',
                      color: 'var(--tizi-text-secondary)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ margin: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  minHeight: '46px',
                  padding: '4px 12px',
                  width: '100%',
                }}
              >
                {/* Left Unified "+" Attachment & Tools Menu + Always-Mounted Poll Creator */}
                <Box alignItems="Center" gap="100" shrink="No">
                  <PopOut
                    anchor={pollAnchor}
                    position="Top"
                    align="Start"
                    onClick={() => setPollAnchor(undefined)}
                    content={
                      <Menu
                        onClick={(e: any) => e.stopPropagation()}
                        style={{
                          width: toRem(340),
                          maxWidth: '92vw',
                          padding: config.space.S300,
                        }}
                      >
                        <Box direction="Column" gap="200">
                          <Box alignItems="Center" justifyContent="SpaceBetween">
                            <Text size="H6">Create a Poll</Text>
                            <IconButton
                              type="button"
                              size="400"
                              radii="300"
                              variant="Surface"
                              aria-label="Close Poll Creator"
                              onClick={() => setPollAnchor(undefined)}
                            >
                              <Icon size="50" src={Icons.Cross} />
                            </IconButton>
                          </Box>
                          <Line variant="Surface" size="300" />
                          <Box direction="Column" gap="100">
                            <Text size="L400">Question</Text>
                            <Input
                              value={pollQuestion}
                              onChange={(e: any) => setPollQuestion(e.target.value)}
                              placeholder="Ask a question..."
                              variant="SurfaceVariant"
                              size="300"
                              radii="300"
                            />
                          </Box>
                          <Box direction="Column" gap="100">
                            <Text size="L400">Options</Text>
                            {pollOptions.map((opt, idx) => (
                              <Box key={idx} alignItems="Center" gap="100">
                                <Box grow="Yes" direction="Column">
                                  <Input
                                    value={opt}
                                    onChange={(e: any) => {
                                      const next = [...pollOptions];
                                      next[idx] = e.target.value;
                                      setPollOptions(next);
                                    }}
                                    placeholder={`Option ${idx + 1}`}
                                    variant="SurfaceVariant"
                                    size="300"
                                    radii="300"
                                  />
                                </Box>
                                {pollOptions.length > 2 && (
                                  <IconButton
                                    type="button"
                                    size="300"
                                    radii="300"
                                    variant="Surface"
                                    aria-label={`Remove option ${idx + 1}`}
                                    onClick={() =>
                                      setPollOptions(pollOptions.filter((_, i) => i !== idx))
                                    }
                                  >
                                    <Icon size="50" src={Icons.Cross} />
                                  </IconButton>
                                )}
                              </Box>
                            ))}
                            {pollOptions.length < 6 && (
                              <Button
                                type="button"
                                size="300"
                                variant="Secondary"
                                fill="Soft"
                                radii="300"
                                before={<Icon size="50" src={Icons.Plus} />}
                                onClick={() => setPollOptions([...pollOptions, ''])}
                              >
                                <Text size="B300">Add Option</Text>
                              </Button>
                            )}
                          </Box>
                          <Button
                            type="button"
                            size="300"
                            variant="Primary"
                            radii="300"
                            disabled={
                              !pollQuestion.trim() ||
                              pollOptions.filter((o) => o.trim()).length < 2
                            }
                            onClick={handleCreatePollSubmit}
                          >
                            <Text size="B300">Publish Poll</Text>
                          </Button>
                        </Box>
                      </Menu>
                    }
                  >
                    <PopOut
                      anchor={attachMenuAnchor}
                      position="Top"
                      align="Start"
                      onClick={() => setAttachMenuAnchor(undefined)}
                      content={
                        <Menu
                          data-testid="composer-plus-menu"
                          onClick={(e: any) => e.stopPropagation()}
                          style={{
                            width: toRem(264),
                            maxWidth: '90vw',
                            padding: '8px',
                            borderRadius: '14px',
                            backgroundColor: '#1E212B',
                            border: '1px solid rgba(255,255,255,0.10)',
                            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.45)',
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            {[
                              {
                                id: 'upload',
                                label: 'Photo, Video or File',
                                subtitle: 'Upload & encrypt media',
                                accent: '#7289DA',
                                iconNode: <Icon size="100" src={Icons.File} />,
                                action: () => {
                                  setAttachMenuAnchor(undefined);
                                  fileInputRef.current?.click();
                                },
                              },
                              {
                                id: 'poll',
                                label: 'Create Poll',
                                subtitle: 'Ask channel to vote',
                                accent: '#22C55E',
                                iconNode: <Icon size="100" src={Icons.Sort} />,
                                action: () => {
                                  setAttachMenuAnchor(undefined);
                                  const rect = plusBtnRef.current?.getBoundingClientRect();
                                  if (rect) {
                                    setEmojiAnchor(undefined);
                                    setPinAnchor(undefined);
                                    setMenuAnchor(undefined);
                                    setPollAnchor(rect);
                                  }
                                },
                              },
                              {
                                id: 'mention',
                                label: 'Mention Member (@)',
                                subtitle: 'Tag someone in channel',
                                accent: '#A855F7',
                                iconNode: (
                                  <span style={{ fontWeight: 800, fontSize: '14px' }}>@</span>
                                ),
                                action: () => {
                                  setAttachMenuAnchor(undefined);
                                  setComposerText((prev) => {
                                    if (prev.endsWith('@')) return prev;
                                    const needsSpace = prev.length > 0 && !prev.endsWith(' ');
                                    return `${prev}${needsSpace ? ' ' : ''}@`;
                                  });
                                  setTimeout(() => messageInputRef.current?.focus(), 0);
                                },
                              },
                              {
                                id: 'formatting',
                                label: showToolbar ? 'Hide Formatting (Aa)' : 'Text Formatting (Aa)',
                                subtitle: 'Bold, code, spoiler bar',
                                accent: '#F59E0B',
                                iconNode: <Icon size="100" src={Icons.Alphabet} />,
                                action: () => {
                                  setAttachMenuAnchor(undefined);
                                  setShowToolbar((v) => !v);
                                },
                              },
                              {
                                id: 'stickers',
                                label: 'Stickers',
                                subtitle: 'Browse sticker packs',
                                accent: '#EC4899',
                                iconNode: <Icon size="100" src={Icons.Photo} />,
                                action: () => {
                                  setAttachMenuAnchor(undefined);
                                  const rect =
                                    emojiBtnRef.current?.getBoundingClientRect() ||
                                    plusBtnRef.current?.getBoundingClientRect();
                                  if (rect) {
                                    setPollAnchor(undefined);
                                    setMediaTab('stickers');
                                    setEmojiAnchor(rect);
                                  }
                                },
                              },
                              {
                                id: 'gifs',
                                label: 'GIFs',
                                subtitle: 'Send animated GIFs',
                                accent: '#38BDF8',
                                iconNode: (
                                  <span style={{ fontWeight: 800, fontSize: '10px' }}>GIF</span>
                                ),
                                action: () => {
                                  setAttachMenuAnchor(undefined);
                                  const rect =
                                    emojiBtnRef.current?.getBoundingClientRect() ||
                                    plusBtnRef.current?.getBoundingClientRect();
                                  if (rect) {
                                    setPollAnchor(undefined);
                                    setMediaTab('gifs');
                                    setEmojiAnchor(rect);
                                  }
                                },
                              },
                              {
                                id: 'voice',
                                label: 'Voice Note',
                                subtitle: 'Record audio message',
                                accent: '#EF4444',
                                iconNode: <Icon size="100" src={Icons.Mic} />,
                                action: () => {
                                  setAttachMenuAnchor(undefined);
                                  startVoiceRecording();
                                },
                              },
                            ].map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                data-testid={`plus-menu-${item.id}`}
                                onClick={item.action}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '10px',
                                  width: '100%',
                                  padding: '8px 10px',
                                  borderRadius: '10px',
                                  border: 'none',
                                  backgroundColor: 'transparent',
                                  color: '#F3F4F6',
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                }}
                              >
                                <span
                                  style={{
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '9px',
                                    backgroundColor: `${item.accent}22`,
                                    color: item.accent,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                  }}
                                >
                                  {item.iconNode}
                                </span>
                                <span
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    minWidth: 0,
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: '13.5px',
                                      fontWeight: 600,
                                      lineHeight: 1.25,
                                    }}
                                  >
                                    {item.label}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '11.5px',
                                      color: '#9CA3AF',
                                      lineHeight: 1.25,
                                    }}
                                  >
                                    {item.subtitle}
                                  </span>
                                </span>
                              </button>
                            ))}
                          </div>
                        </Menu>
                      }
                    >
                      <button
                        type="button"
                        ref={plusBtnRef}
                        data-testid="composer-plus-btn"
                        aria-label="Attachments and Tools"
                        aria-expanded={!!attachMenuAnchor}
                        onClick={(e: any) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setEmojiAnchor(undefined);
                          setPinAnchor(undefined);
                          setMenuAnchor(undefined);
                          setPollAnchor(undefined);
                          setAttachMenuAnchor((cur) => (cur ? undefined : rect));
                        }}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: '50%',
                          border: 'none',
                          backgroundColor: attachMenuAnchor
                            ? 'var(--tizi-accent)'
                            : 'var(--tizi-bg-chip)',
                          color: attachMenuAnchor ? '#FFFFFF' : 'var(--tizi-text-primary)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0,
                          transition: 'transform 160ms ease, background-color 140ms ease',
                          transform: attachMenuAnchor ? 'rotate(45deg)' : 'none',
                        }}
                      >
                        <Icon size="100" src={Icons.Plus} />
                      </button>
                    </PopOut>
                  </PopOut>
                </Box>

                {/* Center Single-Plane Input or Live Voice Recording Bar */}
                {isRecordingVoice ? (
                  <Box
                    grow="Yes"
                    alignItems="Center"
                    justifyContent="SpaceBetween"
                    gap="200"
                    style={{
                      padding: '4px 12px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      border: '1px solid var(--tizi-border-strong)',
                      minWidth: 0,
                    }}
                  >
                    <Box alignItems="Center" gap="200" style={{ minWidth: 0, flex: 1 }}>
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          backgroundColor: voiceMicStatus === 'live' ? '#23A55A' : '#F59E0B',
                          display: 'inline-block',
                          flexShrink: 0,
                        }}
                      />
                      <Text
                        size="T300"
                        style={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
                      >
                        <b>
                          {Math.floor(voiceRecordSeconds / 60)}:
                          {String(voiceRecordSeconds % 60).padStart(2, '0')}
                        </b>{' '}
                        <span style={{ fontSize: '11px', color: 'var(--tizi-text-muted)' }}>
                          {voiceMicStatus === 'live'
                            ? 'Live Mic'
                            : voiceMicStatus === 'connecting'
                            ? 'Connecting Mic...'
                            : 'No Hardware Mic (Synth Note)'}
                        </span>
                      </Text>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '2px',
                          height: '20px',
                          flex: 1,
                          maxWidth: '180px',
                        }}
                      >
                        {liveVoiceWaveform.map((bar, idx) => (
                          <span
                            key={idx}
                            style={{
                              flex: 1,
                              height: `${Math.max(15, bar)}%`,
                              borderRadius: '2px',
                              backgroundColor:
                                voiceMicStatus === 'live'
                                  ? 'var(--tizi-accent)'
                                  : 'var(--tizi-text-muted)',
                              transition: 'height 80ms ease',
                            }}
                          />
                        ))}
                      </div>
                    </Box>
                    <Box alignItems="Center" gap="100" shrink="No">
                      <Button
                        type="button"
                        size="300"
                        variant="Secondary"
                        fill="Soft"
                        radii="300"
                        onClick={cancelVoiceRecording}
                      >
                        <Text size="B300">Cancel</Text>
                      </Button>
                      <Button
                        type="button"
                        size="300"
                        variant="Primary"
                        radii="300"
                        before={<Icon size="50" src={Icons.Send} />}
                        onClick={stopAndSendVoiceRecording}
                      >
                        <Text size="B300">Send Voice</Text>
                      </Button>
                    </Box>
                  </Box>
                ) : (
                  <Box
                    grow="Yes"
                    direction="Column"
                    justifyContent="Center"
                    style={{ minWidth: 0, overflow: 'hidden' }}
                  >
                    {(() => {
                      const requiredPl = currentRoom.minSendPowerLevel || 0;
                      const userPl = currentUser?.powerLevel ?? 0;
                      const blockedByPl = userPl < requiredPl;
                      const blockedByRole = !effectivePermissions.sendMessages;
                      const isSendingBlocked = blockedByPl || blockedByRole;

                      return (
                        <textarea
                          ref={messageInputRef as any}
                          className="tizi-composer-textarea"
                          rows={1}
                          disabled={isSendingBlocked}
                          value={composerText}
                          onFocus={() => setIsComposerFocused(true)}
                          onBlur={() => setIsComposerFocused(false)}
                          onChange={(e: any) => {
                            handleInputChange(e.target.value);
                            e.currentTarget.style.height = '26px';
                            e.currentTarget.style.height = `${Math.min(
                              132,
                              Math.max(26, e.currentTarget.scrollHeight)
                            )}px`;
                          }}
                          onKeyDown={(e: any) => {
                            if (mentionSuggestions.length > 0) {
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setSelectedMentionIdx((prev) => (prev + 1) % mentionSuggestions.length);
                                return;
                              }
                              if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setSelectedMentionIdx(
                                  (prev) => (prev - 1 + mentionSuggestions.length) % mentionSuggestions.length
                                );
                                return;
                              }
                              if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
                                e.preventDefault();
                                const target =
                                  mentionSuggestions[selectedMentionIdx] || mentionSuggestions[0];
                                if (target) {
                                  applyMentionSuggestion(target.username);
                                }
                                return;
                              }
                            }
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSubmit(e as any);
                              if (e.currentTarget) {
                                e.currentTarget.style.height = '26px';
                              }
                              return;
                            }
                            if (e.key === 'ArrowUp' && !composerText.trim() && currentUser) {
                              const ownEvents = roomEvents.filter(
                                (ev) => ev.senderId === currentUser.userId && !ev.redacted
                              );
                              const lastOwn = ownEvents[ownEvents.length - 1];
                              if (lastOwn) {
                                e.preventDefault();
                                const plain =
                                  decryptedMap[lastOwn.eventId]?.plaintext ||
                                  lastOwn.plaintextFallback ||
                                  '';
                                setEditingEvent({ eventId: lastOwn.eventId, text: plain });
                              }
                            }
                          }}
                          onPaste={async (e) => {
                            if (isSendingBlocked || !effectivePermissions.attachFiles) return;
                            const items = e.clipboardData?.items;
                            if (!items) return;
                            for (let i = 0; i < items.length; i += 1) {
                              const item = items[i];
                              if (item.type.startsWith('image/')) {
                                const pastedFile = item.getAsFile();
                                if (pastedFile) {
                                  e.preventDefault();
                                  await sendMessage(composerText, pastedFile);
                                  setComposerText('');
                                  break;
                                }
                              }
                            }
                          }}
                          placeholder={
                            blockedByPl
                              ? `Channel restricted: Power Level ${requiredPl} required to post`
                              : blockedByRole
                              ? 'Your current role does not allow sending messages'
                              : currentRoom.isDirect
                              ? `Message @${currentRoom.name}`
                              : `Message #${currentRoom.name.replace(/^\//, '')}`
                          }
                          aria-label={`Message #${currentRoom.name}`}
                          style={{
                            width: '100%',
                            height: '26px',
                            minHeight: '26px',
                            maxHeight: '132px',
                            resize: 'none',
                            border: 'none',
                            outline: 'none',
                            boxShadow: 'none',
                            backgroundColor: 'transparent',
                            color: isSendingBlocked
                              ? 'var(--tizi-text-muted)'
                              : 'var(--tizi-text-primary)',
                            fontSize: `${chatFontScale}px`,
                            padding: '2px 4px',
                            lineHeight: '22px',
                            fontFamily: 'inherit',
                            display: 'block',
                            overflowY: 'hidden',
                            scrollbarWidth: 'none',
                            msOverflowStyle: 'none',
                          }}
                        />
                      );
                    })()}
                  </Box>
                )}

                {/* Clean Telegram / Signal Right Action Cluster (Emoji, Mic, Send; all other tools live in + menu) */}
                <Box alignItems="Center" gap="100" shrink="No">
                  {!isRecordingVoice && (!isMobile || !composerText.trim()) && (
                    <TooltipProvider
                      position="Top"
                      tooltip={
                        <Tooltip>
                          <Text>Record Voice Note</Text>
                        </Tooltip>
                      }
                    >
                      {(triggerRef) => (
                        <button
                          type="button"
                          ref={triggerRef}
                          aria-label="Record Voice Message"
                          onClick={startVoiceRecording}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: '50%',
                            border: 'none',
                            backgroundColor: 'transparent',
                            color: 'var(--tizi-text-secondary)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 0,
                          }}
                        >
                          <Icon size="100" src={Icons.Mic} />
                        </button>
                      )}
                    </TooltipProvider>
                  )}

                  {/* Unified Expression Picker PopOut */}
                  <PopOut
                    anchor={emojiAnchor}
                    position="Top"
                    align="End"
                    onClick={() => setEmojiAnchor(undefined)}
                    content={
                      <Menu
                        onClick={(e: any) => e.stopPropagation()}
                        style={{
                          width: toRem(410),
                          maxWidth: '94vw',
                          padding: 0,
                          borderRadius: '12px',
                          overflow: 'hidden',
                          backgroundColor: 'var(--tizi-bg-popover)',
                          border: '1px solid var(--tizi-border-strong)',
                          boxShadow: 'var(--tizi-shadow-float)',
                        }}
                      >
                        <Box direction="Column">
                          {/* Top Tab Header + Search Bar */}
                          <Box
                            direction="Column"
                            gap="200"
                            style={{
                              padding: '12px 14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              borderBottom: '1px solid var(--tizi-border-subtle)',
                            }}
                          >
                            <Box alignItems="Center" justifyContent="SpaceBetween">
                              <Box alignItems="Center" gap="100">
                                {(
                                  [
                                    { id: 'gifs', label: 'GIFs' },
                                    { id: 'stickers', label: 'Stickers' },
                                    { id: 'emojis', label: 'Emoji' },
                                  ] as const
                                ).map((t) => {
                                  const active = mediaTab === t.id;
                                  return (
                                    <button
                                      key={t.id}
                                      type="button"
                                      onClick={() => setMediaTab(t.id)}
                                      style={{
                                        padding: '5px 12px',
                                        borderRadius: '7px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        backgroundColor: active
                                          ? 'var(--tizi-accent)'
                                          : 'transparent',
                                        color: active
                                          ? '#FFFFFF'
                                          : 'var(--tizi-text-secondary)',
                                        fontWeight: 700,
                                        fontSize: '13px',
                                      }}
                                    >
                                      {t.label}
                                    </button>
                                  );
                                })}
                              </Box>

                              <button
                                type="button"
                                aria-label="Close Picker"
                                onClick={() => setEmojiAnchor(undefined)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--tizi-text-muted)',
                                  cursor: 'pointer',
                                  padding: '4px',
                                  display: 'flex',
                                }}
                              >
                                <Icon size="50" src={Icons.Cross} />
                              </button>
                            </Box>

                            {/* Search Bar with Neutral Border */}
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '7px 12px',
                                borderRadius: '8px',
                                backgroundColor: 'var(--tizi-bg-canvas)',
                                border: '1px solid var(--tizi-border-strong)',
                              }}
                            >
                              <Icon
                                size="100"
                                src={Icons.Search}
                                style={{ color: 'var(--tizi-text-muted)' }}
                              />
                              <input
                                value={mediaTab === 'gifs' ? gifSearch : emojiSearch}
                                onChange={(e: any) => {
                                  if (mediaTab === 'gifs') setGifSearch(e.target.value);
                                  else setEmojiSearch(e.target.value);
                                }}
                                placeholder={
                                  mediaTab === 'stickers'
                                    ? 'Find the perfect sticker'
                                    : mediaTab === 'gifs'
                                    ? 'Find the perfect GIF'
                                    : 'Find the perfect emoji'
                                }
                                style={{
                                  flex: 1,
                                  background: 'transparent',
                                  border: 'none',
                                  outline: 'none',
                                  color: 'var(--tizi-text-primary)',
                                  fontSize: '13px',
                                }}
                              />
                            </div>
                          </Box>

                          {/* Middle Body: Left Category Rail + 4-Column Content Grid */}
                          <div
                            style={{
                              display: 'flex',
                              height: toRem(290),
                            }}
                          >
                            {/* Left Vertical Category Rail */}
                            <div
                              style={{
                                width: '48px',
                                backgroundColor: 'var(--tizi-bg-sidebar)',
                                borderRight: '1px solid var(--tizi-border-subtle)',
                                padding: '8px 6px',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                gap: '8px',
                              }}
                            >
                              {[
                                { icon: '🕒', label: 'Recent' },
                                { icon: '🔥', label: 'Popular' },
                                { icon: '🎨', label: 'Custom' },
                                { icon: '🚀', label: 'Workspace' },
                              ].map((cat, idx) => (
                                <div
                                  key={cat.label}
                                  title={cat.label}
                                  style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: idx === 0 ? '10px' : '50%',
                                    backgroundColor:
                                      idx === 0
                                        ? 'var(--tizi-bg-selected)'
                                        : 'var(--tizi-bg-hover)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '16px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  {cat.icon}
                                </div>
                              ))}
                            </div>

                            {/* Right Scrollable Grid */}
                            <div
                              style={{
                                flex: 1,
                                padding: '12px',
                                overflowY: 'auto',
                                backgroundColor: 'var(--tizi-bg-popover)',
                              }}
                            >
                              {/* TAB: STICKERS */}
                              {mediaTab === 'stickers' && (
                                <Box direction="Column" gap="200">
                                  <Box
                                    alignItems="Center"
                                    justifyContent="SpaceBetween"
                                    gap="100"
                                  >
                                    <Text
                                      size="L400"
                                      style={{
                                        color: 'var(--tizi-text-primary)',
                                        fontWeight: 700,
                                      }}
                                    >
                                      Custom Stickers ({stickers.length})
                                    </Text>
                                    <Button
                                      type="button"
                                      size="300"
                                      variant="Primary"
                                      radii="300"
                                      before={<Icon size="50" src={Icons.Plus} />}
                                      onClick={() => stickerFileInputRef.current?.click()}
                                    >
                                      <Text size="B300">Upload Sticker</Text>
                                    </Button>
                                  </Box>

                                  <Input
                                    value={stickerNameInput}
                                    onChange={(e: any) => setStickerNameInput(e.target.value)}
                                    placeholder="Optional name before uploading..."
                                    variant="SurfaceVariant"
                                    size="300"
                                    radii="300"
                                  />

                                  {stickers.length === 0 ? (
                                    <Box
                                      direction="Column"
                                      alignItems="Center"
                                      gap="100"
                                      style={{
                                        padding: '28px 16px',
                                        textAlign: 'center',
                                        borderRadius: '10px',
                                        backgroundColor: 'var(--tizi-bg-elevated)',
                                      }}
                                    >
                                      <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                                        No stickers uploaded yet. Click <b>Upload Sticker</b> to add
                                        PNG, WebP, GIF, or SVG stickers from your device.
                                      </Text>
                                    </Box>
                                  ) : (
                                    <div
                                      style={{
                                        display: 'grid',
                                        gridTemplateColumns: 'repeat(4, 1fr)',
                                        gap: '8px',
                                      }}
                                    >
                                      {stickers.map((stk) => (
                                        <div
                                          key={stk.stickerId}
                                          onMouseEnter={() =>
                                            setHoveredPickerItem({
                                              icon: '🎨',
                                              title: stk.name,
                                              subtitle: `from ${stk.packName || 'Custom Pack'}`,
                                            })
                                          }
                                          onClick={() => {
                                            sendMessage('', undefined, stk);
                                            setEmojiAnchor(undefined);
                                          }}
                                          style={{
                                            position: 'relative',
                                            aspectRatio: '1 / 1',
                                            padding: '6px',
                                            borderRadius: '8px',
                                            cursor: 'pointer',
                                            backgroundColor: 'var(--tizi-bg-elevated)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                          }}
                                        >
                                          <button
                                            type="button"
                                            aria-label={`Delete ${stk.name}`}
                                            onClick={(e: any) => {
                                              e.stopPropagation();
                                              deleteCustomSticker(stk.stickerId);
                                            }}
                                            style={{
                                              position: 'absolute',
                                              top: 2,
                                              right: 2,
                                              width: 18,
                                              height: 18,
                                              borderRadius: '50%',
                                              border: 'none',
                                              backgroundColor: 'rgba(0,0,0,0.65)',
                                              color: '#FFFFFF',
                                              cursor: 'pointer',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              padding: 0,
                                            }}
                                          >
                                            <Icon size="50" src={Icons.Cross} />
                                          </button>
                                          <img
                                            src={stk.svgOrUrl}
                                            alt={stk.name}
                                            style={{
                                              width: '100%',
                                              height: '100%',
                                              objectFit: 'contain',
                                            }}
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </Box>
                              )}

                              {/* TAB: GIFS */}
                              {mediaTab === 'gifs' && (
                                <Box direction="Column" gap="200">
                                  <Box
                                    alignItems="Center"
                                    justifyContent="SpaceBetween"
                                    gap="100"
                                  >
                                    <Text
                                      size="L400"
                                      style={{
                                        color: 'var(--tizi-text-primary)',
                                        fontWeight: 700,
                                      }}
                                    >
                                      Uploaded GIFs ({gifs.length})
                                    </Text>
                                    <Button
                                      type="button"
                                      size="300"
                                      variant="Primary"
                                      radii="300"
                                      before={<Icon size="50" src={Icons.Plus} />}
                                      onClick={() => gifFileInputRef.current?.click()}
                                    >
                                      <Text size="B300">Upload GIF</Text>
                                    </Button>
                                  </Box>

                                  <Input
                                    value={gifTitleInput}
                                    onChange={(e: any) => setGifTitleInput(e.target.value)}
                                    placeholder="Optional GIF title before uploading..."
                                    variant="SurfaceVariant"
                                    size="300"
                                    radii="300"
                                  />

                                  {filteredGifs.length === 0 ? (
                                    <Box
                                      direction="Column"
                                      alignItems="Center"
                                      gap="100"
                                      style={{
                                        padding: '28px 16px',
                                        textAlign: 'center',
                                        borderRadius: '10px',
                                        backgroundColor: 'var(--tizi-bg-elevated)',
                                      }}
                                    >
                                      <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                                        No GIFs uploaded yet. Click <b>Upload GIF</b> to add a GIF
                                        from your device.
                                      </Text>
                                    </Box>
                                  ) : (
                                    <div
                                      style={{
                                        display: 'grid',
                                        gridTemplateColumns: 'repeat(2, 1fr)',
                                        gap: '8px',
                                      }}
                                    >
                                      {filteredGifs.map((g) => (
                                        <div
                                          key={g.gifId}
                                          onMouseEnter={() =>
                                            setHoveredPickerItem({
                                              icon: '🎞️',
                                              title: g.title,
                                              subtitle: 'Uploaded GIF',
                                            })
                                          }
                                          onClick={() => {
                                            sendMessage('', undefined, undefined, g);
                                            setEmojiAnchor(undefined);
                                          }}
                                          style={{
                                            position: 'relative',
                                            cursor: 'pointer',
                                            borderRadius: '8px',
                                            overflow: 'hidden',
                                            backgroundColor: 'var(--tizi-bg-elevated)',
                                          }}
                                        >
                                          <button
                                            type="button"
                                            aria-label={`Delete ${g.title}`}
                                            onClick={(e: any) => {
                                              e.stopPropagation();
                                              deleteCustomGif(g.gifId);
                                            }}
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
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              zIndex: 2,
                                            }}
                                          >
                                            <Icon size="50" src={Icons.Cross} />
                                          </button>
                                          <img
                                            src={g.url}
                                            alt={g.title}
                                            style={{
                                              width: '100%',
                                              height: '84px',
                                              objectFit: 'cover',
                                              display: 'block',
                                            }}
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </Box>
                              )}

                              {/* TAB: EMOJIS */}
                              {mediaTab === 'emojis' && (
                                <Box direction="Column" gap="100">
                                  <Text
                                    size="L400"
                                    style={{
                                      color: 'var(--tizi-text-muted)',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                    }}
                                  >
                                    Frequently Used
                                  </Text>
                                  <div
                                    style={{
                                      display: 'grid',
                                      gridTemplateColumns: 'repeat(7, 1fr)',
                                      gap: '4px',
                                    }}
                                  >
                                    {QUICK_EMOJIS.filter(
                                      (em) =>
                                        !emojiSearch.trim() || em.includes(emojiSearch.trim())
                                    ).map((emoji) => (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onMouseEnter={() =>
                                          setHoveredPickerItem({
                                            icon: emoji,
                                            title: `Emoji ${emoji}`,
                                            subtitle: 'Click to insert in message',
                                          })
                                        }
                                        onClick={() => {
                                          setComposerText((prev) => `${prev}${emoji}`);
                                          setEmojiAnchor(undefined);
                                          messageInputRef.current?.focus();
                                        }}
                                        style={{
                                          height: 38,
                                          borderRadius: '7px',
                                          border: 'none',
                                          backgroundColor: 'transparent',
                                          fontSize: '22px',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                        }}
                                      >
                                        {emoji}
                                      </button>
                                    ))}
                                  </div>
                                </Box>
                              )}
                            </div>
                          </div>

                          {/* Bottom Preview Footer Bar */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              borderTop: '1px solid var(--tizi-border-subtle)',
                            }}
                          >
                            <Box alignItems="Center" gap="200">
                              <span style={{ fontSize: '20px' }}>{hoveredPickerItem.icon}</span>
                              <Box direction="Column">
                                <Text
                                  size="T200"
                                  style={{
                                    color: 'var(--tizi-text-primary)',
                                    fontWeight: 700,
                                    lineHeight: 1.2,
                                  }}
                                >
                                  {hoveredPickerItem.title}
                                </Text>
                                <Text
                                  size="T200"
                                  style={{
                                    color: 'var(--tizi-text-muted)',
                                    fontSize: '11px',
                                    lineHeight: 1.2,
                                  }}
                                >
                                  {hoveredPickerItem.subtitle}
                                </Text>
                              </Box>
                            </Box>
                          </div>
                        </Box>
                      </Menu>
                    }
                  >
                    <button
                      type="button"
                      ref={emojiBtnRef}
                      aria-label="Open Stickers, GIFs and Emoji Picker"
                      aria-pressed={!!emojiAnchor}
                      onClick={(e: any) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setPinAnchor(undefined);
                        setMenuAnchor(undefined);
                        setPollAnchor(undefined);
                        setAttachMenuAnchor(undefined);
                        setMediaTab('emojis');
                        setEmojiAnchor((cur) =>
                          cur && mediaTab === 'emojis' ? undefined : rect
                        );
                      }}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color:
                          emojiAnchor && mediaTab === 'emojis'
                            ? 'var(--tizi-text-primary)'
                            : 'var(--tizi-text-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 0,
                      }}
                    >
                      <Icon size="100" src={Icons.Smile} />
                    </button>
                  </PopOut>

                  {!isRecordingVoice && (!isMobile || Boolean(composerText.trim())) && (
                    <button
                      type="submit"
                      aria-label="Send Message"
                      disabled={!composerText.trim()}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        border: 'none',
                        backgroundColor: composerText.trim()
                          ? 'var(--tizi-accent)'
                          : 'var(--tizi-bg-chip)',
                        color: composerText.trim() ? '#FFFFFF' : 'var(--tizi-text-muted)',
                        cursor: composerText.trim() ? 'pointer' : 'default',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 0,
                        marginLeft: '2px',
                        transition: 'background-color 140ms ease, color 140ms ease',
                      }}
                    >
                      <Icon size="100" src={Icons.Send} />
                    </button>
                  )}
                </Box>
              </div>
            </form>
          </div>
        </div>
      </Page>

      {showMembersDrawer && <CinnyMembersDrawer />}
    </Box>
  );
}


import { RoomItem, SpaceItem, TimelineEvent, UserProfile } from '../../shared/types';

export type TelegramThemeKey = 'dark' | 'silver' | 'light' | 'oled';
export type TelegramWallpaperStyle = 'pattern' | 'gradient' | 'solid';

export interface TelegramCustomPrefs {
  wallpaperStyle: TelegramWallpaperStyle;
  bubbleRadius: number;
  compactMode: boolean;
}

export interface TelegramPalette {
  id: TelegramThemeKey;
  label: string;
  description: string;
  isDark: boolean;
  bgPrimary: string;
  bgSecondary: string;
  bgChat: string;
  bgHover: string;
  bgInput: string;
  bgBubbleIn: string;
  bgBubbleOut: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnOut: string;
  textMetaOut: string;
  border: string;
  borderStrong: string;
  accentDefault: string;
  datePillBg: string;
  datePillText: string;
  patternStroke: string;
  patternOpacity: number;
  shadowFloat: string;
  shadowBubble: string;
  chatGradient: string;
}

export const TELEGRAM_ACCENT_PRESETS: Array<{
  name: string;
  color: string;
  outDark: string;
  outLight: string;
}> = [
  { name: 'Telegram Violet', color: '#8774E1', outDark: '#766AC8', outLight: '#EEFFDE' },
  { name: 'Telegram Blue', color: '#3390EC', outDark: '#2B5278', outLight: '#EFFDDE' },
  { name: 'Sky Cyan', color: '#2AABEE', outDark: '#205B7A', outLight: '#E3F6FF' },
  { name: 'Emerald', color: '#31B545', outDark: '#1F5C38', outLight: '#E8FCEB' },
  { name: 'Coral Rose', color: '#E17076', outDark: '#7C3840', outLight: '#FFEAEA' },
  { name: 'Amber Gold', color: '#E59F3A', outDark: '#725120', outLight: '#FFF5E1' },
];

export const TELEGRAM_AVATAR_GRADIENTS: string[] = [
  'linear-gradient(135deg, #FF885E 0%, #FF516A 100%)',
  'linear-gradient(135deg, #FFCD6A 0%, #FFA85C 100%)',
  'linear-gradient(135deg, #82B1FF 0%, #665FFF 100%)',
  'linear-gradient(135deg, #A0DE7E 0%, #54CB68 100%)',
  'linear-gradient(135deg, #53EDD6 0%, #28C9B7 100%)',
  'linear-gradient(135deg, #72D5FD 0%, #2A9EF1 100%)',
  'linear-gradient(135deg, #E0A2F3 0%, #D669ED 100%)',
];

export function getTelegramAvatarGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return TELEGRAM_AVATAR_GRADIENTS[hash % TELEGRAM_AVATAR_GRADIENTS.length];
}

export const TELEGRAM_SENDER_COLORS_DARK = [
  '#FF8E86',
  '#FFA959',
  '#B694F9',
  '#6CE07E',
  '#56D6E8',
  '#6CB8FF',
  '#F582B5',
];

export const TELEGRAM_SENDER_COLORS_LIGHT = [
  '#CC5049',
  '#D67722',
  '#7652C9',
  '#309E40',
  '#2096A8',
  '#2878C9',
  '#C9447F',
];

export function getTelegramSenderColor(seed: string, isDark: boolean): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 33 + seed.charCodeAt(i)) >>> 0;
  }
  const list = isDark ? TELEGRAM_SENDER_COLORS_DARK : TELEGRAM_SENDER_COLORS_LIGHT;
  return list[hash % list.length];
}

export const TELEGRAM_THEMES: Record<TelegramThemeKey, TelegramPalette> = {
  dark: {
    id: 'dark',
    label: 'Telegram Night',
    description: 'Official Telegram Web A dark surfaces with crisp neutral contrast',
    isDark: true,
    bgPrimary: '#212121',
    bgSecondary: '#181818',
    bgChat: '#0F0F0F',
    bgHover: '#2B2B2B',
    bgInput: '#181818',
    bgBubbleIn: '#212121',
    bgBubbleOut: '#766AC8',
    textPrimary: '#FFFFFF',
    textSecondary: '#D4D4D8',
    textMuted: '#AAAAAA',
    textOnOut: '#FFFFFF',
    textMetaOut: 'rgba(255, 255, 255, 0.74)',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.14)',
    accentDefault: '#8774E1',
    datePillBg: 'rgba(24, 24, 24, 0.65)',
    datePillText: '#FFFFFF',
    patternStroke: '#FFFFFF',
    patternOpacity: 0.045,
    shadowFloat: '0 8px 28px rgba(0, 0, 0, 0.45)',
    shadowBubble: '0 1px 2px rgba(0, 0, 0, 0.25)',
    chatGradient:
      'radial-gradient(ellipse at 20% 15%, rgba(135, 116, 225, 0.12), transparent 55%), radial-gradient(ellipse at 85% 85%, rgba(51, 144, 236, 0.09), transparent 55%), #0F0F0F',
  },
  silver: {
    id: 'silver',
    label: 'Telegram Tinted',
    description: 'Classic Telegram Desktop deep navy-slate dark theme',
    isDark: true,
    bgPrimary: '#17212B',
    bgSecondary: '#0E1621',
    bgChat: '#0E1621',
    bgHover: '#202B36',
    bgInput: '#242F3D',
    bgBubbleIn: '#182533',
    bgBubbleOut: '#2B5278',
    textPrimary: '#F5F5F5',
    textSecondary: '#C8D6E5',
    textMuted: '#7F91A4',
    textOnOut: '#FFFFFF',
    textMetaOut: 'rgba(218, 234, 252, 0.74)',
    border: 'rgba(255, 255, 255, 0.07)',
    borderStrong: 'rgba(255, 255, 255, 0.14)',
    accentDefault: '#5288C1',
    datePillBg: 'rgba(23, 33, 43, 0.72)',
    datePillText: '#FFFFFF',
    patternStroke: '#8CB6E8',
    patternOpacity: 0.06,
    shadowFloat: '0 8px 28px rgba(0, 0, 0, 0.5)',
    shadowBubble: '0 1px 2px rgba(0, 0, 0, 0.25)',
    chatGradient:
      'radial-gradient(ellipse at 25% 15%, rgba(43, 82, 120, 0.22), transparent 58%), radial-gradient(ellipse at 80% 80%, rgba(24, 37, 51, 0.35), transparent 60%), #0E1621',
  },
  light: {
    id: 'light',
    label: 'Telegram Day',
    description: 'Clean white surfaces with Telegram sage-tinted chat canvas',
    isDark: false,
    bgPrimary: '#FFFFFF',
    bgSecondary: '#F4F4F5',
    bgChat: '#DFE9DC',
    bgHover: '#F1F2F4',
    bgInput: '#F4F4F5',
    bgBubbleIn: '#FFFFFF',
    bgBubbleOut: '#EEFFDE',
    textPrimary: '#000000',
    textSecondary: '#3C4043',
    textMuted: '#707579',
    textOnOut: '#000000',
    textMetaOut: '#4FAE4E',
    border: 'rgba(0, 0, 0, 0.08)',
    borderStrong: 'rgba(0, 0, 0, 0.15)',
    accentDefault: '#3390EC',
    datePillBg: 'rgba(74, 108, 74, 0.42)',
    datePillText: '#FFFFFF',
    patternStroke: '#507D52',
    patternOpacity: 0.12,
    shadowFloat: '0 6px 24px rgba(0, 0, 0, 0.14)',
    shadowBubble: '0 1px 2px rgba(16, 35, 47, 0.12)',
    chatGradient: 'linear-gradient(135deg, #D5E8CE 0%, #E7EED5 50%, #CBE2C9 100%)',
  },
  oled: {
    id: 'oled',
    label: 'Telegram Pure Black',
    description: 'Zero-glare OLED true black chat canvas and surfaces',
    isDark: true,
    bgPrimary: '#121212',
    bgSecondary: '#080808',
    bgChat: '#000000',
    bgHover: '#1E1E1E',
    bgInput: '#1A1A1A',
    bgBubbleIn: '#1C1C1E',
    bgBubbleOut: '#6A5ACD',
    textPrimary: '#FFFFFF',
    textSecondary: '#D4D4D8',
    textMuted: '#8E8E93',
    textOnOut: '#FFFFFF',
    textMetaOut: 'rgba(255, 255, 255, 0.72)',
    border: 'rgba(255, 255, 255, 0.09)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    accentDefault: '#8774E1',
    datePillBg: 'rgba(30, 30, 30, 0.78)',
    datePillText: '#FFFFFF',
    patternStroke: '#FFFFFF',
    patternOpacity: 0.035,
    shadowFloat: '0 10px 32px rgba(0, 0, 0, 0.85)',
    shadowBubble: '0 1px 2px rgba(0, 0, 0, 0.45)',
    chatGradient: '#000000',
  },
};

export function contrastRatio(first: string, second: string): number {
  const luminance = (hex: string) => {
    const channels = hex
      .slice(1)
      .match(/../g)!
      .map((channel) => parseInt(channel, 16) / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function readableColor(color: string, background: string, lighten: boolean): string {
  let candidate = color;
  for (let step = 0; step <= 100 && contrastRatio(candidate, background) < 4.5; step += 1) {
    const channels = color
      .slice(1)
      .match(/../g)!
      .map((channel) => parseInt(channel, 16));
    candidate = `#${channels
      .map((value) =>
        Math.round(value + (((lighten ? 255 : 0) - value) * step) / 100)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')}`;
  }
  return candidate;
}

export function resolveTelegramTheme(
  themeId: string,
  customAccent?: string
): TelegramPalette & { accent: string; accentAction: string } {
  const key: TelegramThemeKey =
    themeId === 'light' || themeId === 'butter'
      ? 'light'
      : themeId === 'silver'
      ? 'silver'
      : themeId === 'oled'
      ? 'oled'
      : 'dark';
  const base = TELEGRAM_THEMES[key];
  const matchedPreset = customAccent
    ? TELEGRAM_ACCENT_PRESETS.find((p) => p.color.toLowerCase() === customAccent.toLowerCase())
    : undefined;

  const validAccent =
    customAccent && /^#[0-9a-f]{6}$/i.test(customAccent) ? customAccent : undefined;
  const rawAccent = validAccent || base.accentDefault;
  const accent = readableColor(rawAccent, base.bgPrimary, base.isDark);
  const accentAction = readableColor(rawAccent, '#FFFFFF', false);
  const bgBubbleOut = matchedPreset
    ? base.isDark
      ? matchedPreset.outDark
      : matchedPreset.outLight
    : base.isDark && validAccent
    ? validAccent
    : base.bgBubbleOut;

  return {
    ...base,
    accent,
    accentAction,
    bgBubbleOut,
    textOnOut: contrastRatio('#FFFFFF', bgBubbleOut) >= 4.5 ? '#FFFFFF' : '#000000',
    textMetaOut: base.isDark
      ? contrastRatio('#FFFFFF', bgBubbleOut) >= 4.5
        ? '#FFFFFF'
        : '#000000'
      : '#40633F',
    datePillBg: base.isDark ? base.datePillBg : 'rgba(40, 69, 40, 0.78)',
  };
}

export const DEFAULT_TELEGRAM_PREFS: TelegramCustomPrefs = {
  wallpaperStyle: 'pattern',
  bubbleRadius: 15,
  compactMode: false,
};

export function loadTelegramPrefs(): TelegramCustomPrefs {
  try {
    const raw = localStorage.getItem('tizi_tg_prefs');
    if (!raw) return DEFAULT_TELEGRAM_PREFS;
    const parsed = JSON.parse(raw);
    return {
      wallpaperStyle:
        parsed.wallpaperStyle === 'gradient' || parsed.wallpaperStyle === 'solid'
          ? parsed.wallpaperStyle
          : 'pattern',
      bubbleRadius:
        typeof parsed.bubbleRadius === 'number'
          ? Math.max(6, Math.min(20, parsed.bubbleRadius))
          : 15,
      compactMode: Boolean(parsed.compactMode),
    };
  } catch {
    return DEFAULT_TELEGRAM_PREFS;
  }
}

export function saveTelegramPrefs(prefs: TelegramCustomPrefs): void {
  try {
    localStorage.setItem('tizi_tg_prefs', JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export interface GroupedTimelineItem {
  event: TimelineEvent;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  showDateDivider: boolean;
  dateKey: string;
}

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export function groupTimelineMessages(events: TimelineEvent[]): GroupedTimelineItem[] {
  return events.map((ev, index) => {
    const prev = index > 0 ? events[index - 1] : null;
    const next = index < events.length - 1 ? events[index + 1] : null;

    const curDate = new Date(ev.timestamp);
    const dateKey = `${curDate.getFullYear()}-${curDate.getMonth() + 1}-${curDate.getDate()}`;
    const prevDate = prev ? new Date(prev.timestamp) : null;
    const prevDateKey = prevDate
      ? `${prevDate.getFullYear()}-${prevDate.getMonth() + 1}-${prevDate.getDate()}`
      : null;

    const showDateDivider = dateKey !== prevDateKey;
    const samePrevSender =
      !showDateDivider &&
      Boolean(prev) &&
      prev!.senderId === ev.senderId &&
      Math.abs(ev.timestamp - prev!.timestamp) <= FIVE_MINUTES_MS;

    const nextDate = next ? new Date(next.timestamp) : null;
    const nextDateKey = nextDate
      ? `${nextDate.getFullYear()}-${nextDate.getMonth() + 1}-${nextDate.getDate()}`
      : null;
    const sameNextSender =
      Boolean(next) &&
      dateKey === nextDateKey &&
      next!.senderId === ev.senderId &&
      Math.abs(next!.timestamp - ev.timestamp) <= FIVE_MINUTES_MS;

    return {
      event: ev,
      isFirstInGroup: !samePrevSender,
      isLastInGroup: !sameNextSender,
      showDateDivider,
      dateKey,
    };
  });
}

export function formatTelegramDateLabel(ts: number, nowTs: number = Date.now()): string {
  const date = new Date(ts);
  const now = new Date(nowTs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

export function filterChatsByFolder(
  rooms: RoomItem[],
  spaces: SpaceItem[],
  folderId: string,
  query: string
): RoomItem[] {
  const q = query.trim().toLowerCase();
  let filtered: RoomItem[];

  if (folderId === 'all') {
    filtered = rooms;
  } else if (folderId === 'dms') {
    filtered = rooms.filter((r) => Boolean(r.isDirect));
  } else {
    const space = spaces.find((s) => s.spaceId === folderId);
    filtered = rooms.filter(
      (r) =>
        !r.isDirect &&
        (r.spaceId === folderId || Boolean(space && space.roomIds.includes(r.roomId)))
    );
  }

  if (!q) return filtered;
  return filtered.filter(
    (r) =>
      r.name.toLowerCase().includes(q) ||
      (r.topic || '').toLowerCase().includes(q) ||
      (r.category || '').toLowerCase().includes(q)
  );
}

export function resolveDmPartner(
  room: RoomItem | null | undefined,
  currentUser: UserProfile | null | undefined,
  users: UserProfile[]
): UserProfile | null {
  if (!room?.isDirect) return null;
  const selfId = currentUser?.userId;
  const otherMemberId = Array.isArray(room.memberIds)
    ? room.memberIds.find((id) => Boolean(id) && id !== selfId)
    : undefined;
  if (otherMemberId) {
    const matchedByMember = users.find((u) => u.userId === otherMemberId);
    if (matchedByMember) return matchedByMember;
  }
  if (room.directUserId && room.directUserId !== selfId) {
    const matchedDirect = users.find((u) => u.userId === room.directUserId);
    if (matchedDirect) return matchedDirect;
  }
  const matchedByName = users.find(
    (u) => u.userId !== selfId && (u.displayName === room.name || u.username === room.name)
  );
  if (matchedByName) return matchedByName;
  if (room.directUserId && (!selfId || room.directUserId === selfId)) {
    return users.find((u) => u.userId === room.directUserId) || null;
  }
  return null;
}

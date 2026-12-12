import { RoomItem, SpaceItem } from '../../shared/types';

export interface ClampedMenuPosition {
  left: number;
  top: number;
}

export function clampContextMenuPosition(
  x: number,
  y: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 12
): ClampedMenuPosition {
  const maxLeft = Math.max(margin, viewportWidth - menuWidth - margin);
  const maxTop = Math.max(margin, viewportHeight - menuHeight - margin);
  return {
    left: Math.min(Math.max(margin, x), maxLeft),
    top: Math.min(Math.max(margin, y), maxTop),
  };
}

export function estimateContextMenuHeight(
  kind: 'message' | 'room' | 'space' | 'member' | 'global'
): number {
  switch (kind) {
    case 'message':
      return 430;
    case 'global':
      return 330;
    case 'room':
    case 'space':
      return 250;
    case 'member':
    default:
      return 200;
  }
}

export interface QuickSwitcherResults {
  rooms: RoomItem[];
  spaces: SpaceItem[];
}

export function filterQuickSwitcherTargets(
  rooms: RoomItem[],
  spaces: SpaceItem[],
  query: string
): QuickSwitcherResults {
  const q = query.trim().toLowerCase();
  if (!q) {
    return {
      rooms,
      spaces,
    };
  }
  return {
    rooms: rooms.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.topic || '').toLowerCase().includes(q) ||
        (r.category || '').toLowerCase().includes(q)
    ),
    spaces: spaces.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.topic || '').toLowerCase().includes(q) ||
        (s.alias || '').toLowerCase().includes(q)
    ),
  };
}

export function getAvailableRoomCategories(
  rooms: RoomItem[],
  currentSpace?: SpaceItem | null,
  customCategories: string[] = []
): string[] {
  const base = ['Text Channels', 'General', 'Projects', 'Voice & Media'];
  const fromRooms = rooms.filter((r) => !r.isDirect && r.category).map((r) => r.category);
  const fromSpace = currentSpace?.customCategories || [];
  return Array.from(new Set([...base, ...fromSpace, ...fromRooms, ...customCategories]));
}

export const TELEGRAM_BANNER_PRESETS: Array<{ id: string; label: string; css: string }> = [
  {
    id: 'tg-violet',
    label: 'Telegram Violet',
    css: 'linear-gradient(135deg, #8774E1 0%, #4E3E9E 100%)',
  },
  {
    id: 'tg-ocean',
    label: 'Telegram Blue',
    css: 'linear-gradient(135deg, #3390EC 0%, #1F4E79 100%)',
  },
  {
    id: 'tg-emerald',
    label: 'Emerald',
    css: 'linear-gradient(135deg, #31B545 0%, #175933 100%)',
  },
  {
    id: 'tg-midnight',
    label: 'Midnight Slate',
    css: 'linear-gradient(135deg, #2B5278 0%, #17212B 100%)',
  },
];

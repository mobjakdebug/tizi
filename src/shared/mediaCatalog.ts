import type { GifItem, RolePermissions, ServerRole, StickerItem } from './types.js';

export const DEFAULT_SERVER_ROLES: ServerRole[] = [
  {
    roleId: 'role_admin',
    name: 'Owner / Admin',
    color: '#F59E0B',
    powerLevel: 100,
    isDefault: false,
    permissions: {
      sendMessages: true,
      sendStickersGifs: true,
      attachFiles: true,
      pinMessages: true,
      deleteOthersMessages: true,
      manageRooms: true,
      manageRoles: true,
      kickBanMembers: true,
      changeBanners: true,
      adminPanel: true,
    },
  },
  {
    roleId: 'role_moderator',
    name: 'Moderator',
    color: '#10B981',
    powerLevel: 50,
    isDefault: false,
    permissions: {
      sendMessages: true,
      sendStickersGifs: true,
      attachFiles: true,
      pinMessages: true,
      deleteOthersMessages: true,
      manageRooms: true,
      manageRoles: false,
      kickBanMembers: true,
      changeBanners: true,
      adminPanel: false,
    },
  },
  {
    roleId: 'role_member',
    name: 'Member',
    color: '#818CF8',
    powerLevel: 0,
    isDefault: true,
    permissions: {
      sendMessages: true,
      sendStickersGifs: true,
      attachFiles: true,
      pinMessages: false,
      deleteOthersMessages: false,
      manageRooms: false,
      manageRoles: false,
      kickBanMembers: false,
      changeBanners: false,
      adminPanel: false,
    },
  },
];

export function computeEffectivePermissions(
  powerLevel: number,
  userRoleIds: string[],
  allRoles: ServerRole[]
): RolePermissions {
  if (powerLevel >= 100) {
    return {
      sendMessages: true,
      sendStickersGifs: true,
      attachFiles: true,
      pinMessages: true,
      deleteOthersMessages: true,
      manageRooms: true,
      manageRoles: true,
      kickBanMembers: true,
      changeBanners: true,
      adminPanel: true,
    };
  }

  const applicableRoles = (allRoles && allRoles.length > 0 ? allRoles : DEFAULT_SERVER_ROLES).filter(
    (r) =>
      userRoleIds.includes(r.roleId) ||
      r.isDefault ||
      (powerLevel === 0 && r.roleId === 'role_member') ||
      (powerLevel >= 50 && r.roleId === 'role_moderator')
  );

  if (applicableRoles.length === 0) {
    return {
      sendMessages: true,
      sendStickersGifs: true,
      attachFiles: true,
      pinMessages: powerLevel >= 50,
      deleteOthersMessages: powerLevel >= 50,
      manageRooms: powerLevel >= 50,
      manageRoles: false,
      kickBanMembers: powerLevel >= 50,
      changeBanners: powerLevel >= 50,
      adminPanel: false,
    };
  }

  const base: RolePermissions = {
    sendMessages: applicableRoles.some((r) => r.permissions.sendMessages !== false),
    sendStickersGifs: applicableRoles.some((r) => r.permissions.sendStickersGifs !== false),
    attachFiles: applicableRoles.some((r) => r.permissions.attachFiles !== false),
    pinMessages: powerLevel >= 50 || applicableRoles.some((r) => Boolean(r.permissions.pinMessages)),
    deleteOthersMessages:
      powerLevel >= 50 || applicableRoles.some((r) => Boolean(r.permissions.deleteOthersMessages)),
    manageRooms: powerLevel >= 50 || applicableRoles.some((r) => Boolean(r.permissions.manageRooms)),
    manageRoles: applicableRoles.some((r) => Boolean(r.permissions.manageRoles)),
    kickBanMembers:
      powerLevel >= 50 || applicableRoles.some((r) => Boolean(r.permissions.kickBanMembers)),
    changeBanners:
      powerLevel >= 50 || applicableRoles.some((r) => Boolean(r.permissions.changeBanners)),
    adminPanel: applicableRoles.some((r) => Boolean(r.permissions.adminPanel)),
  };

  return base;
}

// Zero seeded stickers or GIFs — all stickers and GIFs are uploaded by users
export const BUILTIN_STICKERS: StickerItem[] = [];

export const BUILTIN_GIFS: GifItem[] = [];

export const BANNER_PRESETS: Array<{ id: string; label: string; css: string }> = [
  {
    id: 'none',
    label: 'None',
    css: '',
  },
  {
    id: 'obsidian-emerald',
    label: 'Emerald',
    css: 'linear-gradient(135deg, #064E3B 0%, #0F172A 60%, #1E1B4B 100%)',
  },
  {
    id: 'cyber-violet',
    label: 'Violet',
    css: 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 50%, #DB2777 100%)',
  },
  {
    id: 'solar-flare',
    label: 'Amber',
    css: 'linear-gradient(135deg, #9A3412 0%, #D97706 50%, #7C2D12 100%)',
  },
  {
    id: 'arctic-slate',
    label: 'Slate',
    css: 'linear-gradient(135deg, #0284C7 0%, #1E293B 60%, #090D16 100%)',
  },
];

export function synthesizeFallbackVoiceNoteWav(durationSec: number): {
  dataUrl: string;
  durationSeconds: number;
  waveform: number[];
} {
  const clampedSec = Math.max(1, Math.min(30, Math.round(durationSec || 2)));
  const sampleRate = 8000;
  const numSamples = clampedSec * sampleRate;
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

  const waveform: number[] = [];
  const buckets = 28;
  const samplesPerBucket = Math.floor(numSamples / buckets);

  for (let b = 0; b < buckets; b += 1) {
    let sum = 0;
    for (let s = 0; s < samplesPerBucket; s += 1) {
      const i = b * samplesPerBucket + s;
      const t = i / sampleRate;
      const envelope = Math.sin((Math.PI * t) / clampedSec) * (0.55 + 0.45 * Math.sin(t * 7.5));
      const freq = 260 + 80 * Math.sin(t * 3.2);
      const sample = Math.sin(2 * Math.PI * freq * t) * envelope * 0.28;
      const pcm = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)));
      view.setInt16(44 + i * 2, pcm, true);
      sum += Math.abs(sample);
    }
    const avg = sum / Math.max(1, samplesPerBucket);
    waveform.push(Math.max(18, Math.min(96, Math.round(avg * 320))));
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function' ? btoa(binary) : Buffer.from(buffer).toString('base64');

  return {
    dataUrl: `data:audio/wav;base64,${base64}`,
    durationSeconds: clampedSec,
    waveform,
  };
}


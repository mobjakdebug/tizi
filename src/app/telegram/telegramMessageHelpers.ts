import { TimelineEvent } from '../../shared/types';

// Strong RTL Unicode ranges: Hebrew, Arabic, Persian/Urdu/Syriac/Thaana + Arabic Presentation Forms
const RTL_CHAR_REGEX = /[\u0591-\u07FF\u200F\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const LTR_CHAR_REGEX = /[A-Za-z\u00C0-\u024F\u0370-\u052F]/;

/**
 * Determines whether a message string should be rendered RTL (`rtl`) or LTR (`ltr`).
 * Used strictly on message content (bubbles, quotes, previews), never on UI chrome.
 */
export function isRtlText(text: string | null | undefined): boolean {
  if (!text) return false;

  // Strip fenced code blocks, inline code, URLs, and @mentions first when inspecting prose direction
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/https?:\/\/[^\s<>]+/g, ' ')
    .replace(/@[a-zA-Z0-9_.-]+(?::[a-zA-Z0-9_.-]+)?/g, ' ');

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (RTL_CHAR_REGEX.test(ch)) return true;
    if (LTR_CHAR_REGEX.test(ch)) return false;
  }

  // Fallback: check the original text if cleaned stripped everything (e.g. only mentions/code)
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (RTL_CHAR_REGEX.test(ch)) return true;
    if (LTR_CHAR_REGEX.test(ch)) return false;
  }

  return false;
}

export function getMessageTextDirection(text: string | null | undefined): 'rtl' | 'ltr' {
  return isRtlText(text) ? 'rtl' : 'ltr';
}

export function getWelcomeGreetingText(isDirect?: boolean): string {
  return isDirect ? 'Hey!' : 'Hey everyone!';
}

export interface DownloadableMedia {
  url: string;
  filename: string;
  label: string;
  mimeType?: string;
}

function sanitizeFilenameSegment(raw: string, fallback: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || fallback;
}

function isMediaUrl(val?: string): boolean {
  if (!val) return false;
  return (
    val.startsWith('data:') ||
    val.startsWith('blob:') ||
    val.startsWith('http') ||
    val.startsWith('/')
  );
}

export function isSafeDownloadUrl(url: string): boolean {
  if (!url || /[\u0000-\u001f\u007f]/.test(url) || url !== url.trim()) return false;
  if (/^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,/i.test(url)) return true;
  if (url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')) return true;
  try {
    const parsed = new URL(url);
    return (
      ['https:', 'http:', 'blob:'].includes(parsed.protocol) && !parsed.username && !parsed.password
    );
  } catch {
    return false;
  }
}

/**
 * Extracts downloadable file/image/audio/video/GIF/sticker metadata from a message event.
 */
export function getDownloadableMedia(
  ev: TimelineEvent | null | undefined
): DownloadableMedia | null {
  if (!ev || ev.redacted) return null;

  if (ev.attachment?.dataUrl) {
    const mime = (ev.attachment.mimeType || '').toLowerCase();
    const fallbackName = mime.startsWith('audio/')
      ? `voice-${ev.eventId.slice(-6)}.webm`
      : mime.startsWith('image/')
      ? `image-${ev.eventId.slice(-6)}.png`
      : mime.startsWith('video/')
      ? `video-${ev.eventId.slice(-6)}.mp4`
      : `file-${ev.eventId.slice(-6)}`;

    const label =
      ev.msgtype === 'm.audio' || mime.startsWith('audio/')
        ? 'Download Voice'
        : mime.startsWith('image/')
        ? 'Download Image'
        : mime.startsWith('video/')
        ? 'Download Video'
        : 'Download File';

    return {
      url: ev.attachment.dataUrl,
      filename: ev.attachment.name || fallbackName,
      label,
      mimeType: ev.attachment.mimeType,
    };
  }

  if (ev.gifData) {
    const url = ev.gifData.url || ev.gifData.previewUrl;
    if (url && isMediaUrl(url)) {
      const base = sanitizeFilenameSegment(ev.gifData.title, `gif-${ev.eventId.slice(-6)}`);
      const filename = base.toLowerCase().endsWith('.gif') ? base : `${base}.gif`;
      return {
        url,
        filename,
        label: 'Download GIF',
        mimeType: 'image/gif',
      };
    }
  }

  if (ev.stickerData) {
    const candidate =
      ev.stickerData.url || (isMediaUrl(ev.stickerData.svgOrUrl) ? ev.stickerData.svgOrUrl : '');
    if (candidate) {
      const base = sanitizeFilenameSegment(ev.stickerData.name, `sticker-${ev.eventId.slice(-6)}`);
      const filename = /\.(png|webp|gif|svg|jpe?g)$/i.test(base) ? base : `${base}.png`;
      return {
        url: candidate,
        filename,
        label: 'Download Sticker',
        mimeType: 'image/png',
      };
    }
  }

  return null;
}

/**
 * Reliably downloads a data URL, blob URL, same-origin asset, or remote URL in the browser.
 */
export async function triggerMediaDownload(url: string, filename: string): Promise<void> {
  if (typeof document === 'undefined' || !isSafeDownloadUrl(url)) return;

  const clickAnchor = (href: string, name: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = name || 'download';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
    }, 150);
  };

  if (url.startsWith('data:') || url.startsWith('blob:')) {
    clickAnchor(url, filename);
    return;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) {
      clickAnchor(url, filename);
      return;
    }
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    clickAnchor(objUrl, filename);
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
  } catch {
    clickAnchor(url, filename);
  }
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Clock,
  Coffee,
  Compass,
  Delete,
  Film,
  Flame,
  Laptop,
  type LucideIcon,
  PawPrint,
  Plus,
  Search,
  Smile,
  Sparkles,
  Sticker,
  Trash2,
  X,
} from 'lucide-react';
import { GifItem, StickerItem } from '../../shared/types';
import {
  EmojiCategory,
  TELEGRAM_EMOJI_CATEGORIES,
  filterEmojiCategories,
  loadRecentEmojis,
  recordRecentEmoji,
  saveRecentEmojis,
} from './telegramEmoticonData';

export type EmoticonTab = 'emojis' | 'stickers' | 'gifs';

interface TelegramEmoticonPickerProps {
  activeTab: EmoticonTab;
  onChangeTab: (tab: EmoticonTab) => void;
  stickers: StickerItem[];
  gifs: GifItem[];
  composerHasText: boolean;
  isMobile: boolean;
  onSelectEmoji: (emoji: string) => void;
  onBackspace: () => void;
  onSelectSticker: (sticker: StickerItem) => void;
  onDeleteSticker: (stickerId: string) => void;
  onUploadSticker: () => void;
  onSelectGif: (gif: GifItem) => void;
  onDeleteGif: (gifId: string) => void;
  onUploadGif: () => void;
}

const CATEGORY_ICON_MAP: Record<
  EmojiCategory['id'] | 'recent',
  { Icon: LucideIcon; title: string }
> = {
  recent: { Icon: Clock, title: 'Recent' },
  smileys: { Icon: Smile, title: 'Smileys & People' },
  animals: { Icon: PawPrint, title: 'Animals & Nature' },
  food: { Icon: Coffee, title: 'Food & Drink' },
  activities: { Icon: Flame, title: 'Activities' },
  travel: { Icon: Compass, title: 'Travel & Places' },
  objects: { Icon: Laptop, title: 'Objects & Tech' },
  symbols: { Icon: Sparkles, title: 'Symbols & Hearts' },
};

export function TelegramEmoticonPicker({
  activeTab,
  onChangeTab,
  stickers,
  gifs,
  composerHasText,
  isMobile,
  onSelectEmoji,
  onBackspace,
  onSelectSticker,
  onDeleteSticker,
  onUploadSticker,
  onSelectGif,
  onDeleteGif,
  onUploadGif,
}: TelegramEmoticonPickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());
  const [activeCategoryId, setActiveCategoryId] = useState<string>(() =>
    loadRecentEmojis().length > 0 ? 'recent' : 'smileys'
  );

  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setSearchQuery('');
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const filteredCategories = useMemo(
    () => filterEmojiCategories(searchQuery, TELEGRAM_EMOJI_CATEGORIES),
    [searchQuery]
  );

  const filteredStickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stickers;
    return stickers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.packName || '').toLowerCase().includes(q)
    );
  }, [stickers, searchQuery]);

  const filteredGifs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return gifs;
    return gifs.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        (g.category || '').toLowerCase().includes(q)
    );
  }, [gifs, searchQuery]);

  const categoryNavIds = useMemo(() => {
    const ids: Array<EmojiCategory['id'] | 'recent'> = [];
    if (recentEmojis.length > 0) ids.push('recent');
    for (const cat of TELEGRAM_EMOJI_CATEGORIES) {
      ids.push(cat.id);
    }
    return ids;
  }, [recentEmojis.length]);

  const handleJumpCategory = (catId: string) => {
    setSearchQuery('');
    setActiveCategoryId(catId);
    requestAnimationFrame(() => {
      const target = sectionRefs.current[catId];
      const container = bodyScrollRef.current;
      if (target && container) {
        container.scrollTo({
          top: Math.max(0, target.offsetTop - 4),
          behavior: 'smooth',
        });
      }
    });
  };

  const handlePickEmoji = (emoji: string) => {
    const nextRecents = recordRecentEmoji(emoji, recentEmojis, 24);
    setRecentEmojis(nextRecents);
    saveRecentEmojis(nextRecents);
    onSelectEmoji(emoji);
  };

  const searchPlaceholder =
    activeTab === 'emojis'
      ? 'Search emoji'
      : activeTab === 'stickers'
      ? 'Search stickers'
      : 'Search GIFs';

  return (
    <motion.div
      role="dialog"
      aria-label="Emoji, Stickers and GIFs"
      data-testid="tg-emoticon-picker"
      initial={{ opacity: 0, scale: 0.9, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, y: 8 }}
      transition={{ duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
      className="tweb-emoticon-picker"
      style={{
        position: 'absolute',
        left: 0,
        bottom: 'calc(100% + 10px)',
        transformOrigin: 'left bottom',
        width: isMobile ? 'calc(100vw - 16px)' : '392px',
        height: isMobile ? 'min(372px, 56dvh)' : '418px',
        maxWidth: 'calc(100vw - 16px)',
        zIndex: 80,
      }}
    >
      {/* Top Sticky Telegram Header */}
      <div className="tweb-emoticon-header">
        {activeTab === 'emojis' ? (
          <div
            className="tweb-emoji-categories"
            role="tablist"
            aria-label="Emoji categories"
          >
            {categoryNavIds.map((catId) => {
              const meta = CATEGORY_ICON_MAP[catId];
              const Icon = meta.Icon;
              const isActive = !searchQuery.trim() && activeCategoryId === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={meta.title}
                  title={meta.title}
                  data-active={isActive ? 'true' : 'false'}
                  className="tweb-emoji-cat-btn"
                  onClick={() => handleJumpCategory(catId)}
                >
                  <Icon size={18} />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="tweb-emoticon-subhead">
            <span className="tweb-emoticon-subhead-title">
              {activeTab === 'stickers'
                ? `Custom Stickers (${stickers.length})`
                : `GIF Library (${gifs.length})`}
            </span>
            <button
              type="button"
              className="tweb-emoticon-add-btn"
              data-testid={
                activeTab === 'stickers' ? 'tg-upload-sticker-btn' : 'tg-upload-gif-btn'
              }
              onClick={activeTab === 'stickers' ? onUploadSticker : onUploadGif}
            >
              <Plus size={14} />
              <span>{activeTab === 'stickers' ? 'Add Sticker' : 'Upload GIF'}</span>
            </button>
          </div>
        )}

        {/* Telegram Search Pill */}
        <div className="tweb-emoticon-search-wrap">
          <div className="tweb-emoticon-search">
            <Search size={15} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              data-testid="tg-emoticon-search-input"
              className="tweb-emoticon-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="tweb-emoticon-search-clear"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div
        ref={bodyScrollRef}
        className="tg-scroll tweb-emoticon-body"
        onScroll={() => {
          if (activeTab !== 'emojis' || searchQuery.trim()) return;
          const container = bodyScrollRef.current;
          if (!container) return;
          const scrollTop = container.scrollTop + 28;
          let current = categoryNavIds[0] || 'smileys';
          for (const id of categoryNavIds) {
            const node = sectionRefs.current[id];
            if (node && node.offsetTop <= scrollTop) {
              current = id;
            }
          }
          if (current !== activeCategoryId) {
            setActiveCategoryId(current);
          }
        }}
      >
        {/* EMOJI TAB */}
        {activeTab === 'emojis' && (
          <>
            {!searchQuery.trim() && recentEmojis.length > 0 && (
              <div
                ref={(el) => {
                  sectionRefs.current.recent = el;
                }}
                className="tweb-emoji-section"
              >
                <div className="tweb-emoji-section-title">Recently Used</div>
                <div className="tweb-emoji-grid">
                  {recentEmojis.map((em) => (
                    <button
                      key={`recent_${em}`}
                      type="button"
                      className="tweb-emoji-btn"
                      aria-label={`Emoji ${em}`}
                      onClick={() => handlePickEmoji(em)}
                    >
                      <span>{em}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {filteredCategories.length === 0 ? (
              <div className="tweb-emoticon-empty">
                <Smile size={30} style={{ opacity: 0.45 }} />
                <div className="tweb-emoticon-empty-title">No emojis found</div>
                <div className="tweb-emoticon-empty-sub">
                  Try another keyword like &ldquo;fire&rdquo;, &ldquo;heart&rdquo;, or &ldquo;rocket&rdquo;.
                </div>
              </div>
            ) : (
              filteredCategories.map((cat) => (
                <div
                  key={cat.id}
                  ref={(el) => {
                    sectionRefs.current[cat.id] = el;
                  }}
                  className="tweb-emoji-section"
                >
                  <div className="tweb-emoji-section-title">{cat.label}</div>
                  <div className="tweb-emoji-grid">
                    {cat.items.map((item) => (
                      <button
                        key={`${cat.id}_${item.emoji}`}
                        type="button"
                        className="tweb-emoji-btn"
                        title={item.name}
                        aria-label={`Emoji ${item.name}`}
                        onClick={() => handlePickEmoji(item.emoji)}
                      >
                        <span>{item.emoji}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {/* STICKERS TAB */}
        {activeTab === 'stickers' && (
          <>
            {filteredStickers.length === 0 ? (
              <div className="tweb-emoticon-empty">
                <Sticker size={32} style={{ opacity: 0.48 }} />
                <div className="tweb-emoticon-empty-title">
                  {stickers.length === 0 ? 'No stickers added yet' : 'No matching stickers'}
                </div>
                <div className="tweb-emoticon-empty-sub">
                  {stickers.length === 0
                    ? 'Upload custom PNG, WebP, or GIF stickers to send them cleanly in any chat.'
                    : 'Clear the search filter or add a new sticker.'}
                </div>
                {stickers.length === 0 && (
                  <button
                    type="button"
                    className="tg-btn tg-btn-primary"
                    style={{ height: 34, fontSize: '13px', marginTop: 4 }}
                    onClick={onUploadSticker}
                  >
                    <Plus size={15} />
                    <span>Upload Sticker</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="tweb-sticker-grid">
                {filteredStickers.map((st) => {
                  const isImage =
                    Boolean(st.url) ||
                    st.svgOrUrl?.startsWith('data:') ||
                    st.svgOrUrl?.startsWith('http') ||
                    st.svgOrUrl?.startsWith('/');
                  return (
                    <div key={st.stickerId} className="tweb-sticker-tile">
                      <button
                        type="button"
                        className="tweb-sticker-send-btn"
                        title={st.name}
                        aria-label={`Send sticker ${st.name}`}
                        onClick={() => onSelectSticker(st)}
                      >
                        {isImage ? (
                          <img
                            src={st.url || st.svgOrUrl}
                            alt={st.name}
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span style={{ fontSize: '34px', lineHeight: 1 }}>{st.svgOrUrl}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete sticker ${st.name}`}
                        title="Remove sticker"
                        className="tweb-media-tile-delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSticker(st.stickerId);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* GIFS TAB */}
        {activeTab === 'gifs' && (
          <>
            {filteredGifs.length === 0 ? (
              <div className="tweb-emoticon-empty">
                <Film size={32} style={{ opacity: 0.48 }} />
                <div className="tweb-emoticon-empty-title">
                  {gifs.length === 0 ? 'No GIFs saved yet' : 'No matching GIFs'}
                </div>
                <div className="tweb-emoticon-empty-sub">
                  {gifs.length === 0
                    ? 'Upload GIFs to build your shared E2EE animation library.'
                    : 'Try another search term or upload a new GIF.'}
                </div>
                {gifs.length === 0 && (
                  <button
                    type="button"
                    className="tg-btn tg-btn-primary"
                    style={{ height: 34, fontSize: '13px', marginTop: 4 }}
                    onClick={onUploadGif}
                  >
                    <Plus size={15} />
                    <span>Upload GIF</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="tweb-gif-grid">
                {filteredGifs.map((g) => (
                  <div key={g.gifId} className="tweb-gif-tile">
                    <button
                      type="button"
                      className="tweb-gif-send-btn"
                      title={g.title}
                      aria-label={`Send GIF ${g.title}`}
                      onClick={() => onSelectGif(g)}
                    >
                      <img
                        src={g.previewUrl || g.url}
                        alt={g.title}
                        referrerPolicy="no-referrer"
                      />
                      {g.title && <span className="tweb-gif-caption">{g.title}</span>}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete GIF ${g.title}`}
                      title="Remove GIF"
                      className="tweb-media-tile-delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteGif(g.gifId);
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Authentic Telegram Bottom Navigation Bar */}
      <div className="tweb-emoticon-tabs" role="tablist" aria-label="Expression switcher">
        <div className="tweb-emoticon-tabs-group">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'emojis'}
            data-active={activeTab === 'emojis' ? 'true' : 'false'}
            data-testid="tg-tab-emojis"
            className="tweb-emoticon-tab-btn"
            title="Emoji"
            onClick={() => onChangeTab('emojis')}
          >
            <Smile size={18} />
            <span>Emoji</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'stickers'}
            data-active={activeTab === 'stickers' ? 'true' : 'false'}
            data-testid="tg-tab-stickers"
            className="tweb-emoticon-tab-btn"
            title="Stickers"
            onClick={() => onChangeTab('stickers')}
          >
            <Sticker size={18} />
            <span>Stickers</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'gifs'}
            data-active={activeTab === 'gifs' ? 'true' : 'false'}
            data-testid="tg-tab-gifs"
            className="tweb-emoticon-tab-btn"
            title="GIFs"
            onClick={() => onChangeTab('gifs')}
          >
            <Film size={18} />
            <span>GIFs</span>
          </button>
        </div>

        {activeTab === 'emojis' && (
          <button
            type="button"
            aria-label="Delete last character"
            title="Backspace"
            data-testid="tg-emoji-backspace"
            disabled={!composerHasText}
            onClick={onBackspace}
            className="tweb-emoticon-backspace-btn"
          >
            <Delete size={18} />
          </button>
        )}
      </div>
    </motion.div>
  );
}

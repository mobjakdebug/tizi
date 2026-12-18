import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Film, Plus, Search, Sparkles, X } from 'lucide-react';
import type { GifItem, StickerItem } from '../../shared/types';
import type { EmojiCategoryData, EmojiEntry, EmojiIndex } from './emojiPickerIndex';

export type ExpressionTab = 'emojis' | 'stickers' | 'gifs';

interface TelegramEmojiPickerProps {
  mode: ExpressionTab;
  onModeChange: (mode: ExpressionTab) => void;
  onSelectEmoji: (emoji: string) => void;
  stickers: StickerItem[];
  gifs: GifItem[];
  onSelectSticker: (sticker: StickerItem) => void;
  onSelectGif: (gif: GifItem) => void;
  onDeleteSticker: (stickerId: string) => void;
  onDeleteGif: (gifId: string) => void;
  onUploadSticker: () => void;
  onUploadGif: () => void;
}

const RECENT_LIMIT = 32;
const RECENT_CATEGORY_ID = 'recent';
let recentEmojis: string[] = [];

function rememberEmoji(emoji: string) {
  recentEmojis = [emoji, ...recentEmojis.filter((item) => item !== emoji)].slice(0, RECENT_LIMIT);
}

function isImageSource(value: string) {
  return value.startsWith('data:') || value.startsWith('http') || value.startsWith('/');
}

function EmojiButton({ entry, onSelect }: { entry: EmojiEntry; onSelect: (emoji: string) => void }) {
  return (
    <button
      type="button"
      className="tg-emoji-btn"
      title={`:${entry.shortcode}:`}
      aria-label={entry.label}
      // Keep focus (and caret position) in the message composer while picking.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onSelect(entry.emoji)}
    >
      {entry.emoji}
    </button>
  );
}

function EmojiGrid({
  emojis,
  index,
  onSelect,
}: {
  emojis: string[];
  index: EmojiIndex;
  onSelect: (emoji: string) => void;
}) {
  return (
    <div className="tg-emoji-grid">
      {emojis.map((emoji) => {
        const entry = index.entries.get(emoji);
        if (!entry) return null;
        return <EmojiButton key={emoji} entry={entry} onSelect={onSelect} />;
      })}
    </div>
  );
}

export function TelegramEmojiPicker({
  mode,
  onModeChange,
  onSelectEmoji,
  stickers,
  gifs,
  onSelectSticker,
  onSelectGif,
  onDeleteSticker,
  onDeleteGif,
  onUploadSticker,
  onUploadGif,
}: TelegramEmojiPickerProps) {
  const [data, setData] = useState<{ index: EmojiIndex; search: (query: string) => EmojiEntry[] } | null>(null);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState(RECENT_CATEGORY_ID);
  const [recent, setRecent] = useState<string[]>(recentEmojis);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pendingScrollRef = useRef<string | null>(null);

  // Emoji metadata is a sizeable chunk, so it is only fetched when the picker opens.
  useEffect(() => {
    let cancelled = false;
    void import('./emojiPickerData').then(({ getEmojiIndex, searchEmojis }) => {
      if (cancelled) return;
      const loadedIndex = getEmojiIndex();
      setData({
        index: loadedIndex,
        search: (value: string) => searchEmojis(loadedIndex, value),
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const index = data?.index ?? null;

  const results = useMemo(() => {
    if (!data || !query.trim()) return null;
    return data.search(query);
  }, [data, query]);

  const sections = useMemo(() => {
    if (!index) return [];
    const list: Array<{ id: string; label: string; emojis: string[] }> = [];
    if (recent.length > 0) {
      list.push({ id: RECENT_CATEGORY_ID, label: 'Recent', emojis: recent });
    }
    index.categories.forEach((category: EmojiCategoryData) => {
      list.push({ id: category.id, label: category.label, emojis: category.emojis });
    });
    return list;
  }, [index, recent]);

  const scrollToCategory = (categoryId: string) => {
    const container = scrollRef.current;
    const section = sectionRefs.current[categoryId];
    if (!container || !section) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    container.scrollTo({ top: section.offsetTop, behavior: reduceMotion ? 'auto' : 'smooth' });
    setActiveCategory(categoryId);
  };

  const handleSelectEmoji = (emoji: string) => {
    rememberEmoji(emoji);
    setRecent([...recentEmojis]);
    onSelectEmoji(emoji);
  };

  const handleCategoryClick = (categoryId: string) => {
    if (mode !== 'emojis') {
      pendingScrollRef.current = categoryId;
      onModeChange('emojis');
      return;
    }
    setQuery('');
    scrollToCategory(categoryId);
  };

  useEffect(() => {
    if (mode !== 'emojis' || !index || !pendingScrollRef.current) return;
    const categoryId = pendingScrollRef.current;
    pendingScrollRef.current = null;
    if (query) setQuery('');
    requestAnimationFrame(() => scrollToCategory(categoryId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, index]);

  const handleScroll = () => {
    const container = scrollRef.current;
    if (!container || results) return;

    let current = sections[0]?.id ?? RECENT_CATEGORY_ID;
    for (const section of sections) {
      const node = sectionRefs.current[section.id];
      if (node && node.offsetTop <= container.scrollTop + 24) current = section.id;
    }
    if (current !== activeCategory) setActiveCategory(current);
  };

  const isEmojiMode = mode === 'emojis';

  return (
    <div className="tg-emoji-picker" role="dialog" aria-label="Emoji and stickers">
      <div className="tg-emoji-picker-header no-scrollbar">
        <div className="tg-emoji-picker-categories">
          {index && recent.length > 0 && (
            <button
              type="button"
              className="tg-emoji-cat"
              title="Recent"
              aria-label="Recent emoji"
              aria-current={isEmojiMode && activeCategory === RECENT_CATEGORY_ID ? 'true' : undefined}
              data-active={isEmojiMode && activeCategory === RECENT_CATEGORY_ID && !results}
              onClick={() => handleCategoryClick(RECENT_CATEGORY_ID)}
            >
              <Clock size={18} />
            </button>
          )}
          {index?.categories.map((category) => (
            <button
              key={category.id}
              type="button"
              className="tg-emoji-cat"
              title={category.label}
              aria-label={category.label}
              aria-current={isEmojiMode && activeCategory === category.id ? 'true' : undefined}
              data-active={isEmojiMode && activeCategory === category.id && !results}
              onClick={() => handleCategoryClick(category.id)}
            >
              {category.icon}
            </button>
          ))}
        </div>
        <span className="tg-emoji-picker-divider" aria-hidden="true" />
        <div className="tg-emoji-picker-modes">
          <button
            type="button"
            className="tg-emoji-cat"
            title="Stickers"
            aria-label="Stickers"
            aria-pressed={mode === 'stickers'}
            data-active={mode === 'stickers'}
            onClick={() => onModeChange('stickers')}
          >
            <Sparkles size={18} />
          </button>
          <button
            type="button"
            className="tg-emoji-cat"
            title="GIFs"
            aria-label="GIFs"
            aria-pressed={mode === 'gifs'}
            data-active={mode === 'gifs'}
            onClick={() => onModeChange('gifs')}
          >
            <Film size={18} />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="tg-emoji-picker-main" onScroll={handleScroll}>
        {isEmojiMode ? (
          <>
            <div className="tg-emoji-search">
              <Search size={18} className="tg-emoji-search-icon" />
              <input
                type="text"
                dir="auto"
                className="tg-emoji-search-input"
                placeholder="Search emoji"
                aria-label="Search emoji"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && query) {
                    e.stopPropagation();
                    setQuery('');
                  }
                }}
              />
              {query && (
                <button
                  type="button"
                  className="tg-emoji-search-clear"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {!index ? (
              <div className="tg-picker-loading" role="status" aria-label="Loading emoji" />
            ) : results ? (
              results.length > 0 ? (
                <EmojiGrid emojis={results.map((entry) => entry.emoji)} index={index} onSelect={handleSelectEmoji} />
              ) : (
                <p className="tg-picker-empty">No emoji found</p>
              )
            ) : (
              sections.map((section) => (
                <div
                  key={section.id}
                  ref={(node) => {
                    sectionRefs.current[section.id] = node;
                  }}
                  className="tg-emoji-section"
                >
                  <h3 className="tg-emoji-section-title">{section.label}</h3>
                  <EmojiGrid emojis={section.emojis} index={index} onSelect={handleSelectEmoji} />
                </div>
              ))
            )}
          </>
        ) : mode === 'stickers' ? (
          <div className="tg-picker-panel">
            {stickers.length === 0 ? (
              <p className="tg-picker-empty">No stickers yet</p>
            ) : (
              <div className="tg-picker-sticker-grid">
                {stickers.map((sticker) => (
                  <div key={sticker.stickerId} className="tg-picker-media-cell">
                    <button
                      type="button"
                      className="tg-picker-media-btn"
                      title={sticker.name}
                      aria-label={sticker.name}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onSelectSticker(sticker)}
                    >
                      {sticker.url || isImageSource(sticker.svgOrUrl) ? (
                        <img src={sticker.url || sticker.svgOrUrl} alt={sticker.name} />
                      ) : (
                        <span className="tg-picker-emoji-glyph">{sticker.svgOrUrl}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      className="tg-picker-delete"
                      aria-label={`Delete sticker ${sticker.name}`}
                      onClick={() => onDeleteSticker(sticker.stickerId)}
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button type="button" className="tg-picker-action" onClick={onUploadSticker}>
              <Plus size={16} />
              <span>Upload Sticker</span>
            </button>
          </div>
        ) : (
          <div className="tg-picker-panel">
            {gifs.length === 0 ? (
              <p className="tg-picker-empty">No GIFs yet</p>
            ) : (
              <div className="tg-picker-gif-grid">
                {gifs.map((gif) => (
                  <div key={gif.gifId} className="tg-picker-media-cell">
                    <button
                      type="button"
                      className="tg-picker-media-btn"
                      title={gif.title}
                      aria-label={gif.title}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onSelectGif(gif)}
                    >
                      <img src={gif.previewUrl || gif.url} alt={gif.title} />
                    </button>
                    <button
                      type="button"
                      className="tg-picker-delete"
                      aria-label={`Delete GIF ${gif.title}`}
                      onClick={() => onDeleteGif(gif.gifId)}
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button type="button" className="tg-picker-action" onClick={onUploadGif}>
              <Plus size={16} />
              <span>Upload GIF</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

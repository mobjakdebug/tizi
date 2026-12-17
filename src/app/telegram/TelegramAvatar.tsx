import React, { useEffect, useState } from 'react';
import { nameInitials } from '../utils/common';
import { getTelegramAvatarGradient } from './telegramTheme';

interface TelegramAvatarProps {
  name: string;
  seed?: string;
  avatarUrl?: string;
  avatarColor?: string;
  size?: number;
  online?: boolean;
  isGroup?: boolean;
  squareRadius?: number;
  ringColor?: string;
}

export function TelegramAvatar({
  name,
  seed,
  avatarUrl,
  avatarColor,
  size = 48,
  online = false,
  squareRadius,
  ringColor = 'var(--tg-bg-primary, #212121)',
}: TelegramAvatarProps) {
  const [failedImage, setFailedImage] = useState(false);
  useEffect(() => setFailedImage(false), [avatarUrl]);
  const showImage = Boolean(avatarUrl && !failedImage);
  const gradient = avatarColor
    ? `linear-gradient(135deg, ${avatarColor} 0%, ${avatarColor}CC 100%)`
    : getTelegramAvatarGradient(seed || name);
  const borderRadius = squareRadius !== undefined ? `${squareRadius}px` : '50%';
  const dotSize = Math.max(10, Math.round(size * 0.25));

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: size,
          height: size,
          borderRadius,
          overflow: 'hidden',
          background: showImage ? 'var(--tg-bg-hover)' : gradient,
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 700,
          fontSize: Math.max(12, Math.round(size * 0.36)),
          letterSpacing: '-0.02em',
          userSelect: 'none',
        }}
      >
        {showImage ? (
          <img
            src={avatarUrl}
            alt={name}
            width={size}
            height={size}
            loading="lazy"
            onError={() => setFailedImage(true)}
            referrerPolicy="no-referrer"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <span>{nameInitials(name || '?', 2).toUpperCase()}</span>
        )}
      </div>

      {online && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: -1,
            bottom: -1,
            width: dotSize,
            height: dotSize,
            borderRadius: '50%',
            backgroundColor: '#31B545',
            border: `2px solid ${ringColor}`,
          }}
        />
      )}
    </div>
  );
}

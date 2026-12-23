import { useState } from 'react';
import { Layers } from 'lucide-react';
import { CLUB_IMAGES } from '../data/clubAssets';
import type { ImageKey } from '../types';

interface ClubImageProps {
  imageKey: ImageKey;
  alt?: string;
  className?: string;
  fallbackTitle?: string;
}

export function ClubImage({
  imageKey,
  alt,
  className = 'w-full h-full object-cover',
  fallbackTitle = 'KKU Startup',
}: ClubImageProps) {
  const [failed, setFailed] = useState(false);

  if (imageKey === 'none' || failed) {
    return (
      <div
        className={`bg-gradient-to-br from-[#FAF3F3] via-[#F7E8E8] to-[#F2DADA] flex flex-col items-center justify-center p-6 text-center ${className}`}
        role="img"
        aria-label={alt || fallbackTitle}
      >
        <div className="w-10 h-10 rounded-lg bg-white/90 border border-[#E7CFCF] flex items-center justify-center mb-3 text-[#B91C26]">
          <Layers className="w-5 h-5" />
        </div>
        <p className="font-display text-sm font-semibold text-[#1A1617] max-w-[200px] leading-snug">
          {fallbackTitle}
        </p>
        <p className="text-xs text-[#625A5C] mt-1">KKU Startup · มหาวิทยาลัยขอนแก่น</p>
      </div>
    );
  }

  const asset = CLUB_IMAGES[imageKey];

  return (
    <img
      src={asset.src}
      alt={alt || asset.alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}

import React, { useEffect, useState } from 'react';
import { getResponsiveImageSources } from '../../lib/imageOptimizer';

interface OptimizedImageProps {
  src: string;
  alt: string;
  widths?: number[];
  sizes?: string;
  quality?: number;
  width?: number;
  height?: number;
  loading?: 'eager' | 'lazy';
  decoding?: 'sync' | 'async' | 'auto';
  fetchPriority?: 'high' | 'low' | 'auto';
  className?: string;
  pictureClassName?: string;
  onError?: () => void;
}

export default function OptimizedImage({
  src,
  alt,
  widths = [480, 800],
  sizes = '(max-width: 767px) 100vw, 400px',
  quality = 76,
  width,
  height,
  loading = 'lazy',
  decoding = 'async',
  fetchPriority,
  className = '',
  pictureClassName = 'block w-full h-full',
  onError,
}: OptimizedImageProps) {
  const [fallbackToOriginal, setFallbackToOriginal] = useState(false);

  useEffect(() => {
    setFallbackToOriginal(false);
  }, [src]);

  const sources = getResponsiveImageSources(src, widths, quality);

  if (!fallbackToOriginal && sources.hasResponsiveSources) {
    return (
      <picture className={pictureClassName}>
        {sources.avifSrcSet && (
          <source type="image/avif" srcSet={sources.avifSrcSet} sizes={sizes} />
        )}
        {sources.webpSrcSet && (
          <source type="image/webp" srcSet={sources.webpSrcSet} sizes={sizes} />
        )}
        <img
          src={sources.fallbackSrc}
          alt={alt}
          width={width}
          height={height}
          loading={loading}
          decoding={decoding}
          fetchPriority={fetchPriority}
          referrerPolicy="no-referrer"
          onError={() => setFallbackToOriginal(true)}
          className={className}
        />
      </picture>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      decoding={decoding}
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={onError}
      className={className}
    />
  );
}

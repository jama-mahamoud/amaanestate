import { slugifyMarketSegment } from './globalMarkets';

export const OG_SOCIAL_IMAGE_WIDTH = 1200;
export const OG_SOCIAL_IMAGE_HEIGHT = 630;
export const OG_SOCIAL_IMAGE_MIME = 'image/jpeg';
export const OG_SOCIAL_IMAGE_MAX_INPUT_BYTES = 25 * 1024 * 1024;
export const OG_SOCIAL_IMAGE_MAX_OUTPUT_BYTES = 4.5 * 1024 * 1024;

const SUPPORTED_INPUT_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export interface CenterCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface OptimizedSocialImageResult {
  file: File;
  width: number;
  height: number;
  mimeType: 'image/jpeg';
  sizeBytes: number;
  originalSizeBytes: number;
  originalWidth: number;
  originalHeight: number;
}

export function isSupportedSocialUploadFile(file: Pick<File, 'type' | 'name'>): boolean {
  const mime = (file.type || '').toLowerCase().trim();
  if (mime) {
    return SUPPORTED_INPUT_MIMES.has(mime);
  }
  return /\.(jpe?g|png|webp|avif)$/i.test(file.name || '');
}

/**
 * Computes a distortion-free cover crop rectangle matching targetWidth / targetHeight (1200 / 630).
 */
export function computeCenterCropRect(
  srcWidth: number,
  srcHeight: number,
  targetWidth = OG_SOCIAL_IMAGE_WIDTH,
  targetHeight = OG_SOCIAL_IMAGE_HEIGHT
): CenterCropRect {
  if (!Number.isFinite(srcWidth) || !Number.isFinite(srcHeight) || srcWidth <= 0 || srcHeight <= 0) {
    throw new Error('Invalid image dimensions.');
  }

  const targetRatio = targetWidth / targetHeight;
  const srcRatio = srcWidth / srcHeight;

  if (srcRatio > targetRatio) {
    const sw = Math.max(1, Math.min(srcWidth, Math.round(srcHeight * targetRatio)));
    const sx = Math.max(0, Math.floor((srcWidth - sw) / 2));
    return { sx, sy: 0, sw, sh: srcHeight };
  }

  const sh = Math.max(1, Math.min(srcHeight, Math.round(srcWidth / targetRatio)));
  const sy = Math.max(0, Math.floor((srcHeight - sh) / 2));
  return { sx: 0, sy, sw: srcWidth, sh };
}

export function buildOptimizedSocialImageFilename(hint?: string | null): string {
  const stripped = String(hint || '').replace(/\.[^.]+$/, '').replace(/-1200x630$/i, '');
  const safeBase = slugifyMarketSegment(stripped) || 'comparison-social-preview';
  return `${safeBase.slice(0, 80)}-1200x630.jpg`;
}

async function decodeImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => {
        if (typeof bitmap.close === 'function') bitmap.close();
      },
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image file.'));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Browser image compression failed.'));
          return;
        }
        resolve(blob);
      },
      OG_SOCIAL_IMAGE_MIME,
      quality
    );
  });
}

/**
 * Automatically center-crops without distortion, resizes to exact 1200 × 630 pixels,
 * and compresses as an optimized JPEG suitable for Facebook, LinkedIn, X, and Open Graph.
 */
export async function optimizeImageForSocialOg(
  file: File,
  slugOrNameHint?: string | null
): Promise<OptimizedSocialImageResult> {
  if (!isSupportedSocialUploadFile(file)) {
    throw new Error('Supported image formats: JPG, PNG, WebP, or AVIF.');
  }
  if (file.size > OG_SOCIAL_IMAGE_MAX_INPUT_BYTES) {
    throw new Error('Source image file size must be 25 MB or less.');
  }

  const decoded = await decodeImageSource(file);
  try {
    const { width: srcW, height: srcH, source } = decoded;
    const crop = computeCenterCropRect(srcW, srcH, OG_SOCIAL_IMAGE_WIDTH, OG_SOCIAL_IMAGE_HEIGHT);

    // Stage 1: Extract exact center-cropped region onto a white-backed canvas
    let workingCanvas = document.createElement('canvas');
    workingCanvas.width = crop.sw;
    workingCanvas.height = crop.sh;
    const cropCtx = workingCanvas.getContext('2d');
    if (!cropCtx) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    cropCtx.fillStyle = '#FFFFFF';
    cropCtx.fillRect(0, 0, crop.sw, crop.sh);
    cropCtx.imageSmoothingEnabled = true;
    cropCtx.imageSmoothingQuality = 'high';
    cropCtx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.sw, crop.sh);

    // Stage 2: Progressive halving for crisp text/screenshot downscaling before final 1200×630 pass
    let curW = crop.sw;
    let curH = crop.sh;
    while (curW * 0.5 > OG_SOCIAL_IMAGE_WIDTH && curH * 0.5 > OG_SOCIAL_IMAGE_HEIGHT) {
      const nextW = Math.max(OG_SOCIAL_IMAGE_WIDTH, Math.round(curW * 0.5));
      const nextH = Math.max(OG_SOCIAL_IMAGE_HEIGHT, Math.round(curH * 0.5));
      const stepCanvas = document.createElement('canvas');
      stepCanvas.width = nextW;
      stepCanvas.height = nextH;
      const stepCtx = stepCanvas.getContext('2d');
      if (!stepCtx) break;
      stepCtx.fillStyle = '#FFFFFF';
      stepCtx.fillRect(0, 0, nextW, nextH);
      stepCtx.imageSmoothingEnabled = true;
      stepCtx.imageSmoothingQuality = 'high';
      stepCtx.drawImage(workingCanvas, 0, 0, curW, curH, 0, 0, nextW, nextH);
      workingCanvas = stepCanvas;
      curW = nextW;
      curH = nextH;
    }

    // Stage 3: Final exact 1200 × 630 JPEG canvas
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = OG_SOCIAL_IMAGE_WIDTH;
    finalCanvas.height = OG_SOCIAL_IMAGE_HEIGHT;
    const finalCtx = finalCanvas.getContext('2d');
    if (!finalCtx) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    finalCtx.fillStyle = '#FFFFFF';
    finalCtx.fillRect(0, 0, OG_SOCIAL_IMAGE_WIDTH, OG_SOCIAL_IMAGE_HEIGHT);
    finalCtx.imageSmoothingEnabled = true;
    finalCtx.imageSmoothingQuality = 'high';
    finalCtx.drawImage(
      workingCanvas,
      0,
      0,
      curW,
      curH,
      0,
      0,
      OG_SOCIAL_IMAGE_WIDTH,
      OG_SOCIAL_IMAGE_HEIGHT
    );

    // Encode JPEG cleanly within bucket size limits while preserving visual sharpness
    let quality = 0.88;
    let blob = await canvasToJpegBlob(finalCanvas, quality);
    while (blob.size > OG_SOCIAL_IMAGE_MAX_OUTPUT_BYTES && quality > 0.65) {
      quality = Number((quality - 0.06).toFixed(2));
      blob = await canvasToJpegBlob(finalCanvas, quality);
    }

    const fileName = buildOptimizedSocialImageFilename(slugOrNameHint || file.name);
    const optimizedFile = new File([blob], fileName, {
      type: OG_SOCIAL_IMAGE_MIME,
      lastModified: Date.now(),
    });

    return {
      file: optimizedFile,
      width: OG_SOCIAL_IMAGE_WIDTH,
      height: OG_SOCIAL_IMAGE_HEIGHT,
      mimeType: OG_SOCIAL_IMAGE_MIME,
      sizeBytes: optimizedFile.size,
      originalSizeBytes: file.size,
      originalWidth: srcW,
      originalHeight: srcH,
    };
  } finally {
    decoded.cleanup();
  }
}

export const DEFAULT_EDITORIAL_IMAGE_ALT = 'Editorial real estate illustration';

export function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function deriveSafeImageAltText(params: {
  alt?: string | null;
  title?: string | null;
  ariaHidden?: boolean;
  fallback?: string;
}): string {
  if (params.ariaHidden) {
    return '';
  }
  const cleanAlt = (params.alt || '').trim();
  if (cleanAlt) {
    return cleanAlt;
  }
  const cleanTitle = (params.title || '').trim();
  if (cleanTitle) {
    return cleanTitle;
  }
  return params.fallback || DEFAULT_EDITORIAL_IMAGE_ALT;
}

export function enhanceEditorialHtmlAccessibility(
  rawHtml: string,
  options?: {
    resolveImageSrc?: (src: string) => string;
    stripInternalBlankTarget?: boolean;
  }
): string {
  if (!rawHtml) return '';

  // Prevent duplicate H1 tags inside article body HTML by downgrading them to H2
  let processed = rawHtml
    .replace(/<h1(\b[^>]*)>/gi, '<h2$1>')
    .replace(/<\/h1>/gi, '</h2>');

  if (options?.stripInternalBlankTarget !== false) {
    processed = processed.replace(
      /<a\s+([^>]*?)href=["']([^"']+)["']([^>]*)>/gi,
      (_match, before: string, href: string, after: string) => {
        const isInternal =
          href.startsWith('/') ||
          /^https?:\/\/(www\.)?amaanestate\.com(\/|$|#|\?)/i.test(href.trim());
        if (!isInternal) {
          return `<a ${before}href="${href}"${after}>`;
        }
        const cleanedBefore = before
          .replace(/\s*target=["']_blank["']/gi, '')
          .replace(/\s*rel=["'][^"']*["']/gi, '');
        const cleanedAfter = after
          .replace(/\s*target=["']_blank["']/gi, '')
          .replace(/\s*rel=["'][^"']*["']/gi, '');
        return `<a ${cleanedBefore}href="${href}"${cleanedAfter}>`.replace(/\s+>/g, '>');
      }
    );
  }

  // Ensure table column headers carry scope="col" when no explicit scope is set
  processed = processed.replace(/<th(\b[^>]*)>/gi, (match, attrs: string) => {
    if (/\bscope\s*=/i.test(attrs)) {
      return match;
    }
    return `<th scope="col"${attrs}>`;
  });

  // Ensure inline editorial HTML images have safe alt text, resolved URL, and lazy/async decoding
  processed = processed.replace(/<img\b([^>]*)>/gi, (_match, rawAttrs: string) => {
    let attrs = rawAttrs;

    if (options?.resolveImageSrc) {
      attrs = attrs.replace(
        /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i,
        (_srcMatch, dqSrc?: string, sqSrc?: string) => {
          const originalSrc = dqSrc ?? sqSrc ?? '';
          const resolved = options.resolveImageSrc!(originalSrc);
          return `src="${escapeHtmlAttribute(resolved)}"`;
        }
      );
    }

    const isAriaHidden = /\baria-hidden\s*=\s*(?:"true"|'true'|true)/i.test(attrs);
    const titleMatch = attrs.match(/\btitle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const altMatch = attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const existingTitle = titleMatch ? (titleMatch[1] ?? titleMatch[2] ?? '') : '';
    const existingAlt = altMatch ? (altMatch[1] ?? altMatch[2] ?? '') : '';

    if (!isAriaHidden) {
      const safeAlt = deriveSafeImageAltText({
        alt: existingAlt,
        title: existingTitle,
      });
      const altAttr = `alt="${escapeHtmlAttribute(safeAlt)}"`;
      if (altMatch) {
        if (!existingAlt.trim()) {
          attrs = attrs.replace(/\balt\s*=\s*(?:"[^"]*"|'[^']*')/i, altAttr);
        }
      } else {
        attrs = `${attrs} ${altAttr}`;
      }
    }

    if (!/\bloading\s*=/i.test(attrs)) {
      attrs = `${attrs} loading="lazy"`;
    }
    if (!/\bdecoding\s*=/i.test(attrs)) {
      attrs = `${attrs} decoding="async"`;
    }

    const normalizedAttrs = attrs.trim().replace(/\s*\/\s*$/, '').trim();
    return normalizedAttrs ? `<img ${normalizedAttrs}>` : '<img>';
  });

  return processed;
}

import type { AnnouncementDetails, CommunityMediaItem, CommunityPost, PortfolioItem } from '../types';

export const OC_MEDIA_PREFIX = 'OC_MEDIA_V1:';
export const MAX_INLINE_VIDEO_BYTES = 4 * 1024 * 1024; // 4 MB fallback limit when no Storage bucket is configured
export const MAX_STORAGE_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB upload limit when Storage bucket is configured
export const MAX_POST_IMAGES = 10;
export const MAX_PORTFOLIO_IMAGES = 12;
export const MAX_AD_IMAGES = 6;
const AD_MEDIA_DELIMITER = '\n\n[[OC_AD_MEDIA_V1]]';

function sanitizeAdDetails(details?: AnnouncementDetails): AnnouncementDetails {
  if (!details || typeof details !== 'object') return {};
  const out: AnnouncementDetails = {};
  if (details.price?.trim()) out.price = details.price.trim();
  if (details.location?.trim()) out.location = details.location.trim();
  if (details.deliveryMode?.trim()) out.deliveryMode = details.deliveryMode.trim();
  if (details.turnaround?.trim()) out.turnaround = details.turnaround.trim();
  if (details.availability?.trim()) out.availability = details.availability.trim();
  if (details.website?.trim()) out.website = details.website.trim();
  if (Array.isArray(details.highlights)) {
    const clean = details.highlights.map(h => String(h || '').trim()).filter(Boolean).slice(0, 12);
    if (clean.length > 0) out.highlights = clean;
  }
  return out;
}

export function encodeAnnouncementDescription(
  desc: string,
  media?: CommunityMediaItem[],
  details?: AnnouncementDetails
): string {
  const cleanDesc = (desc || '').trim();
  const validMedia = Array.isArray(media)
    ? media
        .filter(item => item && typeof item.url === 'string' && item.url.trim().length > 0)
        .map(item => ({
          id: item.id,
          type: item.type === 'video' ? 'video' : 'image',
          url: item.url,
          ...(item.name ? { name: item.name } : {}),
          ...(item.mimeType ? { mimeType: item.mimeType } : {}),
        }))
    : [];
  const cleanDetails = sanitizeAdDetails(details);
  const hasDetails = Object.keys(cleanDetails).length > 0;

  if (validMedia.length === 0 && !hasDetails) return cleanDesc;

  if (!hasDetails) {
    return `${cleanDesc}${AD_MEDIA_DELIMITER}${JSON.stringify(validMedia)}`;
  }

  return `${cleanDesc}${AD_MEDIA_DELIMITER}${JSON.stringify({
    v: 2,
    media: validMedia,
    details: cleanDetails,
  })}`;
}

export function decodeAnnouncementDescription(rawDesc?: string | null): {
  desc: string;
  media: CommunityMediaItem[];
  details: AnnouncementDetails;
} {
  const raw = typeof rawDesc === 'string' ? rawDesc : '';
  const idx = raw.indexOf(AD_MEDIA_DELIMITER);
  if (idx === -1) {
    return { desc: raw, media: [], details: {} };
  }
  const cleanDesc = raw.slice(0, idx).trim();
  const jsonPart = raw.slice(idx + AD_MEDIA_DELIMITER.length).trim();

  const normalizeMedia = (arr: unknown): CommunityMediaItem[] => {
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((item: any) => item && typeof item.url === 'string' && item.url.trim().length > 0)
      .map((item: any, i: number) => ({
        id: String(item.id || `ad_media_${i}`),
        type: item.type === 'video' ? 'video' : 'image',
        url: String(item.url),
        name: item.name ? String(item.name) : undefined,
        mimeType: item.mimeType ? String(item.mimeType) : undefined,
      }));
  };

  try {
    const parsed = JSON.parse(jsonPart);
    if (Array.isArray(parsed)) {
      return { desc: cleanDesc, media: normalizeMedia(parsed), details: {} };
    }
    if (parsed && typeof parsed === 'object') {
      return {
        desc: cleanDesc,
        media: normalizeMedia((parsed as any).media),
        details: sanitizeAdDetails((parsed as any).details),
      };
    }
  } catch {
    // Ignore malformed trailing marker
  }
  return { desc: cleanDesc, media: [], details: {} };
}

export function parseCommunityMedia(rawImage?: string | null, explicitMedia?: CommunityMediaItem[]): CommunityMediaItem[] {
  if (Array.isArray(explicitMedia) && explicitMedia.length > 0) {
    return explicitMedia.filter(item => item && typeof item.url === 'string' && item.url.trim().length > 0);
  }
  const raw = typeof rawImage === 'string' ? rawImage.trim() : '';
  if (!raw) return [];

  if (raw.startsWith(OC_MEDIA_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(OC_MEDIA_PREFIX.length));
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item: any) => item && typeof item.url === 'string' && item.url.trim().length > 0)
          .map((item: any, idx: number) => ({
            id: String(item.id || `media_${idx}`),
            type: item.type === 'video' ? 'video' : 'image',
            url: String(item.url),
            name: item.name ? String(item.name) : undefined,
            mimeType: item.mimeType ? String(item.mimeType) : undefined,
          }));
      }
    } catch {
      return [];
    }
  }

  if (raw.startsWith('data:video/') || /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(raw)) {
    return [{ id: 'legacy_video', type: 'video', url: raw }];
  }

  return [{ id: 'legacy_image', type: 'image', url: raw }];
}

export function serializeCommunityMedia(media: CommunityMediaItem[], fallbackImage?: string): string {
  const valid = Array.isArray(media)
    ? media.filter(item => item && typeof item.url === 'string' && item.url.trim().length > 0)
    : [];

  if (valid.length === 0) {
    return (fallbackImage || '').trim();
  }

  if (valid.length === 1 && valid[0].type === 'image') {
    return valid[0].url;
  }

  return `${OC_MEDIA_PREFIX}${JSON.stringify(
    valid.map(item => ({
      id: item.id,
      type: item.type,
      url: item.url,
      ...(item.name ? { name: item.name } : {}),
      ...(item.mimeType ? { mimeType: item.mimeType } : {}),
    }))
  )}`;
}

export function getPostMedia(post: CommunityPost): CommunityMediaItem[] {
  return parseCommunityMedia(post.image, post.media);
}

export function getPortfolioMedia(item: PortfolioItem): CommunityMediaItem[] {
  if (Array.isArray(item.media) && item.media.length > 0) {
    return item.media.filter(m => m && typeof m.url === 'string' && m.url.trim().length > 0);
  }
  return parseCommunityMedia(item.image);
}

export function getEmbedVideoUrl(url: string): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null;

  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${encodeURIComponent(v)}`;
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return `https://www.youtube.com/embed/${encodeURIComponent(parts[1])}`;
      }
    }

    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      if (id) return `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
    }

    if (host === 'vimeo.com') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      if (id && /^\d+$/.test(id)) {
        return `https://player.vimeo.com/video/${id}`;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function isDirectVideoUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (trimmed.startsWith('data:video/') || trimmed.startsWith('blob:')) return true;
  if (/\.(mp4|webm|mov|m4v|ogg|ogv)(\?.*)?$/i.test(trimmed)) return true;
  if (/\.(jpg|jpeg|png|gif|webp|svg|avif)(\?.*)?$/i.test(trimmed)) return false;
  return trimmed.includes('/storage/v1/object/') && /\/posts\/|video/i.test(trimmed);
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(timestamp).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getInitials(name: string): string {
  const parts = (name || 'M').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'M';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export { safeUrl } from '../url.js';

const VIDEO_ID = /^[\w-]{11}$/;

export function videoId(raw: string | undefined): string | null {
  const value = (raw ?? '').trim();
  return VIDEO_ID.test(value) ? value : null;
}

export function embedSrc(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

const EMBED_PATH = /^\/(?:embed|v|shorts|live)\/([\w-]{11})$/;

export function youtubeId(raw: string | undefined): string | null {
  const value = (raw ?? '').trim();
  if (value === '') return null;
  try {
    const url = new URL(value, 'https://youtube.com');
    const host = url.hostname.toLowerCase();
    if (host === 'youtu.be') return videoId(url.pathname.slice(1));
    if (
      !['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(
        host,
      )
    )
      return null;
    if (url.pathname === '/watch') return videoId(url.searchParams.get('v') ?? undefined);
    const matched = EMBED_PATH.exec(url.pathname);
    return matched ? videoId(matched[1]) : null;
  } catch {
    return null;
  }
}

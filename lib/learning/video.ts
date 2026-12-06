// Unlisted YouTube videos are the only supported embed. Self-hosted video is
// deliberately out of scope to keep the deployment resource-light.
const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
]);

const PATH_PREFIXES = new Set(["embed", "shorts", "live", "v"]);

// Accepts a bare 11-character video id or a YouTube URL (watch, youtu.be,
// embed, shorts, live) and returns the id. Unknown hosts and malformed values
// return null so the caller can reject them.
export function parseYouTubeVideoId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (YOUTUBE_ID_PATTERN.test(value)) return value;

  let url: URL;
  try {
    url = new URL(value.includes("://") ? value : `https://${value}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return YOUTUBE_ID_PATTERN.test(id) ? id : null;
  }

  if (!YOUTUBE_HOSTS.has(host)) return null;

  const queryId = url.searchParams.get("v");
  if (queryId && YOUTUBE_ID_PATTERN.test(queryId)) return queryId;

  const [prefix, id] = url.pathname.split("/").filter(Boolean);
  if (
    prefix &&
    PATH_PREFIXES.has(prefix) &&
    id &&
    YOUTUBE_ID_PATTERN.test(id)
  ) {
    return id;
  }
  return null;
}

export function youTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`;
}

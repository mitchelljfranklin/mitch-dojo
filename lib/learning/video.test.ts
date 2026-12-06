import { describe, expect, it } from "vitest";

import { parseYouTubeVideoId, youTubeEmbedUrl } from "./video";

const ID = "dQw4w9WgXcQ";

describe("parseYouTubeVideoId", () => {
  it("accepts a bare id", () => {
    expect(parseYouTubeVideoId(ID)).toBe(ID);
  });

  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `youtu.be/${ID}`,
  ])("accepts %s", (url) => {
    expect(parseYouTubeVideoId(url)).toBe(ID);
  });

  it("rejects non-YouTube hosts and self-hosted video", () => {
    expect(parseYouTubeVideoId("https://vimeo.com/123456789")).toBeNull();
    expect(parseYouTubeVideoId("https://example.com/video.mp4")).toBeNull();
    expect(parseYouTubeVideoId("https://evil.youtube.com/watch?v=" + ID)).toBe(
      null,
    );
  });

  it("rejects malformed ids and empty input", () => {
    expect(parseYouTubeVideoId("")).toBeNull();
    expect(parseYouTubeVideoId("too-short")).toBeNull();
    expect(
      parseYouTubeVideoId("https://www.youtube.com/watch?v=bad"),
    ).toBeNull();
    expect(parseYouTubeVideoId(`https://www.youtube.com/watch?v=${ID}!`)).toBe(
      null,
    );
  });
});

describe("youTubeEmbedUrl", () => {
  it("uses the privacy-enhanced nocookie host", () => {
    expect(youTubeEmbedUrl(ID)).toBe(
      `https://www.youtube-nocookie.com/embed/${ID}`,
    );
  });
});

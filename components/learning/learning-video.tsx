import { youTubeEmbedUrl } from "@/lib/learning/video";

// Privacy-enhanced YouTube embed for an unlisted video. Only the stored id is
// rendered, and CSP allows only youtube-nocookie.com as a frame origin.
export function LearningVideo({
  videoId,
  title,
}: {
  videoId: string;
  title: string;
}) {
  return (
    <div className="aspect-video w-full overflow-hidden rounded-md border bg-black">
      <iframe
        src={youTubeEmbedUrl(videoId)}
        title={title}
        className="h-full w-full"
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        loading="lazy"
      />
    </div>
  );
}

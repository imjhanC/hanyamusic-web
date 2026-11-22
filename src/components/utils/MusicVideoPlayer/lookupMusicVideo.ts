import type { VideoStreamResponse } from "../../../types";

export class MusicVideoLookupError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "MusicVideoLookupError";
    this.status = status;
  }
}

const headers = {
  Accept: "application/json",
  "ngrok-skip-browser-warning": "true",
  "User-Agent": "HanyaMusic/1.0",
};

const text = (value: unknown) => (typeof value === "string" ? value : "");

const resolveUrl = (apiBaseUrl: string, value: string) => {
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  const base = apiBaseUrl.replace(/\/$/, "");
  return `${base}${value.startsWith("/") ? value : `/${value}`}`;
};

export async function lookupMusicVideo(
  apiBaseUrl: string,
  title: string,
  artist: string,
  mobile: boolean,
): Promise<VideoStreamResponse> {
  const songTitle = title.trim();
  const songArtist = artist.trim();
  if (songTitle.length < 2 || songArtist.length < 2) {
    throw new MusicVideoLookupError(400, "Song title and artist must each be at least 2 characters.");
  }

  const path = mobile ? "/search/exactwithMVMobile/" : "/search/exactwithMV";
  const url = `${apiBaseUrl.replace(/\/$/, "")}${path}?song_title=${encodeURIComponent(songTitle)}&artist=${encodeURIComponent(songArtist)}`;
  const response = await fetch(url, { method: "GET", headers });

  if (response.status === 400) {
    throw new MusicVideoLookupError(400, "Song title and artist must each be at least 2 characters.");
  }
  if (!response.ok) {
    throw new MusicVideoLookupError(
      response.status,
      response.status === 500 ? "Music video search failed." : `Music video search failed (${response.status}).`,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new MusicVideoLookupError(500, "Music video search failed.");
  }

  const row = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const musicVideo = row.music_video === true;
  const thumbnail = text(row.thumbnail_url);

  if (!musicVideo) {
    return {
      music_video: false,
      video_url: "",
      audio_url: "",
      stream_url: "",
      title: text(row.title) || `${songTitle} - ${songArtist}`,
      duration: 0,
      thumbnail_url: thumbnail,
      quality: "",
      stream_type: "",
    };
  }

  const videoUrl = text(row.video_url);
  const audioUrl = text(row.audio_url);
  const streamUrl = resolveUrl(apiBaseUrl, text(row.stream_url));
  const canPlay = mobile ? Boolean(streamUrl || (videoUrl && audioUrl)) : Boolean(videoUrl && audioUrl);
  if (!canPlay) {
    throw new MusicVideoLookupError(500, "Music video stream is missing.");
  }

  return {
    music_video: true,
    video_url: videoUrl,
    audio_url: audioUrl,
    stream_url: streamUrl,
    title: text(row.title),
    duration: typeof row.duration === "number" ? row.duration : 0,
    thumbnail_url: thumbnail,
    quality: text(row.quality),
    stream_type: text(row.stream_type),
    cached: typeof row.cached === "boolean" ? row.cached : undefined,
  };
}

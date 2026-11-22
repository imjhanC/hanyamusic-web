import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Heart } from "lucide-react";
import { rejectIfUnauthorized, SessionExpiredError } from "../credentials/session";
import "./styles/playlist.css";

export interface LikeableSong {
  videoId?: string;
  title: string;
  artist?: string;
  imageUrl?: string;
  duration?: string;
}

interface PlaylistTrack {
  id: number;
  playlist_id: number;
  video_id: string;
  title: string;
  artist: string | null;
  image_url: string | null;
  duration_seconds: number | null;
}

interface LikedPlaylist {
  id: number;
  name: string;
}

interface LikedSongsValue {
  isLoggedIn: boolean;
  isLiked: (song: LikeableSong) => boolean;
  toggle: (song: LikeableSong) => Promise<void>;
  isPending: (song: LikeableSong) => boolean;
}

const LikedSongsContext = createContext<LikedSongsValue | null>(null);

const LIKED_NAME = "liked songs";
const LIKED_EVENT = "hanya-liked-songs-changed";

const authHeaders = (json = false): HeadersInit => ({
  Accept: "application/json",
  Authorization: `Bearer ${localStorage.getItem("access_token") || ""}`,
  "ngrok-skip-browser-warning": "true",
  ...(json ? { "Content-Type": "application/json" } : {}),
});

const publicHeaders = (): HeadersInit => ({
  Accept: "application/json",
  "ngrok-skip-browser-warning": "true",
});

const normalize = (value: string | null | undefined) =>
  (value || "").trim().toLowerCase().replace(/\s+/g, " ");

export const likeKey = (title: string, artist?: string | null) =>
  `${normalize(title)}|${normalize(artist)}`;

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

const youtubeIdFrom = (value?: string | null) => {
  if (!value) return null;
  const text = value.trim();
  if (YOUTUBE_ID.test(text)) return text;
  const match = text.match(/(?:\/vi\/|youtu\.be\/|[?&]v=)([A-Za-z0-9_-]{11})(?=[/?&#]|$)/);
  return match?.[1] ?? null;
};

const isRealVideoId = (videoId?: string) => Boolean(videoId && YOUTUBE_ID.test(videoId.trim()));

const durationSeconds = (duration?: string | number | null) => {
  if (typeof duration === "number" && duration > 0) return Math.round(duration);
  if (typeof duration !== "string" || !duration || duration === "0:00") return null;
  const parts = duration.split(":").map((part) => Number(part));
  if (parts.some((part) => Number.isNaN(part))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
};

const readError = async (response: Response, fallback: string) => {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string" && data.detail.trim()) return data.detail;
    if (Array.isArray(data?.detail)) {
      const message = data.detail.map((item: { msg?: string }) => item?.msg).filter(Boolean).join(", ");
      if (message) return message;
    }
  } catch {
    /* The body was not JSON. */
  }
  return fallback;
};

const cleanTitle = (title: string) =>
  normalize(title)
    .replace(/\((official\s*)?(music\s*)?video\)/g, "")
    .replace(/\[(official\s*)?(music\s*)?video\]/g, "")
    .replace(/official music video/g, "")
    .replace(/official video/g, "")
    .replace(/\((lyrics?|audio|visuali[sz]er)\)/g, "")
    .replace(/\s+/g, " ")
    .trim();

const titlesMatch = (a: string, b: string) => {
  const left = cleanTitle(a);
  const right = cleanTitle(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  if (shorter.length < 4) return false;
  return (
    longer.startsWith(`${shorter} `) ||
    longer.endsWith(` ${shorter}`) ||
    longer.includes(` ${shorter} `) ||
    longer.includes(`- ${shorter}`) ||
    longer.includes(`${shorter} (`) ||
    longer.includes(`${shorter} -`)
  );
};

const artistsMatch = (a?: string | null, b?: string | null) => {
  const left = normalize(a);
  const right = normalize(b);
  if (!left || !right) return true;
  if (left === right) return true;
  if (left.length < 3 || right.length < 3) return false;
  return left.includes(right) || right.includes(left);
};

const sameTrack = (track: PlaylistTrack, song: LikeableSong) => {
  if (isRealVideoId(song.videoId) && isRealVideoId(track.video_id) && track.video_id === song.videoId) return true;
  return artistsMatch(track.artist, song.artist) && titlesMatch(track.title, song.title);
};

export const LikedSongsProvider = ({
  apiBaseUrl,
  isLoggedIn,
  children,
}: {
  apiBaseUrl: string;
  isLoggedIn: boolean;
  children: ReactNode;
}): ReactNode => {
  const [tracks, setTracks] = useState<PlaylistTrack[]>([]);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const pendingRef = useRef<Set<string>>(new Set());
  const playlistIdRef = useRef<number | null>(null);
  const tracksRef = useRef<PlaylistTrack[]>([]);

  const remember = (id: number | null, nextTracks: PlaylistTrack[]) => {
    playlistIdRef.current = id;
    tracksRef.current = nextTracks;
    setTracks(nextTracks);
  };

  const load = useCallback(async () => {
    if (!apiBaseUrl || !isLoggedIn) {
      remember(null, []);
      return;
    }
    const playlistResponse = await fetch(`${apiBaseUrl}/playlists/me`, { headers: authHeaders() });
    if (!playlistResponse.ok) {
      if (await rejectIfUnauthorized(playlistResponse)) {
        remember(null, []);
        throw new SessionExpiredError();
      }
      throw new Error(await readError(playlistResponse, "Could not load Liked Songs."));
    }
    const playlists = (await playlistResponse.json()) as LikedPlaylist[];
    const liked = playlists.find((playlist) => normalize(playlist.name) === LIKED_NAME) ?? playlists[0];
    if (!liked) {
      remember(null, []);
      return;
    }
    const trackResponse = await fetch(`${apiBaseUrl}/playlists/${liked.id}/tracks`, { headers: authHeaders() });
    if (!trackResponse.ok) {
      if (await rejectIfUnauthorized(trackResponse)) {
        remember(null, []);
        throw new SessionExpiredError();
      }
      throw new Error(await readError(trackResponse, "Could not load liked songs."));
    }
    const nextTracks = (await trackResponse.json()) as PlaylistTrack[];
    const serverTracks = Array.isArray(nextTracks) ? nextTracks : [];
    const waiting = tracksRef.current.filter(
      (track) => track.id < 0 && !serverTracks.some((saved) => sameTrack(saved, {
        title: track.title,
        artist: track.artist || "",
        videoId: track.video_id,
      }))
    );
    remember(liked.id, [...serverTracks, ...waiting]);
  }, [apiBaseUrl, isLoggedIn]);

  useEffect(() => {
    let cancelled = false;
    void load().catch((error) => {
      if (!cancelled && !(error instanceof SessionExpiredError)) console.error(error);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const isLiked = useCallback(
    (song: LikeableSong) => tracks.some((track) => sameTrack(track, song)),
    [tracks]
  );

  const resolveVideo = useCallback(async (song: LikeableSong) => {
    const fromSong = youtubeIdFrom(song.videoId) || youtubeIdFrom(song.imageUrl);
    if (fromSong) {
      return {
        videoId: fromSong,
        imageUrl: song.imageUrl,
        duration: song.duration,
      };
    }

    const readMatch = (data: {
      videoId?: string;
      thumbnail_url?: string;
      thumbnail?: string;
      image_url?: string;
      duration?: string | number;
    } | null) => {
      if (!data) return null;
      const videoId = youtubeIdFrom(data.videoId) || youtubeIdFrom(data.thumbnail_url) || youtubeIdFrom(data.thumbnail) || youtubeIdFrom(data.image_url);
      if (!videoId) return null;
      return {
        videoId,
        imageUrl: song.imageUrl || data.thumbnail_url || data.thumbnail || data.image_url,
        duration: song.duration && song.duration !== "0:00" ? song.duration : data.duration,
      };
    };

    const exactUrl = `${apiBaseUrl}/search/exact?song_title=${encodeURIComponent(song.title)}&artist=${encodeURIComponent(song.artist || "")}`;
    const exactResponse = await fetch(exactUrl, { headers: publicHeaders() });
    if (exactResponse.ok) {
      const found = readMatch(await exactResponse.json());
      if (found) return found;
    }
    const searchUrl = `${apiBaseUrl}/search?q=${encodeURIComponent(`${song.title} ${song.artist || ""}`.trim())}`;
    const searchResponse = await fetch(searchUrl, { headers: publicHeaders() });
    if (searchResponse.ok) {
      const data = await searchResponse.json();
      const found = readMatch(Array.isArray(data) ? data[0] : data);
      if (found) return found;
    }
    throw new Error("Couldn't find this song to save.");
  }, [apiBaseUrl]);

  const toggle = useCallback(async (song: LikeableSong) => {
    const key = likeKey(song.title, song.artist);
    if (pendingRef.current.has(key)) return;
    pendingRef.current.add(key);
    setPending(new Set(pendingRef.current));

    const snapshot = tracksRef.current.slice();
    const playlistBefore = playlistIdRef.current;
    const existing = snapshot.find((track) => sameTrack(track, song));
    const placeholderId = -Date.now();
    const placeholder: PlaylistTrack = {
      id: placeholderId,
      playlist_id: playlistBefore ?? 0,
      video_id: isRealVideoId(song.videoId) ? (song.videoId as string) : `pending:${key}`,
      title: song.title,
      artist: song.artist || null,
      image_url: song.imageUrl || null,
      duration_seconds: durationSeconds(song.duration),
    };

    if (existing) {
      remember(playlistBefore, snapshot.filter((track) => track.id !== existing.id));
    } else {
      remember(playlistBefore, [...snapshot, placeholder]);
    }

    try {
      if (!playlistIdRef.current) await load();
      const id = playlistIdRef.current;
      if (!id) throw new Error("Liked Songs is not available yet.");

      if (existing && existing.id > 0) {
        const response = await fetch(`${apiBaseUrl}/playlists/${id}/tracks/${existing.id}`, {
          method: "DELETE",
          headers: authHeaders(),
        });
        if (!response.ok && response.status !== 404) {
          if (await rejectIfUnauthorized(response)) throw new SessionExpiredError();
          throw new Error(await readError(response, "Could not remove this song."));
        }
      } else if (!existing) {
        if (!tracksRef.current.some((track) => sameTrack(track, song))) {
          remember(id, [...tracksRef.current, { ...placeholder, playlist_id: id }]);
        }
        const resolved = await resolveVideo(song);
        const response = await fetch(`${apiBaseUrl}/playlists/${id}/tracks`, {
          method: "POST",
          headers: authHeaders(true),
          body: JSON.stringify({
            video_id: resolved.videoId,
            title: song.title,
            artist: song.artist || null,
            image_url: resolved.imageUrl || null,
            duration_seconds: durationSeconds(resolved.duration ?? song.duration),
          }),
        });
        if (response.status === 409) {
          await load();
        } else if (!response.ok) {
          if (await rejectIfUnauthorized(response)) throw new SessionExpiredError();
          throw new Error(await readError(response, "Could not add this song to Liked Songs."));
        } else {
          const created = (await response.json()) as PlaylistTrack;
          const withoutPlaceholder = tracksRef.current.filter(
            (track) => track.id !== placeholderId && track.id !== created.id
          );
          remember(id, [...withoutPlaceholder, created]);
        }
      }
      window.dispatchEvent(new CustomEvent(LIKED_EVENT, { detail: id }));
    } catch (error) {
      remember(playlistBefore, snapshot);
      throw error;
    } finally {
      pendingRef.current.delete(key);
      setPending(new Set(pendingRef.current));
    }
  }, [apiBaseUrl, load, resolveVideo]);

  const isPending = useCallback(
    (song: LikeableSong) => pending.has(likeKey(song.title, song.artist)),
    [pending]
  );

  const value = useMemo(
    () => ({ isLoggedIn, isLiked, toggle, isPending }),
    [isLoggedIn, isLiked, toggle, isPending]
  );

  return <LikedSongsContext.Provider value={value}>{children}</LikedSongsContext.Provider>;
};

export const LikeButton = ({ song, className = "" }: { song: LikeableSong; className?: string }) => {
  const likedSongs = useContext(LikedSongsContext);
  if (!likedSongs?.isLoggedIn) return null;

  const liked = likedSongs.isLiked(song);
  const pending = likedSongs.isPending(song);

  return (
    <button
      type="button"
      className={`like-button${liked ? " is-liked" : ""}${pending ? " is-pending" : ""} ${className}`.trim()}
      aria-label={liked ? "Remove from Liked Songs" : "Add to Liked Songs"}
      title={liked ? "In Liked Songs" : "Add to Liked Songs"}
      aria-pressed={liked}
      aria-busy={pending}
      onClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        void likedSongs.toggle(song).catch((error) => {
          if (error instanceof SessionExpiredError) return;
          console.error(error);
          window.alert(error instanceof Error ? error.message : "Could not update Liked Songs.");
        });
      }}
    >
      <Heart size={16} fill={liked ? "currentColor" : "none"} />
    </button>
  );
};

export const LIKED_SONGS_EVENT = LIKED_EVENT;

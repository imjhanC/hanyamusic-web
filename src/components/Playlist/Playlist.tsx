import { useEffect, useState } from "react";
import { ArrowLeft, Globe, Heart, ListMusic, Lock, Play } from "lucide-react";
import { MarqueeText } from "../MarqueeText";
import { LikeButton, LIKED_SONGS_EVENT } from "./likedSongs";
import { rejectIfUnauthorized } from "../credentials/session";
import type { Song } from "../../types";
import "./styles/playlist.css";

interface UserPlaylist {
  id: number;
  user_id: number;
  name: string;
  description: string | null;
  image_url: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

interface PlaylistTrack {
  id: number;
  playlist_id: number;
  video_id: string;
  title: string;
  artist: string | null;
  image_url: string | null;
  duration_seconds: number | null;
  track_order: number | null;
  added_at: string;
}

interface PlaylistProps {
  apiBaseUrl: string;
  isLoggedIn: boolean;
  onPlaySong: (song: Song) => void;
  onSetPlaylist?: (songs: Song[], currentIndex: number) => void;
}

const authHeaders = (): HeadersInit => ({
  Accept: "application/json",
  Authorization: `Bearer ${localStorage.getItem("access_token") || ""}`,
  "ngrok-skip-browser-warning": "true",
});

const readError = async (response: Response, fallback: string) => {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string" && data.detail.trim()) return data.detail;
  } catch {
    /* The body was not JSON. */
  }
  return fallback;
};

const formatDuration = (seconds: number | null) => {
  if (seconds == null || Number.isNaN(seconds)) return "";
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const remain = total % 60;
  return `${minutes}:${remain.toString().padStart(2, "0")}`;
};

const trackToSong = (track: PlaylistTrack): Song => ({
  videoId: track.video_id,
  title: track.title,
  uploader: track.artist || "Unknown artist",
  thumbnail_url: track.image_url || "",
  duration: formatDuration(track.duration_seconds) || "0:00",
  view_count: "",
});

const coverStyle = (imageUrl: string | null) =>
  imageUrl ? { backgroundImage: `url("${imageUrl.replace(/"/g, '\\"')}")` } : undefined;

export const Playlist = ({
  apiBaseUrl,
  isLoggedIn,
  onPlaySong,
  onSetPlaylist,
}: PlaylistProps) => {
  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState<UserPlaylist | null>(null);
  const [tracks, setTracks] = useState<PlaylistTrack[]>([]);
  const [trackState, setTrackState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [trackError, setTrackError] = useState("");
  const [tracksVersion, setTracksVersion] = useState(0);

  useEffect(() => {
    if (!isLoggedIn || !apiBaseUrl) return;
    let cancelled = false;

    const load = async () => {
      setListState("loading");
      setListError("");
      try {
        const response = await fetch(`${apiBaseUrl}/playlists/me`, { headers: authHeaders() });
        if (!response.ok) {
          if (await rejectIfUnauthorized(response)) return;
          throw new Error(await readError(response, "Could not load your playlists."));
        }
        const data = (await response.json()) as UserPlaylist[];
        if (!cancelled) {
          setPlaylists(Array.isArray(data) ? data : []);
          setListState("ready");
        }
      } catch (error) {
        if (!cancelled) {
          setListError(error instanceof Error ? error.message : "Could not load your playlists.");
          setListState("error");
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, isLoggedIn]);

  useEffect(() => {
    if (!selected || !apiBaseUrl) return;
    let cancelled = false;

    const loadTracks = async () => {
      setTrackState("loading");
      setTrackError("");
      setTracks([]);
      try {
        const response = await fetch(`${apiBaseUrl}/playlists/${selected.id}/tracks`, {
          headers: authHeaders(),
        });
        if (!response.ok) {
          if (await rejectIfUnauthorized(response)) return;
          throw new Error(await readError(response, "Could not load this playlist."));
        }
        const data = (await response.json()) as PlaylistTrack[];
        if (!cancelled) {
          setTracks(Array.isArray(data) ? data : []);
          setTrackState("ready");
        }
      } catch (error) {
        if (!cancelled) {
          setTrackError(error instanceof Error ? error.message : "Could not load this playlist.");
          setTrackState("error");
        }
      }
    };

    void loadTracks();
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, selected, tracksVersion]);

  useEffect(() => {
    const onLikedChange = (event: Event) => {
      const playlistId = (event as CustomEvent<number>).detail;
      if (selected && playlistId === selected.id) {
        setTracksVersion((version) => version + 1);
      }
    };
    window.addEventListener(LIKED_SONGS_EVENT, onLikedChange);
    return () => window.removeEventListener(LIKED_SONGS_EVENT, onLikedChange);
  }, [selected]);

  const playTrack = (index: number) => {
    const songs = tracks.map(trackToSong);
    const song = songs[index];
    if (!song) return;
    onSetPlaylist?.(songs, index);
    onPlaySong(song);
  };

  if (!isLoggedIn) {
    return (
      <div className="playlist-page">
        <header className="playlist-header">
          <p className="playlist-eyebrow">
            <ListMusic size={14} />
            Your library
          </p>
          <h1>Your playlists</h1>
          <p>Sign in to see the playlists saved on this account.</p>
        </header>
      </div>
    );
  }

  if (selected) {
    const countLabel =
      trackState === "ready"
        ? `${tracks.length} ${tracks.length === 1 ? "song" : "songs"}`
        : "Opening playlist";

    return (
      <div className="playlist-page">
        <button className="playlist-back" onClick={() => setSelected(null)}>
          <ArrowLeft size={18} />
          All playlists
        </button>

        <header className="playlist-detail">
          <div
            className={`playlist-detail-cover${selected.image_url ? "" : " is-fallback"}`}
            style={coverStyle(selected.image_url)}
          >
            {!selected.image_url &&
              (selected.name === "Liked Songs" ? <Heart size={36} /> : selected.name.trim().charAt(0).toUpperCase() || "P")}
          </div>
          <div className="playlist-detail-copy">
            <p className="playlist-eyebrow">
              {selected.is_public ? <Globe size={14} /> : <Lock size={14} />}
              {selected.is_public ? "Public playlist" : "Private playlist"}
            </p>
            <h1>{selected.name}</h1>
            {selected.description ? <p>{selected.description}</p> : null}
            <p className="playlist-detail-meta">{countLabel}</p>
            {tracks.length > 0 && (
              <button className="playlist-play" onClick={() => playTrack(0)}>
                <Play size={16} fill="currentColor" />
                Play
              </button>
            )}
          </div>
        </header>

        {trackState === "loading" && <p className="playlist-status">Loading songs…</p>}
        {trackState === "error" && <p className="playlist-status is-error">{trackError}</p>}
        {trackState === "ready" && tracks.length === 0 && (
          <p className="playlist-status">This playlist does not have any songs yet.</p>
        )}
        {trackState === "ready" && tracks.length > 0 && (
          <ol className="playlist-tracks">
            {tracks.map((track, index) => (
              <li key={track.id}>
                <div
                  className="playlist-track"
                  role="button"
                  tabIndex={0}
                  onClick={() => playTrack(index)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      playTrack(index);
                    }
                  }}
                >
                  <span className="playlist-track-index">{track.track_order ?? index + 1}</span>
                  <span
                    className={`playlist-track-art${track.image_url ? "" : " is-fallback"}`}
                    style={coverStyle(track.image_url)}
                  />
                  <span className="playlist-track-copy">
                    <MarqueeText className="playlist-track-title" text={track.title} />
                    <MarqueeText className="playlist-track-artist" text={track.artist || "Unknown artist"} />
                  </span>
                  <LikeButton
                    song={{
                      videoId: track.video_id,
                      title: track.title,
                      artist: track.artist || "",
                      imageUrl: track.image_url || "",
                      duration: formatDuration(track.duration_seconds),
                    }}
                  />
                  <span className="playlist-track-time">{formatDuration(track.duration_seconds)}</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  }

  return (
    <div className="playlist-page">
      <header className="playlist-header">
        <p className="playlist-eyebrow">
          <ListMusic size={14} />
          Your library
        </p>
        <h1>Your playlists</h1>
        <p>
          {listState === "ready"
            ? `${playlists.length} ${playlists.length === 1 ? "playlist" : "playlists"} on this account.`
            : "Playlists saved to the account you are signed in with."}
        </p>
      </header>

      {listState === "loading" && <p className="playlist-status">Loading your playlists…</p>}
      {listState === "error" && <p className="playlist-status is-error">{listError}</p>}
      {listState === "ready" && (
        <div className="playlist-grid">
          {playlists.map((playlist) => (
            <button
              key={playlist.id}
              className="playlist-card"
              onClick={() => setSelected(playlist)}
            >
              <span
                className={`playlist-card-cover${playlist.image_url ? "" : " is-fallback"}`}
                style={coverStyle(playlist.image_url)}
              >
                {!playlist.image_url &&
                  (playlist.name === "Liked Songs" ? (
                    <Heart size={28} />
                  ) : (
                    playlist.name.trim().charAt(0).toUpperCase() || "P"
                  ))}
                <span className="playlist-card-badge">
                  {playlist.is_public ? <Globe size={12} /> : <Lock size={12} />}
                  {playlist.is_public ? "Public" : "Private"}
                </span>
              </span>
              <MarqueeText className="playlist-card-name" text={playlist.name} />
              <span className="playlist-card-note">
                {playlist.description?.trim() || "Open to see the songs"}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

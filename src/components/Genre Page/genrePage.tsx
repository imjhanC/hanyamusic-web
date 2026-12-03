import { useEffect, useState } from "react";
import { ArrowLeft, Play } from "lucide-react";
import { MarqueeText } from "../MarqueeText";
import { LikeButton } from "../Playlist/likedSongs";
import type { Song } from "../../types";

interface GenrePageProps {
  genre: string;
  apiBaseUrl: string;
  currentSong?: Song | null;
  isLoggedIn: boolean;
  onClose: () => void;
  onPlaySong: (song: Song, songs: Song[], index: number) => void;
}

export async function loadGenreSongs(apiBaseUrl: string, genre: string): Promise<Song[]> {
  const name = genre.trim();
  const response = await fetch(`${apiBaseUrl.replace(/\/$/, "")}/genre/songs?genre=${encodeURIComponent(name)}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "ngrok-skip-browser-warning": "true",
      "User-Agent": "HanyaMusic/1.0",
    },
  });
  if (!response.ok) throw new Error(`Genre songs failed: ${response.status}`);

  const data = await response.json();
  const rows = Array.isArray(data) ? data : Array.isArray(data?.songs) ? data.songs : [];
  return rows.flatMap((row: unknown) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const videoId = typeof item.videoId === "string" ? item.videoId : "";
    const title = typeof item.title === "string" ? item.title.trim() : "";
    if (!videoId || !title) return [];
    const artist = typeof item.artist === "string" ? item.artist : typeof item.uploader === "string" ? item.uploader : "";
    const genreLabel = typeof item.genre === "string" && item.genre.trim() ? item.genre.trim() : name;
    return [{
      videoId,
      title,
      uploader: artist,
      thumbnail_url: typeof item.thumbnail_url === "string" ? item.thumbnail_url : "",
      duration: typeof item.duration === "string" ? item.duration : "",
      view_count: typeof item.view_count === "string" ? item.view_count : "",
      genres: [genreLabel],
    } satisfies Song];
  });
}

export function GenrePage({
  genre,
  apiBaseUrl,
  currentSong,
  isLoggedIn,
  onClose,
  onPlaySong,
}: GenrePageProps) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.querySelector(".main-content")?.scrollTo({ top: 0 });
  }, [genre]);

  useEffect(() => {
    if (!apiBaseUrl || !genre.trim()) return;
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setSongs([]);

    loadGenreSongs(apiBaseUrl, genre)
      .then((next) => {
        if (!cancelled) setSongs(next);
      })
      .catch((loadError) => {
        console.error("Genre songs error:", loadError);
        if (!cancelled) {
          setError("Couldn't load songs for this genre.");
          setSongs([]);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, genre]);

  if (isLoading) {
    return (
      <div className="search-page">
        <div className="search-loading-container">
          <div className="music-visualizer">
            <div className="visualizer-bar" style={{ animationDelay: "-1.0s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-0.9s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-0.8s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-0.7s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-0.6s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-0.5s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-0.6s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-0.7s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-0.8s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-0.9s" }}></div>
            <div className="visualizer-bar" style={{ animationDelay: "-1.0s" }}></div>
          </div>
          <h2 className="loading-text">Loading {genre}</h2>
          <p className="loading-subtext">Collecting songs in this genre</p>
        </div>
      </div>
    );
  }

  return (
    <div className="search-page">
      <header className="search-hero slide-up">
        <button className="back-button" type="button" onClick={onClose}>
          <ArrowLeft size={20} />
          <span>Back</span>
        </button>
        <p className="home-eyebrow">Genre</p>
        <h1 className="search-hero-title">{genre}</h1>
        <p className="search-hero-meta">
          {error ? error : `${songs.length} ${songs.length === 1 ? "track" : "tracks"}`}
        </p>
      </header>

      {songs.length > 0 && (
        <section className="section-container slide-up">
          <div className="home-section-header">
            <h2 className="section-heading">Songs</h2>
          </div>
          <div className="search-song-list">
            <div className={`search-song-list-header genre-only${isLoggedIn ? " has-like" : ""}`}>
              <span>#</span>
              <span />
              <span className="search-song-header-title">Title</span>
              {isLoggedIn && <span />}
            </div>
            {songs.map((song, index) => {
              const isCurrent = currentSong?.videoId === song.videoId;
              return (
                <div
                  key={`${song.videoId}-${index}`}
                  className={`search-song-row genre-only${isCurrent ? " is-playing" : ""}${isLoggedIn ? " has-like" : ""}`}
                  onClick={() => onPlaySong(song, songs, index)}
                >
                  <span className="search-song-index">
                    {isCurrent ? <Play size={14} fill="currentColor" /> : index + 1}
                  </span>
                  <div
                    className="search-song-thumb"
                    style={song.thumbnail_url ? { backgroundImage: `url(${song.thumbnail_url})` } : undefined}
                  >
                    <div className="search-song-play">
                      <Play size={16} fill="white" color="white" />
                    </div>
                  </div>
                  <div className="search-song-meta">
                    <MarqueeText as="h3" className="search-song-title" text={song.title} />
                    <MarqueeText className="search-song-artist" text={song.uploader} />
                  </div>
                  {isLoggedIn && (
                    <LikeButton
                      song={{
                        videoId: song.videoId,
                        title: song.title,
                        artist: song.uploader,
                        imageUrl: song.thumbnail_url,
                        duration: song.duration,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

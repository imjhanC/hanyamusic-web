import { useEffect, useRef, useState } from "react";
import { Play, Volume2 } from "lucide-react";
import type { TopSong } from "../types";

interface SongListItemProps {
  song: TopSong;
  index: number;
  onOpen: (song: TopSong) => void;
}

let currentPreviewAudio: HTMLAudioElement | null = null;

export const SongListItem = ({ song, index, onOpen }: SongListItemProps) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimeoutRef = useRef<number | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const isTopThree = song.rank <= 3;

  const stopPreview = () => {
    if (previewTimeoutRef.current) {
      clearTimeout(previewTimeoutRef.current);
      previewTimeoutRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPreviewPlaying(false);
      if (currentPreviewAudio === audioRef.current) {
        currentPreviewAudio = null;
      }
    }
  };

  const handleMouseEnter = () => {
    if (!song.preview_url) return;
    if (previewTimeoutRef.current) {
      clearTimeout(previewTimeoutRef.current);
    }
    previewTimeoutRef.current = window.setTimeout(() => {
      if (currentPreviewAudio && currentPreviewAudio !== audioRef.current) {
        currentPreviewAudio.pause();
        currentPreviewAudio.currentTime = 0;
      }
      if (!audioRef.current) {
        const audio = new Audio(song.preview_url);
        audio.volume = 0.5;
        audioRef.current = audio;
        audio.addEventListener("ended", () => {
          setIsPreviewPlaying(false);
          currentPreviewAudio = null;
        });
      }
      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPreviewPlaying(true);
            currentPreviewAudio = audioRef.current;
          })
          .catch(() => undefined);
      }
    }, 1000);
  };

  const handleClick = () => {
    stopPreview();
    onOpen(song);
  };

  useEffect(() => () => stopPreview(), []);

  return (
    <button
      type="button"
      className={`artist-list-item ${isTopThree ? "is-top" : ""} ${isPreviewPlaying ? "is-previewing" : ""}`}
      style={{ animationDelay: `${Math.min(index, 12) * 0.03}s` }}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={stopPreview}
    >
      <span className="artist-list-rank">#{song.rank}</span>
      <div
        className="artist-list-image song-list-image"
        style={{ backgroundImage: `url(${song.thumbnail})` }}
      >
        <span className="song-list-play">
          {isPreviewPlaying ? <Volume2 size={16} /> : <Play size={16} fill="currentColor" />}
        </span>
      </div>
      <span className="song-list-meta">
        <span className="artist-list-name">{song.song_name}</span>
        <span className="song-list-artist">{song.artist_name}</span>
      </span>
    </button>
  );
};

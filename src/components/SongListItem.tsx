import { useEffect, useRef, useState } from "react";
import { Play, Volume2 } from "lucide-react";
import type { TopSong } from "../types";
import { MarqueeText } from "./MarqueeText";
import { LikeButton } from "./Playlist/likedSongs";

interface SongListItemProps {
  song: TopSong;
  index: number;
  onOpen: (song: TopSong) => void;
  previewDisabled?: boolean;
}

let currentPreviewAudio: HTMLAudioElement | null = null;

export const SongListItem = ({ song, index, onOpen, previewDisabled = false }: SongListItemProps) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimeoutRef = useRef<number | null>(null);
  const previewDisabledRef = useRef(previewDisabled);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  previewDisabledRef.current = previewDisabled;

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
    if (previewDisabledRef.current || !song.preview_url) return;
    if (previewTimeoutRef.current) {
      clearTimeout(previewTimeoutRef.current);
    }
    previewTimeoutRef.current = window.setTimeout(() => {
      if (previewDisabledRef.current) return;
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

  useEffect(() => {
    if (previewDisabled) stopPreview();
  }, [previewDisabled]);

  useEffect(() => () => stopPreview(), []);

  return (
    <div
      role="button"
      tabIndex={0}
      className={`chart-card ${isPreviewPlaying ? "is-previewing" : ""}`}
      style={{ animationDelay: `${Math.min(index, 12) * 0.04}s` }}
      onClick={handleClick}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handleClick();
        }
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={stopPreview}
    >
      <div
        className="chart-card-photo"
        style={{ backgroundImage: `url(${song.thumbnail})` }}
      >
        <span className="chart-card-rank">#{song.rank}</span>
        <LikeButton
          song={{
            title: song.song_name,
            artist: song.artist_name,
            imageUrl: song.thumbnail,
          }}
        />
        <span className="chart-card-hover">
          {isPreviewPlaying ? <Volume2 size={18} /> : <Play size={18} fill="currentColor" />}
          {isPreviewPlaying ? "Preview" : "Play"}
        </span>
      </div>
      <MarqueeText className="chart-card-name" text={song.song_name} />
      <MarqueeText className="chart-card-action" text={song.artist_name} />
    </div>
  );
};

import React, { useEffect, useRef, useState } from "react";
import {
  X, SkipBack, SkipForward, Play, Pause, Volume2, VolumeX, Loader,
  Shuffle, Repeat, Repeat1, Mic, Menu, Video, Info
} from "lucide-react";
import type { Song, SongFeatures } from "../../../types";
import { LikeButton } from "../../Playlist/likedSongs";
import "./styles/MusicPlayer.css";

interface MusicPlayerProps {
  audioRef: React.RefObject<HTMLMediaElement | null>;
  song: Song | null;
  isPlaying: boolean;
  isLoadingStream: boolean;
  showPlayer: boolean;
  isSidebarCollapsed: boolean;
  isMobileView: boolean;
  duration: number;
  volume: number;
  isShuffle: boolean;
  repeatMode: 'off' | 'one' | 'all';
  isMusicVideoActive: boolean;
  onClose: () => void;
  onTogglePlay: () => void;
  onVolumeChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onProgressClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  onSkipBack: () => void;
  onSkipForward: () => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onToggleMusicVideo: () => void;
  onToggleMenu?: () => void;
  menuActive?: boolean;
  onToggleMic?: () => void;
  onGenreClick?: (genre: string) => void;
}

const LineProgress = ({
  fillRef,
  onClick,
}: {
  fillRef?: React.RefObject<HTMLDivElement | null>;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}) => (
  <div className="progress-bar" onClick={onClick}>
    <div className="progress-line">
      <div className="progress-line-fill" ref={fillRef} />
    </div>
  </div>
);

const featureRows: { key: keyof SongFeatures; label: string; kind: "ratio" | "tempo" | "loudness"; color: string }[] = [
  { key: "energy", label: "Energy", kind: "ratio", color: "#f97316" },
  { key: "danceability", label: "Dance", kind: "ratio", color: "#fb7185" },
  { key: "valence", label: "Mood", kind: "ratio", color: "#facc15" },
  { key: "acousticness", label: "Acoustic", kind: "ratio", color: "#34d399" },
  { key: "instrumentalness", label: "Instrumental", kind: "ratio", color: "#22d3ee" },
  { key: "speechiness", label: "Speech", kind: "ratio", color: "#a78bfa" },
  { key: "liveness", label: "Live", kind: "ratio", color: "#f472b6" },
  { key: "tempo", label: "Tempo", kind: "tempo", color: "#60a5fa" },
  { key: "loudness", label: "Loudness", kind: "loudness", color: "#fb923c" },
];

const featureMeter = (kind: "ratio" | "tempo" | "loudness", value: number) => {
  if (kind === "tempo") return { width: Math.max(0, Math.min(100, (value / 200) * 100)), text: `${Math.round(value)} BPM` };
  if (kind === "loudness") return { width: Math.max(0, Math.min(100, ((value + 60) / 60) * 100)), text: `${value.toFixed(1)} dB` };
  return { width: Math.max(0, Math.min(100, value * 100)), text: `${Math.round(value * 100)}` };
};

const SongDetails = ({ song, onClose, onGenreClick }: { song: Song; onClose: () => void; onGenreClick?: (genre: string) => void }) => {
  const facts = [
    song.album ? { label: "Album", value: song.album } : null,
    song.quality ? { label: "Quality", value: song.format ? `${song.quality} · ${song.format.toUpperCase()}` : song.quality } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);
  const features = featureRows.flatMap((row) => {
    const value = song.features?.[row.key];
    if (typeof value !== "number") return [];
    return [{ ...row, ...featureMeter(row.kind, value) }];
  });

  return (
    <section className="song-info-panel" aria-label="Song info">
      <button type="button" className="song-info-close" onClick={onClose} aria-label="Hide song info" title="Hide song info">
        <X size={15} />
      </button>
      <div className="song-info-copy">
        <div className="song-info-heading">
          <strong>Song info</strong>
        </div>
        {facts.map((fact) => (
          <p key={fact.label} className="song-info-fact">
            <span>{fact.label}</span>
            {fact.value}
          </p>
        ))}
        {song.genres && song.genres.length > 0 && (
          <p className="song-info-fact">
            <span>Genres</span>
            <span className="song-info-chips">
              {song.genres.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onGenreClick?.(genre);
                  }}
                  title={`Songs in ${genre}`}
                >
                  {genre}
                </button>
              ))}
            </span>
          </p>
        )}
        {song.description && (
          <p className="song-info-fact">
            <span>About</span>
            {song.description}
          </p>
        )}
      </div>
      {features.length > 0 && (
        <div className="song-info-features">
          <span className="song-info-sound">Sound</span>
          {features.map((feature) => (
            <div key={feature.key} className="song-feature">
              <span>{feature.label}</span>
              <div className="song-feature-track" aria-hidden="true">
                <div
                  className="song-feature-fill"
                  style={{ width: `${feature.width}%`, background: feature.color, boxShadow: `0 0 8px ${feature.color}` }}
                />
              </div>
              <strong style={{ color: feature.color }}>{feature.text}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export const MusicPlayer = ({
  audioRef,
  song,
  isPlaying,
  isLoadingStream,
  showPlayer,
  isSidebarCollapsed,
  isMobileView,
  duration,
  volume,
  isShuffle,
  repeatMode,
  isMusicVideoActive,
  onClose,
  onTogglePlay,
  onVolumeChange,
  onProgressClick,
  onSkipBack,
  onSkipForward,
  onToggleShuffle,
  onToggleRepeat,
  onToggleMusicVideo,
  onToggleMenu,
  menuActive = false,
  onToggleMic,
  onGenreClick
}: MusicPlayerProps) => {
  const [displayTime, setDisplayTime] = useState(0);
  const [infoOpen, setInfoOpen] = useState(false);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const lastSecondRef = useRef(0);

  const formatTime = (seconds: number) => {
    if (isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (!showPlayer || !song) return;

    const animate = () => {
      const audio = audioRef.current;
      if (audio) {
        const currentTime = audio.currentTime;
        const durationVal = audio.duration || 1;
        const progress = Math.min(currentTime / durationVal, 1);

        if (progressFillRef.current) {
          progressFillRef.current.style.width = `${progress * 100}%`;
        }

        const currentSecond = Math.floor(currentTime);
        if (currentSecond !== lastSecondRef.current) {
          lastSecondRef.current = currentSecond;
          setDisplayTime(currentTime);
        }
      }
      if (isPlaying) {
        rafRef.current = requestAnimationFrame(animate);
      }
    };

    if (isPlaying) {
      rafRef.current = requestAnimationFrame(animate);
    } else {
      animate();
    }

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [isPlaying, showPlayer, song, audioRef]);

  useEffect(() => {
    const has = Boolean(song?.album || song?.genres?.length || song?.quality || song?.description || song?.features);
    setInfoOpen(has);
  }, [song?.videoId, song?.album, song?.quality, song?.description, song?.features, song?.genres]);

  if (!showPlayer) return null;

  const canControl = Boolean(song) && !isLoadingStream;
  const VolumeIcon = volume <= 0 ? VolumeX : Volume2;
  const summary = [
    song?.album,
    song?.genres?.slice(0, 2).join(", "),
    song?.quality,
  ].filter(Boolean).join(" · ");
  const hasDetails = Boolean(summary || song?.description || song?.features);

  return (
    <div className={`music-player ${isSidebarCollapsed ? "collapsed" : ""} ${showPlayer ? "show" : ""} ${isMobileView ? "mobile" : ""} ${isLoadingStream ? "is-loading" : ""}`}>
      {infoOpen && song && hasDetails && <SongDetails song={song} onClose={() => setInfoOpen(false)} onGenreClick={onGenreClick} />}
      <div className="progress-container compact">
        <span className="progress-time-current">{canControl ? formatTime(displayTime) : "0:00"}</span>
        {isLoadingStream ? (
          <div className="progress-bar" aria-hidden="true">
            <div className="progress-line is-loading">
              <span className="progress-line-sweep" />
            </div>
          </div>
        ) : (
          <LineProgress fillRef={song ? progressFillRef : undefined} onClick={song ? onProgressClick : undefined} />
        )}
        <span className="progress-time-total">{song ? formatTime(duration) : "0:00"}</span>
      </div>

      <div className="player-main">
        <div className="player-song-info">
          <div
            className={`player-thumbnail ${isLoadingStream ? "is-loading" : ""} ${canControl && isPlaying ? "is-playing" : ""}`}
            style={song?.thumbnail_url ? { backgroundImage: `url(${song.thumbnail_url})` } : undefined}
          />
          <div className="player-song-details">
            <div className="player-title-row">
              <div className="player-song-title" title={song?.title}>
                {song?.title || (isLoadingStream ? "Loading stream" : "Nothing playing")}
              </div>
              {canControl && song && (
                <LikeButton
                  className="player-like"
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
            {isLoadingStream ? (
              <div className="player-song-artist loading-stream-label">
                <span className="loading-bars" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                Loading stream
              </div>
            ) : (
              <div className="player-song-artist" title={song?.uploader}>
                {song?.uploader || "Choose a song to play"}
              </div>
            )}
            {summary && (
              <button
                type="button"
                className={`player-song-meta ${infoOpen ? "is-open" : ""}`}
                onClick={() => setInfoOpen((open) => !open)}
                aria-expanded={infoOpen}
                title="Song info"
              >
                <Info size={12} />
                <span>{summary}</span>
              </button>
            )}
          </div>
        </div>

        <div className="player-controls">
          <button
            className={`control-btn shuffle-btn ${isShuffle ? "active" : ""}`}
            onClick={onToggleShuffle}
            disabled={!canControl}
            title={isShuffle ? "Shuffle on" : "Shuffle"}
          >
            <Shuffle size={16} />
          </button>
          <button className="control-btn" onClick={onSkipBack} disabled={!canControl} title="Previous">
            <SkipBack size={18} />
          </button>
          <button
            className={`control-btn play-btn ${isLoadingStream ? "is-loading" : ""}`}
            onClick={onTogglePlay}
            disabled={!canControl}
            title={isLoadingStream ? "Loading stream" : isPlaying ? "Pause" : "Play"}
            aria-label={isLoadingStream ? "Loading stream" : isPlaying ? "Pause" : "Play"}
          >
            {isLoadingStream ? (
              <Loader size={18} className="spinner" />
            ) : isPlaying ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" />
            )}
          </button>
          <button className="control-btn" onClick={onSkipForward} disabled={!canControl} title="Next">
            <SkipForward size={18} />
          </button>
          <button
            className={`control-btn repeat-btn ${repeatMode !== "off" ? "active" : ""}`}
            onClick={onToggleRepeat}
            disabled={!canControl}
            title={repeatMode === "one" ? "Repeat one" : repeatMode === "all" ? "Repeat all" : "Repeat"}
          >
            {repeatMode === "one" ? <Repeat1 size={16} /> : <Repeat size={16} />}
          </button>
        </div>

        <div className="player-extras">
          <div className="middle-controls">
            {onToggleMenu && (
              <button
                className={`middle-control-btn ${menuActive ? "active" : ""}`}
                onClick={onToggleMenu}
                disabled={!canControl}
                title="Lyrics"
              >
                <Menu size={16} />
              </button>
            )}
            {onToggleMic && (
              <button className="middle-control-btn" onClick={onToggleMic} disabled={!canControl} title="Voice">
                <Mic size={16} />
              </button>
            )}
            <button
              className={`middle-control-btn music-video-btn ${isMusicVideoActive ? "active" : ""}`}
              onClick={onToggleMusicVideo}
              disabled={!canControl}
              title={isMusicVideoActive ? "Close music video" : "Music video"}
            >
              <Video size={16} />
            </button>
          </div>

          <div className="volume-control">
            <VolumeIcon size={16} className="volume-icon" />
            <input
              type="range"
              min="0"
              max="100"
              value={volume * 100}
              onChange={onVolumeChange}
              className="volume-slider"
              disabled={!song}
              aria-label="Volume"
            />
          </div>

          <button className="close-player-btn" onClick={onClose} title="Hide player">
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

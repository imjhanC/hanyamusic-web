import React, { useEffect, useId, useRef, useState } from "react";
import {
  X, SkipBack, SkipForward, Play, Pause, Volume2, Loader,
  Shuffle, Repeat, Repeat1, Mic, Menu, Video
} from "lucide-react";
import type { Song } from "../types";

interface MusicPlayerProps {
  audioRef: React.RefObject<HTMLAudioElement | null>;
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
  onToggleMic?: () => void;
}

const WAVE_VIEWBOX_W = 800;
const WAVE_VIEWBOX_H = 36;
const WAVE_PERIOD = 48;
const WAVE_PATH = (() => {
  const y = 18;
  const amp = 8;
  const period = WAVE_PERIOD;
  const width = WAVE_VIEWBOX_W + period * 3;
  let d = `M 0 ${y}`;
  for (let x = 1; x <= width; x += 1) {
    d += ` L ${x} ${y - amp * Math.sin((x / period) * Math.PI * 2)}`;
  }
  return d;
})();

const WaveProgress = ({
  clipId,
  fillRef,
  svgRef,
  isPlaying,
  onClick,
}: {
  clipId: string;
  fillRef?: React.RefObject<SVGRectElement | null>;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  isPlaying: boolean;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}) => (
  <div className="progress-bar" onClick={onClick}>
    <svg
      ref={svgRef}
      className={`progress-wave-svg ${isPlaying ? "is-playing" : ""}`}
      viewBox={`0 0 ${WAVE_VIEWBOX_W} ${WAVE_VIEWBOX_H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            ref={fillRef}
            x="0"
            y="0"
            width="0"
            height={WAVE_VIEWBOX_H}
          />
        </clipPath>
      </defs>
      <g className="progress-wave-group">
        <path className="progress-wave-track" d={WAVE_PATH} />
      </g>
      <g clipPath={`url(#${clipId})`}>
        <g className="progress-wave-group">
          <path className="progress-wave-played" d={WAVE_PATH} />
        </g>
      </g>
    </svg>
  </div>
);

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
  onToggleMic
}: MusicPlayerProps) => {
  const [displayTime, setDisplayTime] = useState(0);
  const progressFillRef = useRef<SVGRectElement>(null);
  const waveSvgRef = useRef<SVGSVGElement>(null);
  const rafRef = useRef<number | null>(null);
  const lastSecondRef = useRef(0);
  const wavePhaseRef = useRef(0);
  const lastWaveTsRef = useRef(0);
  const clipId = `wave-clip-${useId().replace(/:/g, "")}`;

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
          progressFillRef.current.setAttribute("width", String(progress * WAVE_VIEWBOX_W));
        }

        if (isPlaying) {
          const now = performance.now();
          if (lastWaveTsRef.current) {
            const dt = now - lastWaveTsRef.current;
            wavePhaseRef.current = (wavePhaseRef.current + (dt / 900) * WAVE_PERIOD) % WAVE_PERIOD;
          }
          lastWaveTsRef.current = now;
        } else {
          lastWaveTsRef.current = 0;
        }
        const phase = wavePhaseRef.current;
        waveSvgRef.current?.querySelectorAll(".progress-wave-group").forEach((group) => {
          group.setAttribute("transform", `translate(${-phase} 0)`);
        });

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

  if (!showPlayer) return null;

  return (
    <div className={`music-player ${isSidebarCollapsed ? "collapsed" : ""} ${showPlayer ? "show" : ""} ${isMobileView ? "mobile" : ""}`}>
      {isLoadingStream ? (
        <div className="loading-stream">
          <Loader size={22} className="spinner" />
          <span className="loading-text">Loading stream...</span>
        </div>
      ) : song ? (
        <>
          <div className="player-song-info">
            <div
              className={`player-thumbnail ${isPlaying ? "is-playing" : ""}`}
              style={{ backgroundImage: `url(${song.thumbnail_url})` }}
            />
            <div className="player-song-details">
              <div className="player-song-title" title={song.title}>
                {song.title}
              </div>
              <div className="player-song-artist" title={song.uploader}>
                {song.uploader}
              </div>
            </div>
          </div>

          <div className="player-controls">
            <button
              className={`control-btn shuffle-btn ${isShuffle ? 'active' : ''}`}
              onClick={onToggleShuffle}
              title={isShuffle ? "Shuffle enabled" : "Enable shuffle"}
            >
              <Shuffle size={16} />
            </button>

            <button className="control-btn" onClick={onSkipBack} title="Previous">
              <SkipBack size={16} />
            </button>

            <button className="control-btn play-btn" onClick={onTogglePlay} title={isPlaying ? "Pause" : "Play"}>
              {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>

            <button className="control-btn" onClick={onSkipForward} title="Next">
              <SkipForward size={16} />
            </button>

            <button
              className={`control-btn repeat-btn ${repeatMode !== 'off' ? 'active' : ''}`}
              onClick={onToggleRepeat}
              title={repeatMode === 'one' ? "Repeat one" : repeatMode === 'all' ? "Repeat all" : "Repeat off"}
            >
              {repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
            </button>
          </div>

          <div className="player-extras">
            <div className="middle-controls">
              {onToggleMenu && (
                <button className="middle-control-btn" onClick={onToggleMenu} title="Menu">
                  <Menu size={16} />
                </button>
              )}
              {onToggleMic && (
                <button className="middle-control-btn" onClick={onToggleMic} title="Voice">
                  <Mic size={16} />
                </button>
              )}
              <button
                className={`middle-control-btn music-video-btn ${isMusicVideoActive ? 'active' : ''}`}
                onClick={onToggleMusicVideo}
                title={isMusicVideoActive ? "Close music video" : "Watch music video"}
              >
                <Video size={16} />
              </button>
            </div>

            <div className="volume-control">
              <Volume2 size={16} className="volume-icon" />
              <input
                type="range"
                min="0"
                max="100"
                value={volume * 100}
                onChange={onVolumeChange}
                className="volume-slider"
              />
            </div>

            <button className="close-player-btn" onClick={onClose} title="Hide player">
              <X size={16} />
            </button>
          </div>

          <div className="progress-container compact">
            <span className="progress-time-current">{formatTime(displayTime)}</span>
            <WaveProgress
              clipId={clipId}
              fillRef={progressFillRef}
              svgRef={waveSvgRef}
              isPlaying={isPlaying}
              onClick={onProgressClick}
            />
            <span className="progress-time-total">{formatTime(duration)}</span>
          </div>
        </>
      ) : (
        <>
          <div className="player-song-info">
            <div className="player-thumbnail" />
            <div className="player-song-details">
              <div className="player-song-title">No Song Playing</div>
              <div className="player-song-artist">Search and select a song</div>
            </div>
          </div>

          <div className="player-controls">
            <button className="control-btn" disabled><Shuffle size={16} /></button>
            <button className="control-btn" disabled><SkipBack size={16} /></button>
            <button className="control-btn play-btn" disabled><Play size={18} fill="currentColor" /></button>
            <button className="control-btn" disabled><SkipForward size={16} /></button>
            <button className="control-btn" disabled><Repeat size={16} /></button>
          </div>

          <div className="player-extras">
            <div className="middle-controls">
              {onToggleMenu && (
                <button className="middle-control-btn" disabled><Menu size={16} /></button>
              )}
              {onToggleMic && (
                <button className="middle-control-btn" disabled><Mic size={16} /></button>
              )}
              <button className="middle-control-btn music-video-btn" disabled>
                <Video size={16} />
              </button>
            </div>
            <div className="volume-control">
              <Volume2 size={16} className="volume-icon" />
              <input type="range" min="0" max="100" defaultValue="70" className="volume-slider" disabled />
            </div>
            <button className="close-player-btn" onClick={onClose} title="Hide player">
              <X size={16} />
            </button>
          </div>

          <div className="progress-container compact">
            <span className="progress-time-current">0:00</span>
            <WaveProgress clipId={`${clipId}-empty`} isPlaying={false} />
            <span className="progress-time-total">0:00</span>
          </div>
        </>
      )}
    </div>
  );
};

import React, { useEffect, useState } from "react";
import Hls from "hls.js";
import { X, Loader, BarChart3 } from "lucide-react";
import type { VideoStreamResponse } from "../../../types";
import "./styles/MusicVideoPlayer.css";

const isHlsUrl = (src: string) => /hls_playlist|\.m3u8(?:$|\?)/i.test(src);

const bufferedAhead = (video: HTMLVideoElement) => {
  const time = video.currentTime || 0;
  for (let i = 0; i < video.buffered.length; i++) {
    const start = video.buffered.start(i);
    const end = video.buffered.end(i);
    if (start - 0.15 <= time && end >= time) return end - time;
  }
  return 0;
};

const hasPlayableBuffer = (video: HTMLVideoElement) => {
  if (video.readyState < 3) return false;
  const ahead = bufferedAhead(video);
  // A normal stream reports a buffered range, so wait until a short stretch is in hand.
  if (ahead > 0 || video.buffered.length > 0) {
    const remaining = Number.isFinite(video.duration) ? Math.max(0, video.duration - video.currentTime) : 1.5;
    return ahead >= Math.min(1.5, Math.max(0.3, remaining));
  }
  // Some full video files say they can play while leaving buffered empty.
  // Waiting on that range keeps the preparing screen up forever.
  return video.readyState >= 4 && video.videoWidth > 0;
};

// googlevideo answers the playlist request, then omits Access-Control-Allow-Origin.
// hls.js uses XHR, so the browser discards that 200. The signed URL is also locked
// to the API server's address. Locally the dev server fetches it. On the live site
// the API server fetches it and the page only talks to that server.
const proxiedHlsUrl = (src: string, apiBaseUrl: string) => {
  if (typeof window === "undefined") return src;
  try {
    const host = new URL(src).hostname.toLowerCase();
    if (host !== "googlevideo.com" && !host.endsWith(".googlevideo.com")) return src;
  } catch {
    return src;
  }
  const encoded = encodeURIComponent(src);
  const pageHost = window.location.hostname;
  if (pageHost === "localhost" || pageHost === "127.0.0.1") {
    return `/yt-hls-proxy?url=${encoded}`;
  }
  const base = apiBaseUrl.replace(/\/$/, "");
  if (!base) return src;
  return `${base}/yt-hls-proxy?url=${encoded}`;
};

type Props = {
  isOpen: boolean;
  isLoading: boolean;
  error?: string | null;
  stream?: VideoStreamResponse | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isSidebarCollapsed: boolean;
  isMobileView: boolean;
  playerHeight: number;
  apiBaseUrl?: string;
  videoMuted?: boolean;
  getStartTime?: () => number;
  onClose: () => void;
  onReady?: () => void;
  onEnded?: () => void;
  onVideoMetadata?: () => void;
  onPlaybackError?: () => void;
};

export function MusicVideoPlayer({
  isOpen,
  isLoading,
  error,
  stream,
  videoRef,
  isSidebarCollapsed,
  isMobileView,
  playerHeight,
  apiBaseUrl = "",
  videoMuted = true,
  getStartTime,
  onClose,
  onReady,
  onEnded,
  onVideoMetadata,
  onPlaybackError,
}: Props) {
  const [statsOpen, setStatsOpen] = useState(false);
  const [resolution, setResolution] = useState<string | null>(null);
  const [artFailed, setArtFailed] = useState(false);
  const [frameLeft, setFrameLeft] = useState(0);
  const [frameTop, setFrameTop] = useState(isMobileView ? 60 : 70);

  const formatClock = (seconds?: number) => {
    if (seconds == null || Number.isNaN(seconds)) return null;
    const total = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(total / 60);
    const remain = total % 60;
    return `${minutes}:${remain.toString().padStart(2, "0")}`;
  };

  const stats = [
    stream?.music_video && stream.quality ? { label: "Quality", value: stream.quality } : null,
    stream?.music_video && stream.duration ? { label: "Length", value: formatClock(stream.duration) as string } : null,
    stream?.music_video && resolution ? { label: "Resolution", value: resolution } : null,
    stream?.music_video && stream.stream_type ? { label: "Stream", value: stream.stream_type } : null,
    stream?.music_video && typeof stream.cached === "boolean" ? { label: "Cached", value: stream.cached ? "Yes" : "No" } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  const videoSrc = stream?.music_video
    ? (isMobileView && stream.stream_url ? stream.stream_url : stream.video_url)
    : "";
  const playHlsWithLibrary = Boolean(videoSrc && isHlsUrl(videoSrc) && Hls.isSupported());
  const getStartTimeRef = React.useRef(getStartTime);
  getStartTimeRef.current = getStartTime;
  const apiBaseRef = React.useRef(apiBaseUrl);
  apiBaseRef.current = apiBaseUrl;

  const reportReady = () => {
    const video = videoRef.current;
    if (!video || !hasPlayableBuffer(video)) return;
    onReady?.();
  };

  useEffect(() => {
    setArtFailed(false);
  }, [stream?.thumbnail_url, stream?.music_video]);

  useEffect(() => {
    const video = videoRef.current;
    if (!isOpen || !video || !playHlsWithLibrary || !videoSrc) return;

    if (video.getAttribute("src")) {
      video.removeAttribute("src");
    }

    let networkRetries = 0;
    const startAt = Math.max(0, getStartTimeRef.current?.() ?? 0);
    const hls = new Hls({
      startPosition: startAt,
      startLevel: 0,
      testBandwidth: false,
      capLevelToPlayerSize: true,
      startFragPrefetch: true,
      maxBufferLength: 24,
      maxMaxBufferLength: 60,
      backBufferLength: 30,
      maxBufferHole: 0.3,
      xhrSetup: (xhr, url) => {
        const proxied = proxiedHlsUrl(url, apiBaseRef.current || "");
        if (proxied !== url) xhr.open("GET", proxied, true);
      },
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      console.error("Music video stream error", data.type, data.details, data.fatal);
      if (!data.fatal) return;
      if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 2) {
        networkRetries += 1;
        hls.startLoad();
        return;
      }
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
        hls.recoverMediaError();
      }
    });
    hls.loadSource(videoSrc);
    hls.attachMedia(video);

    return () => {
      hls.destroy();
    };
  }, [isOpen, playHlsWithLibrary, videoSrc, videoRef]);

  useEffect(() => {
    if (!isOpen) {
      setStatsOpen(false);
      setResolution(null);
      return;
    }
    const v = videoRef.current;
    if (v) v.muted = videoMuted;
  }, [isOpen, videoMuted, videoRef, videoSrc]);

  useEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      const topBar = document.querySelector(".top-bar");
      const top = topBar?.getBoundingClientRect().bottom;
      setFrameTop(top && top > 0 ? Math.round(top) : isMobileView ? 60 : 70);

      if (isMobileView) {
        setFrameLeft(0);
        return;
      }
      const sidebar = document.querySelector(".sidebar");
      const width = sidebar?.getBoundingClientRect().width;
      setFrameLeft(width && width > 0 ? Math.round(width) : isSidebarCollapsed ? 80 : 240);
    };
    measure();
    const observer = new ResizeObserver(measure);
    const sidebar = document.querySelector(".sidebar");
    const topBar = document.querySelector(".top-bar");
    if (sidebar) observer.observe(sidebar);
    if (topBar) observer.observe(topBar);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [isOpen, isMobileView, isSidebarCollapsed]);

  if (!isOpen) return null;

  return (
    <div
      className="music-video-overlay"
      style={{
        top: frameTop,
        left: frameLeft,
        width: `calc(100% - ${frameLeft}px)`,
        bottom: 0,
        paddingBottom: playerHeight,
      }}
    >
      <div className="music-video-shell">
        <div className="music-video-header">
          <button
            type="button"
            className={`music-video-stats-btn ${statsOpen ? "is-open" : ""}`}
            onClick={() => setStatsOpen((open) => !open)}
            aria-expanded={statsOpen}
          >
            <BarChart3 size={16} />
            Stats
          </button>
          <button className="music-video-close-btn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
          {statsOpen && (
            <div className="music-video-stats" role="dialog" aria-label="Video stats">
              {stats.length > 0 ? (
                stats.map((item) => (
                  <div key={item.label} className="music-video-stat">
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                  </div>
                ))
              ) : (
                <p>Stats show up once the video is ready.</p>
              )}
            </div>
          )}
        </div>

        <div className="music-video-body">
          {error ? (
            <div className="music-video-error">
              {error}
            </div>
          ) : stream?.music_video === false ? (
            <div className="music-video-artwork">
              {stream.thumbnail_url && !artFailed ? (
                <img
                  src={stream.thumbnail_url}
                  alt={stream.title || "Song artwork"}
                  onError={() => setArtFailed(true)}
                />
              ) : (
                <p>No cover art for this song.</p>
              )}
            </div>
          ) : videoSrc ? (
            <>
              {isLoading && (
                <div className="music-video-loading-overlay">
                  <Loader size={30} className="spinner" />
                  <span>Preparing music video…</span>
                </div>
              )}
              <video
                ref={videoRef}
                className={`music-video-element ${isLoading ? "hidden" : ""}`}
                src={playHlsWithLibrary ? undefined : videoSrc}
                playsInline
                controls={false}
                muted={videoMuted}
                poster={stream?.thumbnail_url}
                onLoadedMetadata={() => {
                  const video = videoRef.current;
                  if (video?.videoWidth && video.videoHeight) {
                    setResolution(`${video.videoWidth}×${video.videoHeight}`);
                  }
                  onVideoMetadata?.();
                }}
                onLoadedData={reportReady}
                onCanPlay={reportReady}
                onCanPlayThrough={reportReady}
                onProgress={reportReady}
                onEnded={onEnded}
                onError={onPlaybackError}
              />
            </>
          ) : isLoading ? (
            <div className="music-video-loading">
              <Loader size={20} className="spinner" />
              <span>Loading music video…</span>
            </div>
          ) : (
            <div className="music-video-error">Music video stream is missing.</div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Loader, X } from "lucide-react";
import "./styles/lyricsPage.css";

interface LyricLine {
  start_ms: number;
  end_ms?: number | null;
  text: string;
}

interface LyricResponse {
  song_name: string;
  artist: string;
  time_synced: boolean;
  synced: boolean;
  source: string;
  lyrics: string;
  lines: LyricLine[];
}

interface LyricsPageProps {
  isOpen: boolean;
  apiBaseUrl: string;
  songTitle: string;
  artist: string;
  audioRef: RefObject<HTMLMediaElement | null>;
  isSidebarCollapsed: boolean;
  isMobileView: boolean;
  playerHeight: number;
  onClose: () => void;
}

const NOISE_WRAPPER =
  /\s*[([【\[][^)\]】]*?(official|lyric|lyrics|audio|video|visualizer|karaoke|instrumental|live|performance|mv|m\/v|hd|4k|color coded|colour coded|music video|topic)[^)\]】]*[)\]】\]]/gi;
const FEAT_WRAPPER = /\s*[([【\[]\s*(feat|ft|featuring)\.?\s+[^)\]】\]]*[)\]】\]]/gi;
const QUOTED_TITLE =
  /(?:^|\s)(?:'([^']+)'|"([^"]+)"|‘([^’]+)’|“([^”]+)”|「([^」]+)」|『([^』]+)』)(?=\s|$)/g;

const lyricArtist = (artist: string) =>
  artist.replace(/\s*-\s*topic$/i, "").replace(/\s*vevo$/i, "").trim();

const lyricTitle = (title: string, artist: string) => {
  const cleanArtist = lyricArtist(artist);
  let name = title
    .replace(NOISE_WRAPPER, " ")
    .replace(FEAT_WRAPPER, " ")
    .replace(/\s+/g, " ")
    .trim();

  const quoted = [...name.matchAll(QUOTED_TITLE)]
    .map((match) => match.slice(1).find(Boolean)?.trim() || "")
    .filter((part) => part && part.toLowerCase() !== cleanArtist.toLowerCase());
  if (quoted.length > 0) {
    return quoted.sort((a, b) => b.length - a.length)[0];
  }

  const artistKey = cleanArtist.toLowerCase();
  if (artistKey && name.includes(" - ")) {
    const parts = name.split(" - ").map((part) => part.trim()).filter(Boolean);
    const rest = parts.filter((part) => part.toLowerCase() !== artistKey);
    if (rest.length > 0 && rest.length < parts.length) name = rest.join(" - ");
  }

  if (artistKey && name.toLowerCase().startsWith(artistKey)) {
    name = name.slice(cleanArtist.length).trim();
    name = name.replace(/^[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]+\s+/, "");
  }

  name = name.replace(/^(?:official\s+)?(?:audio|video|mv|m\/v|lyrics)\s*[-:|]?\s*/i, "");
  name = name.replace(/\s*[-:|]?\s*(?:official\s+)?(?:audio|video|mv|m\/v|lyrics(?:\s+video)?)$/i, "");
  name = name.replace(/^[-|:]\s*|\s*[-|:]$/g, "").trim();
  return name || title.trim();
};

const activeLineIndex = (lines: LyricLine[], currentMs: number) => {
  let index = 0;
  lines.forEach((line, i) => {
    if (currentMs >= line.start_ms) index = i;
  });
  return index;
};

export const LyricsPage = ({
  isOpen,
  apiBaseUrl,
  songTitle,
  artist,
  audioRef,
  isSidebarCollapsed,
  isMobileView,
  playerHeight,
  onClose,
}: LyricsPageProps) => {
  const [lyrics, setLyrics] = useState<LyricResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const [frameLeft, setFrameLeft] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      if (isMobileView) {
        setFrameLeft(0);
        return;
      }
      const sidebar = document.querySelector(".sidebar");
      const width = sidebar?.getBoundingClientRect().width;
      setFrameLeft(width && width > 0 ? Math.round(width) : isSidebarCollapsed ? 80 : 240);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [isOpen, isMobileView, isSidebarCollapsed]);

  useEffect(() => {
    if (!isOpen || !apiBaseUrl || !songTitle || !artist) return;
    const controller = new AbortController();
    setStatus("loading");
    setError("");
    setLyrics(null);
    setActiveIndex(0);

    const load = async () => {
      const url = `${apiBaseUrl}/lyrics?song_name=${encodeURIComponent(lyricTitle(songTitle, artist))}&artist=${encodeURIComponent(lyricArtist(artist))}`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "ngrok-skip-browser-warning": "true",
        },
      });
      if (!response.ok) {
        let detail = "Couldn't find lyrics for this song.";
        try {
          const data = await response.json();
          if (typeof data?.detail === "string" && data.detail.trim() && data.detail !== "Not Found") {
            detail = data.detail;
          }
        } catch {
          /* The body was not JSON. */
        }
        throw new Error(detail);
      }
      const data = (await response.json()) as LyricResponse;
      if (!controller.signal.aborted) {
        setLyrics(data);
        setStatus("ready");
      }
    };

    void load().catch((loadError) => {
      if (controller.signal.aborted) return;
      setError(loadError instanceof Error ? loadError.message : "Couldn't find lyrics for this song.");
      setStatus("error");
    });

    return () => controller.abort();
  }, [isOpen, apiBaseUrl, songTitle, artist]);

  const timedLines = useMemo(
    () => (lyrics?.lines || []).filter((line) => line.text.trim()),
    [lyrics]
  );
  const isTimed = Boolean((lyrics?.time_synced || lyrics?.synced) && timedLines.length > 0);

  useEffect(() => {
    if (!isOpen || !isTimed) return;
    let frame = 0;
    const tick = () => {
      const currentMs = (audioRef.current?.currentTime || 0) * 1000;
      const nextIndex = activeLineIndex(timedLines, currentMs);
      setActiveIndex((current) => (current === nextIndex ? current : nextIndex));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isOpen, isTimed, audioRef, timedLines]);

  useEffect(() => {
    if (!isTimed) return;
    const scroller = scrollerRef.current;
    const line = lineRefs.current[activeIndex];
    if (!scroller || !line) return;
    const top = line.offsetTop - scroller.clientHeight / 2 + line.clientHeight / 2;
    scroller.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [activeIndex, isTimed]);

  if (!isOpen) return null;

  const top = isMobileView ? 60 : 70;
  const left = frameLeft;

  return (
    <div
      className="lyrics-overlay"
      style={{
        top,
        left,
        width: `calc(100% - ${left}px)`,
        bottom: 0,
        paddingBottom: playerHeight,
      }}
    >
      <div className="lyrics-shell">
        <header className="lyrics-header">
          <div className="lyrics-heading">
            <p>{lyrics?.song_name || lyricTitle(songTitle, artist)}</p>
            <span>{lyrics?.artist || lyricArtist(artist)}</span>
          </div>
          <button type="button" className="lyrics-close" onClick={onClose} title="Close lyrics">
            <X size={18} />
          </button>
        </header>

        <div className="lyrics-stage" ref={scrollerRef}>
          {status === "loading" && (
            <div className="lyrics-status">
              <Loader size={22} className="spinner" />
              <span>Finding lyrics…</span>
            </div>
          )}
          {status === "error" && <p className="lyrics-status">{error}</p>}
          {status === "ready" && isTimed && (
            <div className="lyrics-synced">
              {timedLines.map((line, index) => (
                <p
                  key={`${line.start_ms}-${index}`}
                  ref={(node) => {
                    lineRefs.current[index] = node;
                  }}
                  className={`lyrics-line ${index === activeIndex ? "is-active" : ""} ${index < activeIndex ? "is-past" : ""}`}
                >
                  {line.text}
                </p>
              ))}
            </div>
          )}
          {status === "ready" && !isTimed && (
            <p className="lyrics-plain">{lyrics?.lyrics || "No lyrics for this song."}</p>
          )}
        </div>
      </div>
    </div>
  );
};

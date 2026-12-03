import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { ContentRenderer } from "./components/ContentRenderer";
import { MusicPlayer } from "./components/utils/MusicPlayer/MusicPlayer";
import { MiniPlayerTrigger } from "./components/MiniPlayerTrigger";
import { MusicVideoPlayer } from "./components/utils/MusicVideoPlayer/MusicVideoPlayer";
import { lookupMusicVideo } from "./components/utils/MusicVideoPlayer/lookupMusicVideo";
import { LyricsPage } from "./components/Lyrics Page/lyricsPage";
import { SignUpModal } from "./components/SignUpModal";
import { RegisterPage } from "./components/credentials/Register/RegisterPage";
import { LoginModal } from "./components/credentials/Login/LoginModal";
import { SESSION_EXPIRED_EVENT } from "./components/credentials/session";
import { LikedSongsProvider } from "./components/Playlist/likedSongs";
import type { Song, TopArtist, TopSong, VideoStreamResponse } from "./types";
import "./css/main.css";
import "./css/responsive.css";
import "react-easy-crop/react-easy-crop.css";

// Base URL is now fetched dynamically, fallback kept for resilience
const FALLBACK_API_URL = "https://instinctually-monosodium-shawnda.ngrok-free.app";

const API_HEADERS = {
  Accept: "application/json",
  "ngrok-skip-browser-warning": "true",
  "User-Agent": "HanyaMusic/1.0",
};

const FEATURE_KEYS = ["energy", "danceability", "valence", "tempo", "acousticness", "instrumentalness", "speechiness", "liveness", "loudness"] as const;

const normalizeSongText = (value: string) =>
  value
    .toLowerCase()
    .replace(/\((?:official|audio|video|lyrics|lyric|visualizer)[^)]*\)/gi, " ")
    .replace(/\b(?:official|audio|video|lyrics|lyric|visualizer|hd|4k)\b/gi, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const readSongDetails = (data: Record<string, unknown>): Partial<Song> => {
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
  const genres = Array.isArray(data.genres)
    ? data.genres.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : undefined;
  const rawFeatures = data.features;
  const features: Song["features"] = {};
  if (rawFeatures && typeof rawFeatures === "object") {
    for (const key of FEATURE_KEYS) {
      const value = (rawFeatures as Record<string, unknown>)[key];
      if (typeof value === "number" && Number.isFinite(value)) features[key] = value;
    }
  }
  const details: Partial<Song> = {};
  const album = text(data.album);
  const description = text(data.description);
  const format = text(data.format);
  const quality = text(data.quality);
  if (album) details.album = album;
  if (description) details.description = description;
  if (format) details.format = format;
  if (quality) details.quality = quality;
  if (genres?.length) details.genres = genres;
  if (Object.keys(features).length) details.features = features;
  return details;
};

const hasSongDetails = (song: Partial<Song>) =>
  Boolean(song.album || song.genres?.length || song.description || song.features);

const sameSongRecord = (row: Record<string, unknown>, song: Song) => {
  const rowTitle = normalizeSongText(typeof row.title === "string" ? row.title : "");
  const songTitle = normalizeSongText(song.title);
  if (!rowTitle || !songTitle) return false;
  const titleMatches = rowTitle === songTitle || rowTitle.includes(songTitle) || songTitle.includes(rowTitle);
  if (!titleMatches) return false;
  const rowArtist = normalizeSongText(typeof row.artist === "string" ? row.artist : "");
  const songArtist = normalizeSongText(song.uploader || "");
  if (!rowArtist || !songArtist) return true;
  return rowArtist.includes(songArtist) || songArtist.includes(rowArtist) || rowTitle.includes(songArtist) || songTitle.includes(rowArtist);
};

const fetchGenreSongDetails = async (apiBaseUrl: string, song: Song): Promise<Partial<Song> | null> => {
  const query = song.title.trim();
  if (query.length < 2) return null;
  const response = await fetch(`${apiBaseUrl.replace(/\/$/, "")}/genre/song?q=${encodeURIComponent(query)}&limit=8`, {
    method: "GET",
    headers: API_HEADERS,
  });
  if (!response.ok) return null;
  const data = await response.json();
  if (!Array.isArray(data)) return null;
  const rows = data.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object");
  const chosen = rows.find((row) => row.videoId === song.videoId) || rows.find((row) => sameSongRecord(row, song));
  if (!chosen) return null;
  const details = readSongDetails(chosen);
  return hasSongDetails(details) ? details : null;
};

const fetchStreamDetails = async (apiBaseUrl: string, videoId: string): Promise<Partial<Song> | null> => {
  const response = await fetch(`${apiBaseUrl.replace(/\/$/, "")}/stream/${videoId}`, {
    method: "GET",
    headers: API_HEADERS,
  });
  if (!response.ok) return null;
  const data = await response.json();
  if (!data || typeof data !== "object") return null;
  const details = readSongDetails(data as Record<string, unknown>);
  return hasSongDetails(details) ? details : null;
};

export default function App() {
  const [apiBaseUrl, setApiBaseUrl] = useState<string>("");

  const [activeTab, setActiveTab] = useState("Home");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Song[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isLoadingStream, setIsLoadingStream] = useState(false);
  const [isDebouncing, setIsDebouncing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1.0);
  const [showMusicPlayer, setShowMusicPlayer] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'one' | 'all'>('off');
  const [isMusicVideoActive, setIsMusicVideoActive] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [mvStream, setMvStream] = useState<VideoStreamResponse | null>(null);
  const [isLoadingMv, setIsLoadingMv] = useState(false);
  const [isMvVideoReady, setIsMvVideoReady] = useState(false);
  const [isMvAudioReady, setIsMvAudioReady] = useState(false);
  const [mvError, setMvError] = useState<string | null>(null);
  const [musicPlayerHeight, setMusicPlayerHeight] = useState(100);
  const [topArtists, setTopArtists] = useState<TopArtist[]>([]);
  const [topGlobalSongs, setTopGlobalSongs] = useState<TopSong[]>([]);
  const [topCountrySongs, setTopCountrySongs] = useState<TopSong[]>([]);
  const [userCountry, setUserCountry] = useState<string>('us');
  const [isLoadingHomeData, setIsLoadingHomeData] = useState(false);
  const [showSignUpModal, setShowSignUpModal] = useState(false);
  const [showRegisterPage, setShowRegisterPage] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userData, setUserData] = useState<{
    id: number;
    username: string;
    email: string;
    display_name?: string;
    avatar_url?: string;
  } | null>(null);
  const [genreName, setGenreName] = useState<string | null>(null);
  const [playlist, setPlaylist] = useState<Song[]>([]);
  const [currentSongIndex, setCurrentSongIndex] = useState<number>(-1);
  const [resetHomeCounter, setResetHomeCounter] = useState(0);
  const [artistQueue, setArtistQueue] = useState<{ artistName: string, albumName: string, songs: any[], currentIndex: number } | null>(null);
  const isPlayingFromArtistRef = useRef(false);
  const chartPlayIdRef = useRef(0);
  const songInfoRequestRef = useRef(0);

  const searchDebounceTimer = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const mvAudioRef = useRef<HTMLAudioElement>(null);
  const mvVideoRef = useRef<HTMLVideoElement>(null);
  const resumeTimeRef = useRef<number>(0);
  const resumeWasPlayingRef = useRef<boolean>(false);
  const currentSearchValueRef = useRef("");
  const homeDataLoadedRef = useRef(false);
  const isMusicVideoActiveRef = useRef(false);
  const isMobileViewRef = useRef(false);
  const mvUsesVideoRef = useRef(false);
  const mvRequestRef = useRef(0);
  const playbackRef = useRef<HTMLMediaElement | null>(null);
  const closeMusicVideoRef = useRef<() => void>(() => {});

  // Fetch the actual API base URL from Firebase
  useEffect(() => {
    const fetchTunnelUrl = async () => {
      try {
        const res = await fetch(
          "https://hanyamusic-ac4ce-default-rtdb.asia-southeast1.firebasedatabase.app/firebase.json"
        );
        if (res.ok) {
          const data = await res.json();
          if (data.tunnel_url) {
            setApiBaseUrl(data.tunnel_url);
            return;
          }
        }
        throw new Error("Invalid response structure");
      } catch (err) {
        console.error("Failed to fetch tunnel URL, using fallback:", err);
        setApiBaseUrl(FALLBACK_API_URL);
      }
    };
    fetchTunnelUrl();
  }, []);

  useEffect(() => {
    isMusicVideoActiveRef.current = isMusicVideoActive;
  }, [isMusicVideoActive]);

  useEffect(() => {
    isMobileViewRef.current = isMobileView;
  }, [isMobileView]);

  const mvHasVideo = isMusicVideoActive && mvStream?.music_video === true;
  const usesProxyStream = Boolean(mvHasVideo && isMobileView && mvStream?.stream_url);
  const usesSplitStreams = Boolean(mvHasVideo && !usesProxyStream);

  useLayoutEffect(() => {
    playbackRef.current = usesProxyStream
      ? mvVideoRef.current
      : usesSplitStreams
        ? mvAudioRef.current
        : audioRef.current;
  }, [usesProxyStream, usesSplitStreams, mvStream, isMusicVideoActive, currentSong?.videoId, currentSong?.stream_url]);

  // Handle responsive behavior at 770px
  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      const isMobile = width <= 770;
      setIsMobileView(isMobile);

      if (isMobile) {
        setIsSidebarCollapsed(true);
        setIsSidebarOpen(false);
      } else {
        setIsSidebarCollapsed(false);
        setIsSidebarOpen(true);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Check for existing auth on mount
  useEffect(() => {
    const token = localStorage.getItem('access_token');
    const storedUserData = localStorage.getItem('user_data');

    if (token && storedUserData) {
      try {
        const parsedUserData = JSON.parse(storedUserData);
        setUserData(parsedUserData);
        setIsLoggedIn(true);
      } catch (error) {
        console.error('Failed to parse user data:', error);
        localStorage.removeItem('access_token');
        localStorage.removeItem('user_data');
      }
    }
  }, []);

  useEffect(() => {
    const onSessionExpired = () => {
      setIsLoggedIn(false);
      setUserData(null);
      setLoginNotice("Your login expired. Sign in again.");
      setShowLoginModal(true);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, []);

  // Control audio playback based on isPlaying state
  useEffect(() => {
    const media = playbackRef.current;
    if (!media || !currentSong) return;

    if (isPlaying) {
      const playPromise = media.play();
      if (playPromise !== undefined) {
        playPromise.catch(error => {
          console.error("Audio play failed:", error);
          setIsPlaying(false);
        });
      }
    } else {
      media.pause();
    }
  }, [isPlaying, currentSong, isMusicVideoActive, usesProxyStream, usesSplitStreams, mvStream]);

  // Control volume
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
    if (mvAudioRef.current) mvAudioRef.current.volume = volume;
    if (mvVideoRef.current) mvVideoRef.current.volume = volume;
  }, [volume, usesProxyStream, mvStream]);

  // Update document title based on current song
  useEffect(() => {
    if (currentSong) {
      document.title = `${currentSong.title} - ${currentSong.uploader}`;
    } else {
      document.title = "hanyamusic-web";
    }
  }, [currentSong]);

  // Ensure LoginModal is closed if RegisterPage is opened
  useEffect(() => {
    if (showRegisterPage) {
      setShowLoginModal(false);
      setShowSignUpModal(false);
    }
  }, [showRegisterPage]);

  const toggleSidebar = useCallback(() => {
    if (isMobileView) {
      setIsSidebarOpen(prev => !prev);
      setIsSidebarCollapsed(prev => !prev);
    } else {
      setIsSidebarCollapsed(prev => !prev);
    }
  }, [isMobileView]);

  const handleTabChange = useCallback((tab: string) => {
    setShowLyrics(false);
    if (isMusicVideoActiveRef.current) closeMusicVideoRef.current();

    setGenreName(null);

    if (tab === "Home") {
      setSearchResults([]);
      setSearchQuery("");
      if (currentSearchValueRef.current) currentSearchValueRef.current = "";

      if (activeTab === "Home") {
        setResetHomeCounter(prev => prev + 1);
      }
    }
    setActiveTab(tab);
  }, [activeTab]);

  const handleSearchWithValue = useCallback(async (searchValue: string) => {
    setShowLyrics(false);
    if (isMusicVideoActiveRef.current) closeMusicVideoRef.current();

    setGenreName(null);

    if (!apiBaseUrl || !searchValue || searchValue.length < 2) {
      setSearchResults([]);
      setActiveTab("Home");
      return;
    }

    console.log('Searching with query:', searchValue);

    setIsSearching(true);
    try {
      const url = `${apiBaseUrl}/search?q=${encodeURIComponent(searchValue)}`;
      console.log('Searching:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'ngrok-skip-browser-warning': 'true',
          'User-Agent': 'HanyaMusic/1.0'
        }
      });

      console.log('Response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Error response:', errorText);
        throw new Error(`Search failed: ${response.status}`);
      }

      const data = await response.json();
      console.log('Search results:', data);

      if (!data || data.length === 0) {
        setSearchResults([]);
        setActiveTab("Home");
      } else {
        setSearchResults(data);
        setActiveTab("Home");
      }
    } catch (error: unknown) {
      console.error('Search error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      alert(`Failed to search: ${errorMessage}. Please check the console for details.`);
      setSearchResults([]);
      setActiveTab("Home");
    } finally {
      setIsSearching(false);
    }
  }, [apiBaseUrl]);

  const handleSearchFocus = () => {
    setShowLyrics(false);
    if (isMusicVideoActiveRef.current) closeMusicVideoRef.current();
  };

  const handleSearchInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setShowLyrics(false);
    if (isMusicVideoActiveRef.current) closeMusicVideoRef.current();
    setSearchQuery(value);
    currentSearchValueRef.current = value;

    console.log('User typed in search:', value);

    if (searchDebounceTimer.current) {
      clearTimeout(searchDebounceTimer.current);
    }

    if (!value.trim()) {
      setGenreName(null);
      setSearchResults([]);
      setActiveTab("Home");
      setIsDebouncing(false);
      return;
    }

    setIsDebouncing(true);

    searchDebounceTimer.current = setTimeout(() => {
      setIsDebouncing(false);
      const currentValue = currentSearchValueRef.current.trim();
      if (currentValue.length >= 2) {
        handleSearchWithValue(currentValue);
      }
    }, 2000);
  };

  const clearGenre = useCallback(() => {
    setGenreName(null);
  }, []);

  const handleOpenGenre = useCallback((genre: string) => {
    const name = genre.trim();
    if (!name) return;

    setShowLyrics(false);
    if (isMusicVideoActiveRef.current) closeMusicVideoRef.current();
    setActiveTab("Home");
    setGenreName(name);
  }, []);

  const handleClearSearch = () => {
    console.log('User cleared search');
    clearGenre();
    setSearchQuery("");
    currentSearchValueRef.current = "";
    setSearchResults([]);
    setActiveTab("Home");
    setIsDebouncing(false);

    if (searchDebounceTimer.current) {
      clearTimeout(searchDebounceTimer.current);
      searchDebounceTimer.current = null;
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      console.log('User pressed Enter to search with:', searchQuery);
      if (searchDebounceTimer.current) {
        clearTimeout(searchDebounceTimer.current);
        searchDebounceTimer.current = null;
      }
      setIsDebouncing(false);
      handleSearchWithValue(searchQuery.trim());
    }
  };

  useEffect(() => {
    return () => {
      if (searchDebounceTimer.current) {
        clearTimeout(searchDebounceTimer.current);
      }
    };
  }, []);

  const handlePlaySong = useCallback(async (song: Song, skipOnError: boolean = false, keepMusicVideo: boolean = false) => {
    if (!apiBaseUrl) return;
    const requestId = ++songInfoRequestRef.current;
    const detailsPromise = fetchGenreSongDetails(apiBaseUrl, song).catch(() => null);
    const shouldPlayWithMusicVideo = keepMusicVideo || isMusicVideoActiveRef.current;

    if (shouldPlayWithMusicVideo) {
      setIsMusicVideoActive(true);
      setIsLoadingMv(true);
      setIsMvVideoReady(false);
      setIsMvAudioReady(false);
      setMvError(null);
      setMvStream(null);
      resumeTimeRef.current = 0;
      resumeWasPlayingRef.current = true;
    }

    setIsLoadingStream(true);
    try {
      let resolvedSong = song;

      if (!song.stream_url) {
        const url = `${apiBaseUrl}/stream/${song.videoId}`;
        console.log('Fetching stream:', url);

        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
            'ngrok-skip-browser-warning': 'true',
            'User-Agent': 'HanyaMusic/1.0'
          }
        });

        console.log('Stream response status:', response.status);

        if (!response.ok) {
          const errorText = await response.text();
          console.error('Stream error response:', errorText);
          throw new Error(`Failed to get stream: ${response.status}`);
        }

        const streamData = await response.json();
        console.log('Stream data:', streamData);
        const details = streamData && typeof streamData === "object"
          ? readSongDetails(streamData as Record<string, unknown>)
          : {};

        resolvedSong = {
          ...song,
          ...details,
          stream_url: typeof streamData.stream_url === "string" ? streamData.stream_url : song.stream_url,
        };
      }

      setCurrentSong(resolvedSong);
      if (!hasSongDetails(resolvedSong)) {
        void (async () => {
          const apply = (details: Partial<Song> | null) => {
            if (!details || !hasSongDetails(details) || requestId !== songInfoRequestRef.current) return false;
            setCurrentSong((prev) => {
              if (!prev || prev.videoId !== song.videoId) return prev;
              return { ...prev, ...details, stream_url: prev.stream_url };
            });
            return true;
          };

          if (apply(await detailsPromise)) return;
          for (let attempt = 0; attempt < 4; attempt += 1) {
            await new Promise((resolve) => window.setTimeout(resolve, 1500));
            if (requestId !== songInfoRequestRef.current) return;
            const [fromSongs, fromStream] = await Promise.all([
              fetchGenreSongDetails(apiBaseUrl, song).catch(() => null),
              fetchStreamDetails(apiBaseUrl, song.videoId).catch(() => null),
            ]);
            if (apply(fromSongs) || apply(fromStream)) return;
          }
        })();
      }
      if (!shouldPlayWithMusicVideo) {
        setIsPlaying(true);
        if (audioRef.current) audioRef.current.currentTime = 0;
      } else {
        setIsPlaying(false);
      }
      setShowMusicPlayer(true);

      if (shouldPlayWithMusicVideo) {
        const mvRequestId = ++mvRequestRef.current;
        try {
          const mvData = await lookupMusicVideo(
            apiBaseUrl,
            resolvedSong.title,
            resolvedSong.uploader,
            isMobileViewRef.current,
          );
          if (mvRequestId !== mvRequestRef.current) return;

          if (!mvData.music_video) {
            mvUsesVideoRef.current = false;
            setMvStream(mvData);
            setIsLoadingMv(false);
            setIsPlaying(true);
            if (audioRef.current) audioRef.current.currentTime = 0;
          } else {
            mvUsesVideoRef.current = true;
            resumeTimeRef.current = 0;
            resumeWasPlayingRef.current = true;
            audioRef.current?.pause();
            setMvStream(mvData);
          }
        } catch (mvError: unknown) {
          if (mvRequestId !== mvRequestRef.current) return;
          console.error("MV error:", mvError);
          const msg = mvError instanceof Error ? mvError.message : "Failed to load music video.";
          setMvError(msg);
          mvUsesVideoRef.current = false;
          isMusicVideoActiveRef.current = false;
          setIsMusicVideoActive(false);
          setIsLoadingMv(false);
          setIsPlaying(true);
        }
      }
    } catch (error: unknown) {
      console.error('Stream error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      if (skipOnError && isPlayingFromArtistRef.current && artistQueue) {
        console.log('Skipping failed song, trying next...');
        playNextInArtistQueue(shouldPlayWithMusicVideo);
      } else if (skipOnError && playlist.length > 0) {
        playNextSong(shouldPlayWithMusicVideo);
      } else {
        alert(`Failed to load audio stream: ${errorMessage}`);
      }
      setIsLoadingMv(false);
    } finally {
      setIsLoadingStream(false);
    }
  }, [apiBaseUrl]);

  const handleSetPlaylist = useCallback((songs: Song[], currentIndex: number) => {
    setPlaylist(songs);
    setCurrentSongIndex(currentIndex);
    setArtistQueue(null);
    isPlayingFromArtistRef.current = false;
  }, []);

  const chartSongToQueueItem = (song: TopSong): Song => ({
    videoId: `chart-${song.rank}-${song.song_name}`,
    title: song.song_name,
    uploader: song.artist_name,
    thumbnail_url: song.thumbnail,
    duration: "0:00",
    view_count: "",
    preview_url: song.preview_url
  });

  const handlePlayChartSong = useCallback(async (song: TopSong, sourceList: TopSong[] = []) => {
    if (!apiBaseUrl) return;

    const playId = ++chartPlayIdRef.current;
    isPlayingFromArtistRef.current = false;
    setArtistQueue(null);

    const placeholder = chartSongToQueueItem(song);
    setCurrentSong(placeholder);
    setShowMusicPlayer(true);
    setIsPlaying(false);
    setIsLoadingStream(true);

    if (sourceList.length > 0) {
      const idx = sourceList.findIndex(
        (item) => item.rank === song.rank && item.song_name === song.song_name && item.artist_name === song.artist_name
      );
      setPlaylist(sourceList.map(chartSongToQueueItem));
      setCurrentSongIndex(idx >= 0 ? idx : 0);
    }

    const headers = {
      Accept: "application/json",
      "ngrok-skip-browser-warning": "true",
      "User-Agent": "HanyaMusic/1.0"
    };

    const formatDuration = (duration: unknown) => {
      if (typeof duration === "number") {
        return `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, "0")}`;
      }
      if (typeof duration === "string" && duration) return duration;
      return "0:00";
    };

    try {
      let playerSong: Song | null = null;

      const exactUrl = `${apiBaseUrl}/search/exact?song_title=${encodeURIComponent(song.song_name)}&artist=${encodeURIComponent(song.artist_name)}`;
      const exactResponse = await fetch(exactUrl, { headers });
      if (exactResponse.ok) {
        const songData = await exactResponse.json();
        if (songData && (songData.stream_url || songData.videoId)) {
          playerSong = {
            videoId: songData.videoId || songData.title || placeholder.videoId,
            title: songData.title || song.song_name,
            uploader: songData.uploader || song.artist_name,
            thumbnail_url: songData.thumbnail_url || song.thumbnail,
            duration: formatDuration(songData.duration),
            view_count: songData.view_count || "",
            stream_url: songData.stream_url,
            format: songData.format,
            quality: songData.quality
          };
        }
      }

      if (!playerSong) {
        const searchUrl = `${apiBaseUrl}/search?q=${encodeURIComponent(`${song.song_name} ${song.artist_name}`)}`;
        const searchResponse = await fetch(searchUrl, { headers });
        if (searchResponse.ok) {
          const data = await searchResponse.json();
          if (Array.isArray(data) && data.length > 0) {
            playerSong = data[0];
          }
        }
      }

      if (playId !== chartPlayIdRef.current) return;

      if (!playerSong) {
        throw new Error("No matching track found");
      }

      await handlePlaySong(playerSong);
    } catch (error) {
      if (playId !== chartPlayIdRef.current) return;
      console.error("Failed to play chart song:", error);
      setIsLoadingStream(false);
      alert(`Couldn't play "${song.song_name}". Please try again.`);
    }
  }, [apiBaseUrl, handlePlaySong]);

  const handleSetArtistQueue = useCallback((artistName: string, albumName: string, songs: any[], currentIndex: number) => {
    setArtistQueue({ artistName, albumName, songs, currentIndex });
    isPlayingFromArtistRef.current = true;
  }, []);

  const playNextInArtistQueue = useCallback(async (preferMusicVideo: boolean = false) => {
    if (!apiBaseUrl || !artistQueue || !isPlayingFromArtistRef.current) return;

    const nextIndex = artistQueue.currentIndex + 1;

    if (nextIndex < artistQueue.songs.length) {
      const nextSong = artistQueue.songs[nextIndex];
      console.log('Playing next song in artist queue:', nextSong.song_name);

      try {
        const searchUrl = `${apiBaseUrl}/search/exact?song_title=${encodeURIComponent(nextSong.song_name)}&artist=${encodeURIComponent(artistQueue.artistName)}`;
        const response = await fetch(searchUrl, {
          headers: {
            'Accept': 'application/json',
            'ngrok-skip-browser-warning': 'true',
            'User-Agent': 'HanyaMusic/1.0'
          }
        });

        if (!response.ok) {
          console.error(`Failed to fetch next song: ${response.status}`);
          setArtistQueue(prev => prev ? { ...prev, currentIndex: nextIndex } : null);
          playNextInArtistQueue(preferMusicVideo);
          return;
        }

        const songData = await response.json();

        if (!songData.stream_url) {
          console.log('Next song has no stream_url, skipping...');
          setArtistQueue(prev => prev ? { ...prev, currentIndex: nextIndex } : null);
          playNextInArtistQueue(preferMusicVideo);
          return;
        }

        const playerSong: Song = {
          videoId: songData.title || `${nextSong.song_name}-${artistQueue.artistName}`,
          title: songData.title || nextSong.song_name,
          uploader: artistQueue.artistName,
          thumbnail_url: songData.thumbnail_url || nextSong.thumbnail,
          duration: songData.duration ? `${Math.floor(songData.duration / 60)}:${String(songData.duration % 60).padStart(2, '0')}` : "0:00",
          view_count: "0",
          stream_url: songData.stream_url,
          format: songData.format,
          quality: songData.quality
        };

        setArtistQueue(prev => prev ? { ...prev, currentIndex: nextIndex } : null);
        handlePlaySong(playerSong, true, preferMusicVideo);
      } catch (error) {
        console.error('Error playing next song in queue:', error);
        setArtistQueue(prev => prev ? { ...prev, currentIndex: nextIndex } : null);
        playNextInArtistQueue(preferMusicVideo);
      }
    } else {
      console.log('Reached end of artist queue');
      isPlayingFromArtistRef.current = false;
    }
  }, [apiBaseUrl, artistQueue, handlePlaySong]);

  const playNextSong = useCallback(async (preferMusicVideo: boolean = false) => {
    if (!apiBaseUrl || playlist.length === 0 || currentSongIndex === -1 || isLoadingStream) return;

    const nextIndex = currentSongIndex + 1;
    if (nextIndex >= playlist.length) {
      console.log('End of playlist reached');
      return;
    }

    const nextSong = playlist[nextIndex];
    setCurrentSongIndex(nextIndex);

    try {
      const searchUrl = `${apiBaseUrl}/search/exact?song_title=${encodeURIComponent(nextSong.title)}&artist=${encodeURIComponent(nextSong.uploader)}`;
      console.log('Auto-playing next song:', searchUrl);

      const response = await fetch(searchUrl, {
        headers: {
          'Accept': 'application/json',
          'ngrok-skip-browser-warning': 'true',
          'User-Agent': 'HanyaMusic/1.0'
        }
      });

      if (!response.ok) {
        console.error(`Failed to fetch next song: ${response.status}`);
        return;
      }

      const songData = await response.json();

      const playerSong: Song = {
        ...nextSong,
        stream_url: songData.stream_url,
        format: songData.format,
        quality: songData.quality,
        duration: songData.duration ? `${Math.floor(songData.duration / 60)}:${String(songData.duration % 60).padStart(2, '0')}` : nextSong.duration
      };

      handlePlaySong(playerSong, false, preferMusicVideo);
    } catch (error) {
      console.error('Error playing next song:', error);
    }
  }, [apiBaseUrl, playlist, currentSongIndex, isLoadingStream, handlePlaySong]);

  // Add event listener for when audio ends to auto-play next song
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleEnded = () => {
      if (mvUsesVideoRef.current) return;
      const keepMusicVideo = isMusicVideoActiveRef.current;
      console.log('Song ended, checking what to play next...');

      if (isPlayingFromArtistRef.current && artistQueue) {
        playNextInArtistQueue(keepMusicVideo);
      } else if (playlist.length > 0) {
        playNextSong(keepMusicVideo);
      }
    };

    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('ended', handleEnded);
    };
  }, [playNextSong, playNextInArtistQueue, artistQueue, playlist]);

  const handleClosePlayer = useCallback(() => {
    mvUsesVideoRef.current = false;
    mvRequestRef.current += 1;
    isMusicVideoActiveRef.current = false;
    setIsMusicVideoActive(false);
    setMvStream(null);
    setMvError(null);
    setIsLoadingMv(false);
    if (mvAudioRef.current) {
      mvAudioRef.current.pause();
      mvAudioRef.current.currentTime = 0;
    }
    if (mvVideoRef.current) {
      mvVideoRef.current.pause();
      try {
        mvVideoRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }

    setShowMusicPlayer(false);
    setShowLyrics(false);
    setCurrentSong(null);
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, []);

  const togglePlayPause = useCallback(() => {
    if (!currentSong) return;
    setIsPlaying(prev => !prev);
  }, [currentSong]);

  const handleTimeUpdate = () => {
    // No-op: Time updates are handled internally by MusicPlayer via RAF
  };

  const handleLoadedMetadata = (event: React.SyntheticEvent<HTMLAudioElement>) => {
    const nextDuration = event.currentTarget.duration;
    if (Number.isFinite(nextDuration) && nextDuration > 0) setDuration(nextDuration);
  };

  const seekPlayback = useCallback((nextTime: number) => {
    const media = playbackRef.current;
    if (!media) return;
    media.currentTime = nextTime;
    if (usesSplitStreams && mvVideoRef.current && mvVideoRef.current !== media) {
      try {
        mvVideoRef.current.currentTime = nextTime;
      } catch {
        // ignore
      }
    }
  }, [usesSplitStreams]);

  const handleProgressClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const media = playbackRef.current;
    if (!currentSong || duration === 0 || !media) return;

    const progressBar = e.currentTarget;
    const rect = progressBar.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;
    const percentage = clickX / width;
    seekPlayback(percentage * duration);
  }, [currentSong, duration, seekPlayback]);

  const handleVolumeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value) / 100;
    setVolume(newVolume);
  }, []);

  const handleSkipBack = useCallback(() => {
    const media = playbackRef.current;
    if (!currentSong || !media) return;
    seekPlayback(Math.max(0, media.currentTime - 10));
  }, [currentSong, seekPlayback]);

  const handleSkipForward = useCallback(() => {
    const media = playbackRef.current;
    if (!currentSong || !media) return;
    seekPlayback(Math.min(duration, media.currentTime + 10));
  }, [currentSong, duration, seekPlayback]);

  const handleToggleShuffle = useCallback(() => {
    setIsShuffle(prev => !prev);
  }, []);

  const handleToggleRepeat = useCallback(() => {
    setRepeatMode(prev => {
      if (prev === 'off') return 'one';
      if (prev === 'one') return 'all';
      return 'off';
    });
  }, []);

  const closeMusicVideo = useCallback(() => {
    const wasVideo = mvUsesVideoRef.current;
    const continueAt = playbackRef.current?.currentTime;
    const keepPlaying = isPlaying;
    mvUsesVideoRef.current = false;
    mvRequestRef.current += 1;
    isMusicVideoActiveRef.current = false;
    setIsMusicVideoActive(false);
    setMvStream(null);
    setMvError(null);
    setIsLoadingMv(false);

    if (mvAudioRef.current) mvAudioRef.current.pause();
    if (mvVideoRef.current) mvVideoRef.current.pause();

    setIsMvVideoReady(false);
    setIsMvAudioReady(false);

    if (!wasVideo) return;

    const mainAudio = audioRef.current;
    if (mainAudio && currentSong) {
      const nextTime = Number.isFinite(continueAt) ? continueAt as number : resumeTimeRef.current || 0;
      mainAudio.currentTime = nextTime;
      setDuration(mainAudio.duration || duration);
      setIsPlaying(keepPlaying);
    }
  }, [currentSong, duration, isPlaying]);

  closeMusicVideoRef.current = closeMusicVideo;

  const handleToggleMusicVideo = useCallback(async () => {
    if (!apiBaseUrl || !currentSong) return;
    setShowLyrics(false);

    if (isMusicVideoActiveRef.current) {
      closeMusicVideo();
      return;
    }

    const requestId = ++mvRequestRef.current;
    resumeWasPlayingRef.current = isPlaying;
    isMusicVideoActiveRef.current = true;
    mvUsesVideoRef.current = false;
    setIsMusicVideoActive(true);
    setIsLoadingMv(true);
    setIsMvVideoReady(false);
    setIsMvAudioReady(false);
    setMvError(null);
    setMvStream(null);

    try {
      const data = await lookupMusicVideo(
        apiBaseUrl,
        currentSong.title,
        currentSong.uploader,
        isMobileViewRef.current,
      );
      if (requestId !== mvRequestRef.current) return;

      if (!data.music_video) {
        setMvStream(data);
        setIsLoadingMv(false);
        return;
      }

      resumeTimeRef.current = audioRef.current?.currentTime || 0;
      resumeWasPlayingRef.current = audioRef.current ? !audioRef.current.paused : isPlaying;
      audioRef.current?.pause();
      setIsPlaying(false);
      mvUsesVideoRef.current = true;
      setMvStream(data);
    } catch (e: unknown) {
      if (requestId !== mvRequestRef.current) return;
      console.error("MV error:", e);
      const msg = e instanceof Error ? e.message : "Failed to load music video.";
      setMvError(msg);
      setIsLoadingMv(false);
    }
  }, [apiBaseUrl, currentSong, isPlaying, closeMusicVideo]);

  const finishMusicVideo = useCallback(() => {
    if (mvAudioRef.current) mvAudioRef.current.pause();
    if (mvVideoRef.current) mvVideoRef.current.pause();

    if (isPlayingFromArtistRef.current && artistQueue) {
      playNextInArtistQueue(true);
    } else if (playlist.length > 0) {
      playNextSong(true);
    } else {
      mvUsesVideoRef.current = false;
      isMusicVideoActiveRef.current = false;
      setIsPlaying(false);
      setIsMusicVideoActive(false);
      setMvStream(null);
      setMvError(null);
      setIsLoadingMv(false);
    }
  }, [artistQueue, playlist.length, playNextInArtistQueue, playNextSong]);

  // Keep the muted video on the separate audio clock.
  // After play starts the picture settles about 50ms ahead of the sound and stays
  // there, which reads as the video being early. Ease that back with a short
  // speed change. A gap past a quarter second is the wrong moment, so seek once
  // and wait instead of restarting the picture on every tick.
  useEffect(() => {
    if (!usesSplitStreams) return;
    const audio = mvAudioRef.current;
    const video = mvVideoRef.current;
    if (!audio || !video) return;

    let seekLocked = false;
    let unlockTimer = 0;

    const canSeekTo = (time: number) => {
      if (video.seekable.length === 0) return video.readyState >= 1;
      for (let i = 0; i < video.seekable.length; i++) {
        if (video.seekable.start(i) - 0.25 <= time && video.seekable.end(i) >= time - 0.05) return true;
      }
      return false;
    };

    const snapToAudio = () => {
      if (video.seeking || seekLocked) return;
      if (video.readyState < 1 || !canSeekTo(audio.currentTime)) return;
      seekLocked = true;
      video.playbackRate = 1;
      window.clearTimeout(unlockTimer);
      unlockTimer = window.setTimeout(() => {
        seekLocked = false;
      }, 500);
      try {
        video.currentTime = audio.currentTime;
      } catch {
        seekLocked = false;
      }
    };

    const bufferedAhead = () => {
      const time = video.currentTime || 0;
      for (let i = 0; i < video.buffered.length; i++) {
        if (video.buffered.start(i) - 0.15 <= time && video.buffered.end(i) >= time) {
          return video.buffered.end(i) - time;
        }
      }
      return 0;
    };

    const sync = () => {
      if (video.seeking || seekLocked) return;

      if (audio.paused) {
        if (!video.paused) video.pause();
        if (video.playbackRate !== 1) video.playbackRate = 1;
        return;
      }

      const drift = (video.currentTime || 0) - audio.currentTime;
      const gap = Math.abs(drift);
      if (gap > 0.25) {
        if (!video.paused) video.pause();
        snapToAudio();
        return;
      }

      if (video.readyState < 3 || bufferedAhead() < 0.3) return;

      if (video.paused && !video.ended) {
        const playPromise = video.play();
        if (playPromise !== undefined) playPromise.catch(() => undefined);
      }

      if (gap > 0.02) {
        const pull = Math.max(-0.05, Math.min(0.05, drift / 0.7));
        video.playbackRate = 1 - pull;
      } else if (video.playbackRate !== 1) {
        video.playbackRate = 1;
      }
    };

    const onPause = () => {
      video.pause();
      video.playbackRate = 1;
    };
    const unlock = () => {
      seekLocked = false;
      window.clearTimeout(unlockTimer);
    };

    audio.addEventListener("play", sync);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("seeking", snapToAudio);
    audio.addEventListener("seeked", snapToAudio);
    video.addEventListener("seeked", unlock);
    video.addEventListener("playing", sync);

    const timer = window.setInterval(sync, 100);
    sync();

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(unlockTimer);
      audio.removeEventListener("play", sync);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("seeking", snapToAudio);
      audio.removeEventListener("seeked", snapToAudio);
      video.removeEventListener("seeked", unlock);
      video.removeEventListener("playing", sync);
      video.playbackRate = 1;
    };
  }, [usesSplitStreams, mvStream]);

  // Start playback once the music video media is buffered.
  useEffect(() => {
    if (!mvHasVideo || !isLoadingMv) return;
    if (!(usesProxyStream ? isMvVideoReady : isMvAudioReady && isMvVideoReady)) return;

    const media = playbackRef.current;
    const video = mvVideoRef.current;
    if (usesSplitStreams && media && video && !video.seeking) {
      const target = media.currentTime;
      const gap = Math.abs((video.currentTime || 0) - target);
      if (gap > 0.2) {
        try {
          video.currentTime = target;
        } catch {
          // The picture stream may still be opening.
        }
      }
    }

    if (resumeWasPlayingRef.current) {
      setIsPlaying(true);
    }
    setIsLoadingMv(false);
  }, [mvHasVideo, isLoadingMv, isMvVideoReady, isMvAudioReady, usesProxyStream, usesSplitStreams]);

  // Track the floating player so the video and lyrics stop at its top edge.
  useEffect(() => {
    if (!showMusicPlayer) return;
    const el = document.querySelector(".music-player.show");
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const next = Math.max(96, Math.round(window.innerHeight - rect.top));
      setMusicPlayerHeight((current) => (current === next ? current : next));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [showMusicPlayer, isMobileView, isSidebarCollapsed]);

  // Keep the muted video play/pause aligned when toggling isPlaying.
  useEffect(() => {
    if (!usesSplitStreams) return;
    const v = mvVideoRef.current;
    if (!v) return;
    if (isPlaying) {
      const audio = mvAudioRef.current;
      if (audio && !v.seeking && Math.abs((v.currentTime || 0) - audio.currentTime) > 0.25 && v.readyState >= 1) {
        try {
          v.currentTime = audio.currentTime;
        } catch {
          // The sync loop retries once the picture can move.
        }
      }
      if (v.seeking) return;
      const p = v.play();
      if (p !== undefined) p.catch(() => undefined);
    } else {
      v.pause();
    }
  }, [usesSplitStreams, isPlaying]);

  const handleToggleMenu = useCallback(() => {
    if (!currentSong) return;
    setShowLyrics((open) => {
      const next = !open;
      if (next && isMusicVideoActiveRef.current) closeMusicVideo();
      return next;
    });
  }, [currentSong, closeMusicVideo]);

  const handleToggleMic = useCallback(() => {
    console.log('Mic button clicked - implement voice search');
  }, []);

  const handleShowSignUp = useCallback(() => {
    setShowSignUpModal(true);
  }, []);

  const handleContinueToRegister = useCallback(() => {
    setShowSignUpModal(false);
    setShowLoginModal(false);
    setShowRegisterPage(true);
  }, []);

  const handleDirectRegister = useCallback(() => {
    setShowLoginModal(false);
    setShowSignUpModal(false);
    setShowRegisterPage(true);
  }, []);

  const handleRegisterSuccess = useCallback((newUserData: any) => {
    setUserData({
      id: newUserData.id,
      username: newUserData.username,
      email: newUserData.email,
      display_name: newUserData.display_name,
      avatar_url: newUserData.avatar_url
    });
    setIsLoggedIn(true);
    setShowRegisterPage(false);
    setActiveTab("Home");
  }, []);

  const handleLoginSuccess = useCallback((newUserData: any) => {
    setUserData({
      id: newUserData.id,
      username: newUserData.username,
      email: newUserData.email,
      display_name: newUserData.display_name,
      avatar_url: newUserData.avatar_url
    });
    setIsLoggedIn(true);
    setShowLoginModal(false);
    setLoginNotice(null);
    setActiveTab("Home");
  }, []);

  const handleSignIn = useCallback(() => {
    setLoginNotice(null);
    setShowLoginModal(true);
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_data');
    setIsLoggedIn(false);
    setUserData(null);
    setActiveTab("Home");
  }, []);

  const handleSettings = useCallback(() => {
    alert("Settings are on the way.");
  }, []);

  // Detect user country using IP geolocation
  const detectUserCountry = async (): Promise<string> => {
    try {
      const response = await fetch('https://ipapi.co/json/', {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        const countryCode = data.country_code?.toLowerCase() || 'us';
        console.log('Detected country:', countryCode);
        return countryCode;
      }
    } catch (error) {
      console.error('Failed to detect country:', error);
    }
    return 'us';
  };

  const fetchTopGlobalArtists = async () => {
    if (!apiBaseUrl) return;
    try {
      const response = await fetch(`${apiBaseUrl}/topglobalartists`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'ngrok-skip-browser-warning': 'true',
          'User-Agent': 'HanyaMusic/1.0'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch top artists: ${response.status}`);
      }

      const data = await response.json();
      setTopArtists(data.artists || []);
    } catch (error) {
      console.error('Error fetching top global artists:', error);
      setTopArtists([]);
    }
  };

  const fetchTopGlobalSongs = async () => {
    if (!apiBaseUrl) return;
    try {
      const response = await fetch(`${apiBaseUrl}/topglobalsongs`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'ngrok-skip-browser-warning': 'true',
          'User-Agent': 'HanyaMusic/1.0'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch top songs: ${response.status}`);
      }

      const data = await response.json();
      setTopGlobalSongs(data.songs || []);
    } catch (error) {
      console.error('Error fetching top global songs:', error);
      setTopGlobalSongs([]);
    }
  };

  const fetchTopCountrySongs = async (country: string) => {
    if (!apiBaseUrl) return;
    try {
      const response = await fetch(`${apiBaseUrl}/topcountrysongs/${country}`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'ngrok-skip-browser-warning': 'true',
          'User-Agent': 'HanyaMusic/1.0'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch country songs: ${response.status}`);
      }

      const data = await response.json();
      setTopCountrySongs(data.songs || []);
    } catch (error) {
      console.error('Error fetching top country songs:', error);
      setTopCountrySongs([]);
    }
  };

  // Fetch home page data when activeTab is Home and apiBaseUrl is available
  useEffect(() => {
    if (apiBaseUrl && activeTab === "Home" && searchResults.length === 0 && !homeDataLoadedRef.current) {
      setIsLoadingHomeData(true);
      homeDataLoadedRef.current = true;

      const loadHomeData = async () => {
        const country = await detectUserCountry();
        setUserCountry(country);

        await Promise.all([
          fetchTopGlobalArtists(),
          fetchTopGlobalSongs(),
          fetchTopCountrySongs(country)
        ]);

        setIsLoadingHomeData(false);
      };

      loadHomeData();
    }

    if (searchResults.length > 0) {
      homeDataLoadedRef.current = false;
    }
  }, [apiBaseUrl, activeTab, searchResults.length]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && currentSong) {
        handleClosePlayer();
      }
      if (e.key === ' ' && e.target === document.body) {
        e.preventDefault();
        if (currentSong) {
          togglePlayPause();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentSong, isPlaying]);

  if (!apiBaseUrl) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#1a1a1a', color: '#fff' }}>
        Connecting to server…
      </div>
    );
  }

  return (
    <LikedSongsProvider apiBaseUrl={apiBaseUrl} isLoggedIn={isLoggedIn}>
    <div className="app-container">
      {/* Sidebar */}
      <Sidebar
        activeTab={activeTab}
        isSidebarCollapsed={isSidebarCollapsed}
        isMobileView={isMobileView}
        isSidebarOpen={isSidebarOpen}
        isLoggedIn={isLoggedIn}
        setActiveTab={handleTabChange}
        toggleSidebar={toggleSidebar}
        setIsSidebarOpen={setIsSidebarOpen}
        setIsSidebarCollapsed={setIsSidebarCollapsed}
      />

      {/* Sidebar Overlay for Mobile */}
      {isMobileView && isSidebarOpen && (
        <div
          className="sidebar-overlay show"
          onClick={() => {
            setIsSidebarOpen(false);
            setIsSidebarCollapsed(true);
          }}
        />
      )}

      {/* Top Bar */}
      <TopBar
        searchQuery={searchQuery}
        isSearching={isSearching}
        isSidebarCollapsed={isSidebarCollapsed}
        isMobileView={isMobileView}
        isLoggedIn={isLoggedIn}
        userData={userData}
        onSignIn={handleSignIn}
        onSignUp={handleDirectRegister}
        onLogout={handleLogout}
        onSettings={handleSettings}
        onSearchChange={handleSearchInputChange}
        onSearchFocus={handleSearchFocus}
        onKeyPress={handleKeyPress}
        onClearSearch={handleClearSearch}
        onToggleSidebar={toggleSidebar}
      />

      {/* Main Content */}
      <div className={`main-content fade-in ${isSidebarCollapsed ? "collapsed" : ""}`}>
        <ContentRenderer
          activeTab={activeTab}
          searchResults={searchResults}
          searchQuery={searchQuery}
          isDebouncing={isDebouncing}
          isSearching={isSearching}
          onPlaySong={handlePlaySong}
          topArtists={topArtists}
          topGlobalSongs={topGlobalSongs}
          topCountrySongs={topCountrySongs}
          userCountry={userCountry}
          isLoadingHomeData={isLoadingHomeData}
          onShowSignUp={handleShowSignUp}
          onSearch={handleSearchWithValue}
          onPlayChartSong={handlePlayChartSong}
          apiBaseUrl={apiBaseUrl}
          onSetPlaylist={handleSetPlaylist}
          isPlayingAnySong={currentSong !== null}
          currentSong={currentSong}
          audioRef={audioRef}
          onResetToHome={() => setResetHomeCounter(prev => prev + 1)}
          resetHomeCounter={resetHomeCounter}
          onSetArtistQueue={handleSetArtistQueue}
          artistQueue={artistQueue}
          isLoggedIn={isLoggedIn}
          genreName={genreName}
          onClearGenre={clearGenre}
        />
      </div>

      {/* Mini Player Trigger (Floating Button) */}
      <MiniPlayerTrigger
        currentSong={currentSong}
        showMusicPlayer={showMusicPlayer}
        onShowPlayer={() => setShowMusicPlayer(true)}
      />

      {/* Music Player */}
      <MusicPlayer
        song={currentSong}
        isPlaying={isPlaying}
        isLoadingStream={isLoadingStream}
        showPlayer={showMusicPlayer}
        isSidebarCollapsed={isSidebarCollapsed}
        audioRef={playbackRef}
        isMobileView={isMobileView}
        duration={duration}
        volume={volume}
        isShuffle={isShuffle}
        repeatMode={repeatMode}
        isMusicVideoActive={isMusicVideoActive}
        onClose={handleClosePlayer}
        onTogglePlay={togglePlayPause}
        onVolumeChange={handleVolumeChange}
        onProgressClick={handleProgressClick}
        onSkipBack={handleSkipBack}
        onSkipForward={handleSkipForward}
        onToggleShuffle={handleToggleShuffle}
        onToggleRepeat={handleToggleRepeat}
        onToggleMusicVideo={handleToggleMusicVideo}
        onToggleMenu={handleToggleMenu}
        menuActive={showLyrics}
        onToggleMic={handleToggleMic}
        onGenreClick={handleOpenGenre}
      />

      <LyricsPage
        isOpen={showLyrics && !!currentSong}
        apiBaseUrl={apiBaseUrl}
        songTitle={currentSong?.title || ""}
        artist={currentSong?.uploader || ""}
        audioRef={playbackRef}
        isSidebarCollapsed={isSidebarCollapsed}
        isMobileView={isMobileView}
        playerHeight={musicPlayerHeight}
        onClose={() => setShowLyrics(false)}
      />

      {/* Music Video Overlay */}
      <MusicVideoPlayer
        isOpen={showMusicPlayer && !!currentSong && isMusicVideoActive}
        isLoading={isLoadingMv}
        error={mvError}
        stream={mvStream}
        videoRef={mvVideoRef}
        isSidebarCollapsed={isSidebarCollapsed}
        isMobileView={isMobileView}
        playerHeight={musicPlayerHeight}
        apiBaseUrl={apiBaseUrl}
        videoMuted={!usesProxyStream}
        getStartTime={() => {
          const audioTime = mvAudioRef.current?.currentTime;
          if (Number.isFinite(audioTime) && (audioTime as number) > 0.25) return audioTime as number;
          return resumeTimeRef.current || 0;
        }}
        onClose={closeMusicVideo}
        onReady={() => setIsMvVideoReady(true)}
        onEnded={usesProxyStream ? finishMusicVideo : undefined}
        onPlaybackError={usesProxyStream ? () => {
          setMvError("Failed to play music video.");
          setIsLoadingMv(false);
        } : undefined}
        onVideoMetadata={() => {
          const video = mvVideoRef.current;
          if (!video) return;
          if (usesProxyStream) {
            video.currentTime = resumeTimeRef.current || 0;
            setDuration(video.duration || 0);
          }
        }}
      />

      {/* Audio Element - Keep it in App.tsx for centralized control */}
      {currentSong && (
        <audio
          ref={audioRef}
          key={currentSong.videoId}
          src={currentSong.stream_url}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onDurationChange={handleLoadedMetadata}
          onError={(e) => {
            console.error('Audio error:', e);
            alert('Failed to play audio. Please try another song.');
            handleClosePlayer();
          }}
          style={{ display: 'none' }}
        />
      )}

      {/* MV Audio Element (separate audio stream) */}
      {currentSong && usesSplitStreams && mvStream?.audio_url && (
        <audio
          ref={mvAudioRef}
          key={`${currentSong.videoId}-mv`}
          src={mvStream.audio_url}
          onLoadedMetadata={() => {
            const a = mvAudioRef.current;
            if (!a) return;
            a.currentTime = resumeTimeRef.current || 0;
            setDuration(a.duration);
            setIsMvAudioReady(true);
          }}
          onEnded={finishMusicVideo}
          onError={(e) => {
            console.error('MV audio error:', e);
            setMvError('Failed to play MV audio stream.');
            setIsLoadingMv(false);
          }}
          style={{ display: 'none' }}
        />
      )}

      {/* Sign Up Modal */}
      <SignUpModal
        isOpen={showSignUpModal}
        onClose={() => setShowSignUpModal(false)}
        onSignUpContinue={handleContinueToRegister}
        onSwitchToLogin={() => {
          setShowSignUpModal(false);
          setShowLoginModal(true);
        }}
      />

      {/* Register Page */}
      <RegisterPage
        isOpen={showRegisterPage}
        onClose={() => setShowRegisterPage(false)}
        onRegisterSuccess={handleRegisterSuccess}
        onSwitchToLogin={() => {
          setShowRegisterPage(false);
          setShowLoginModal(true);
        }}
        apiBaseUrl={apiBaseUrl}
      />

      {/* Login Modal */}
      <LoginModal
        isOpen={showLoginModal}
        notice={loginNotice}
        onClose={() => {
          setShowLoginModal(false);
          setLoginNotice(null);
        }}
        onLoginSuccess={handleLoginSuccess}
        onSignUpContinue={handleContinueToRegister}
        apiBaseUrl={apiBaseUrl}
      />
    </div>
    </LikedSongsProvider>
  );
}
import React, { useState, useEffect, useRef } from "react";
import { ChevronRight, ArrowLeft, Trophy, Flame, Search, Play, Clock, Eye, Globe } from "lucide-react";
import { ArtistCard } from "./ArtistCard";
import { ArtistListItem } from "./ArtistListItem";
import { ArtistDetailView } from "./ArtistDetailView";
import { SongPreviewCard } from "./SongPreviewCard";
import { SongListItem } from "./SongListItem";
import { MarqueeText } from "./MarqueeText";
import { LikeButton } from "./Playlist/likedSongs";
import { Playlist } from "./Playlist/Playlist";
import { GenrePage } from "./Genre Page/genrePage";
import type { Song, TopArtist, TopSong, RelatedArtist } from "../types";

interface ContentRendererProps {
  activeTab: string;
  searchResults: Song[];
  searchQuery: string;
  isDebouncing: boolean;
  isSearching: boolean;
  onPlaySong: (song: Song) => void;
  topArtists: TopArtist[];
  topGlobalSongs: TopSong[];
  topCountrySongs: TopSong[];
  userCountry: string;
  isLoadingHomeData: boolean;
  onShowSignUp: () => void;
  onSearch?: (query: string) => void;
  onPlayChartSong?: (song: TopSong, sourceList?: TopSong[]) => void;
  apiBaseUrl: string;
  onSetPlaylist?: (songs: Song[], currentIndex: number) => void;
  isPlayingAnySong?: boolean;
  currentSong?: Song | null;
  audioRef?: React.RefObject<HTMLAudioElement | null>;
  // Counter to force reset to home view properly
  resetHomeCounter?: number;
  onResetToHome?: () => void; // Keeping for compatibility, though counter is preferred
  onSetArtistQueue?: (artistName: string, albumName: string, songs: any[], currentIndex: number) => void;
  artistQueue?: { artistName: string, albumName: string, songs: any[], currentIndex: number } | null;
  isLoggedIn: boolean;
  genreName?: string | null;
  onClearGenre?: () => void;
}

export const ContentRenderer = React.memo(({
  activeTab,
  searchResults,
  searchQuery,
  isDebouncing,
  isSearching,
  onPlaySong,
  topArtists,
  topGlobalSongs,
  topCountrySongs,
  userCountry,
  isLoadingHomeData,
  onShowSignUp,
  onSearch,
  onPlayChartSong,
  apiBaseUrl,
  onSetPlaylist,
  isPlayingAnySong,
  currentSong,
  audioRef,
  resetHomeCounter,
  onSetArtistQueue,
  artistQueue,
  isLoggedIn,
  genreName = null,
  onClearGenre
}: ContentRendererProps) => {
  const [currentView, setCurrentView] = useState<'home' | 'artists' | 'globalSongs' | 'countrySongs' | 'artistDetail'>('home');
  const [selectedArtistName, setSelectedArtistName] = useState<string | null>(null);
  const [relatedArtists, setRelatedArtists] = useState<RelatedArtist[]>([]);

  /* 
    Calculate items per row dynamically to ensure exactly 2 rows.
    We'll determine columns based on grid width.
  */
  const [maxDisplayItems, setMaxDisplayItems] = useState(8); // One editorial row
  const gridRef = useRef<HTMLDivElement>(null);
  const artistScrollerRef = useRef<HTMLDivElement>(null);


  // Reset view to home when search results appear
  useEffect(() => {
    if (searchResults.length > 0) {
      setCurrentView('home');
    }
  }, [searchResults.length]);

  // Reset to home when activeTab is Home and reset counter changes (or activeTab changes)
  useEffect(() => {
    if (activeTab === 'Home') {
      setCurrentView('home');
    }
  }, [activeTab, resetHomeCounter]);

  useEffect(() => {
    const calculateMaxItems = () => {
      if (gridRef.current) {
        // card min-width is 200px, gap is 24px
        // Formula: n * 200 + (n - 1) * 24 <= width
        // n * 224 - 24 <= width
        // n * 224 <= width + 24
        // n <= (width + 24) / 224
        const width = gridRef.current.offsetWidth;
        const columns = Math.floor((width + 24) / 224);

        // One editorial row of cards; "See all" lives in the section header
        const max = Math.max(1, columns);
        setMaxDisplayItems(max);
      }
    };

    calculateMaxItems();

    // Add resize listener
    window.addEventListener('resize', calculateMaxItems);

    // Also use ResizeObserver for more robust handling
    const observer = new ResizeObserver(calculateMaxItems);
    if (gridRef.current) {
      observer.observe(gridRef.current);
    }

    return () => {
      window.removeEventListener('resize', calculateMaxItems);
      observer.disconnect();
    };
  }, [isLoadingHomeData, activeTab]);

  useEffect(() => {
    if (!isLoadingHomeData && artistScrollerRef.current) {
      artistScrollerRef.current.scrollLeft = 0;
    }
  }, [isLoadingHomeData, topArtists.length]);

  const scrollPositionRef = useRef(0);

  useEffect(() => {
    const scrollContainer = document.querySelector('.main-content');
    if (!scrollContainer) return;

    document.documentElement.scrollLeft = 0;
    document.body.scrollLeft = 0;

    if (currentView === 'artistDetail') {
      // When entering detail view, scroll to top
      scrollContainer.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } else if (currentView === 'artists') {
      // When returning to artists list, restore scroll position if we have one
      if (scrollPositionRef.current > 0) {
        scrollContainer.scrollTo({ top: scrollPositionRef.current, left: 0, behavior: 'instant' });
      }
    } else {
      // For other views (home, global songs, etc), scroll top and reset ref
      // This ensures entering 'artists' view from Home starts at top
      scrollContainer.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      scrollPositionRef.current = 0;
    }
  }, [currentView]);

  // Fetch related artists when searching
  useEffect(() => {
    const fetchRelatedArtists = async () => {
      if (activeTab === 'Home' && searchResults.length > 0 && searchQuery.trim()) {
        try {
          const response = await fetch(`${apiBaseUrl}/getrelatedartists/${encodeURIComponent(searchQuery)}`, {
            headers: {
              'ngrok-skip-browser-warning': 'true',
              'User-Agent': 'HanyaMusic/1.0'
            }
          });
          if (response.ok) {
            const data = await response.json();
            if (data.related_artists) {
              setRelatedArtists(data.related_artists);
            }
          }
        } catch (error) {
          console.error("Failed to fetch related artists", error);
        }
      } else {
        // Clear related artists if search is cleared or tab changed, 
        // but not necessarily if searchResults changes (e.g. pagination), though for now clearing on empty results is safe.
        if (searchResults.length === 0 || !searchQuery.trim()) {
          setRelatedArtists([]);
        }
      }
    };

    // Debounce fetching slightly to avoid spamming if results update frequently
    const timeoutId = setTimeout(fetchRelatedArtists, 500);
    return () => clearTimeout(timeoutId);
  }, [activeTab, searchResults.length, searchQuery, apiBaseUrl]);

  const handleArtistClick = (artistName: string) => {
    // Save current scroll position of the container before navigating
    const scrollContainer = document.querySelector('.main-content');
    if (scrollContainer) {
      scrollPositionRef.current = scrollContainer.scrollTop;
    }
    setSelectedArtistName(artistName);
    setCurrentView('artistDetail');
  };

  const handleChartSongClick = (song: TopSong, sourceList: TopSong[] = []) => {
    if (onPlayChartSong) {
      onPlayChartSong(song, sourceList);
      return;
    }
    if (onSearch) {
      onSearch(`${song.song_name} ${song.artist_name}`);
    }
  };

  const renderSongsChartPage = (
    songs: TopSong[],
    copy: {
      eyebrow: string;
      title: string;
      subtitle: string;
      local?: boolean;
    }
  ) => {
    return (
      <div className="chart-list-page songs-page">
        <button className="back-button" onClick={() => setCurrentView('home')}>
          <ArrowLeft size={20} />
          <span>Back to Home</span>
        </button>

        <header className="chart-list-header">
          <p className="home-eyebrow">
            {copy.local ? <Flame size={14} /> : <Globe size={14} />}
            {copy.eyebrow}
          </p>
          <h1>{copy.title}</h1>
          <p>Hover a card to preview. Click it to play.</p>
        </header>

        <section className="chart-card-grid">
          <div className="chart-card-grid-inner">
            {songs.map((song, index) => (
              <SongListItem
                key={`full-song-${song.rank}-${index}`}
                song={song}
                index={index}
                onOpen={(item) => handleChartSongClick(item, songs)}
                previewDisabled={Boolean(isPlayingAnySong)}
              />
            ))}
          </div>
        </section>
      </div>
    );
  };

  const handleBackToArtists = React.useCallback(() => {
    setCurrentView('artists');
  }, []);

  const getCountryName = (code: string): string => {
    const countryNames: { [key: string]: string } = {
      'us': 'United States',
      'gb': 'United Kingdom',
      'ca': 'Canada',
      'au': 'Australia',
      'de': 'Germany',
      'fr': 'France',
      'jp': 'Japan',
      'kr': 'South Korea',
      'cn': 'China',
      'in': 'India',
      'my': 'Malaysia',
      'sg': 'Singapore',
      'id': 'Indonesia',
      'th': 'Thailand',
      'ph': 'Philippines',
      'vn': 'Vietnam',
      'mx': 'Mexico',
      'br': 'Brazil',
      'ar': 'Argentina',
      'es': 'Spain',
      'it': 'Italy',
      'nl': 'Netherlands',
      'be': 'Belgium',
      'ch': 'Switzerland',
      'at': 'Austria',
      'se': 'Sweden',
      'no': 'Norway',
      'dk': 'Denmark',
      'fi': 'Finland',
      'pl': 'Poland',
      'ru': 'Russia',
      'tr': 'Turkey',
      'sa': 'Saudi Arabia',
      'ae': 'United Arab Emirates',
      'za': 'South Africa',
      'eg': 'Egypt',
      'nz': 'New Zealand'
    };
    return countryNames[code.toLowerCase()] || code.toUpperCase();
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  // Show loading animation while debouncing
  if (isDebouncing && searchQuery.trim().length >= 2) {
    return (
      <div className="search-page">
        <div className="search-loading-container">
          <div className="music-visualizer">
            <div className="visualizer-bar" style={{ animationDelay: '-1.0s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.9s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.8s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.7s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.6s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.5s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.6s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.7s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.8s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.9s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-1.0s' }}></div>
          </div>
          <h2 className="loading-text">Searching for “{searchQuery}”</h2>
          <p className="loading-subtext">Matching tracks and artists</p>
        </div>
      </div>
    );
  }

  // Show searching spinner while fetching results
  if (isSearching) {
    return (
      <div className="search-page">
        <div className="search-loading-container">
          <div className="music-visualizer">
            <div className="visualizer-bar" style={{ animationDelay: '-1.0s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.9s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.8s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.7s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.6s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.5s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.6s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.7s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.8s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.9s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-1.0s' }}></div>
          </div>
          <h2 className="loading-text">Loading results...</h2>
          <p className="loading-subtext">Fetching the latest hits</p>
        </div>
      </div>
    );
  }

  if (genreName) {
    return (
      <GenrePage
        genre={genreName}
        apiBaseUrl={apiBaseUrl}
        currentSong={currentSong}
        isLoggedIn={isLoggedIn}
        onClose={() => onClearGenre?.()}
        onPlaySong={(song, songs, index) => {
          onSetPlaylist?.(songs, index);
          onPlaySong(song);
        }}
      />
    );
  }

  // Check for artist detail view first (even when there are search results)
  if (activeTab === "Home" && currentView === 'artistDetail' && selectedArtistName) {
    return (
      <ArtistDetailView
        artistName={selectedArtistName}
        onBack={() => {
          // If we came from search results, go back to search results view
          if (searchResults.length > 0) {
            setCurrentView('home');
          } else {
            handleBackToArtists();
          }
        }}
        onPlaySong={onPlaySong}
        apiBaseUrl={apiBaseUrl}
        isPlayingAnySong={isPlayingAnySong}
        currentSong={currentSong}
        audioRef={audioRef}
        onSetArtistQueue={onSetArtistQueue}
        artistQueue={artistQueue}
      />
    );
  }

  if (activeTab === "Home" && searchResults.length > 0) {
    const topSong = searchResults[0];
    const playFromSearch = (song: Song, index: number) => {
      onSetPlaylist?.(searchResults, index);
      onPlaySong(song);
    };

    return (
      <div className="search-page">
        <header className="search-hero slide-up">
          <p className="home-eyebrow">
            <Search size={14} />
            Search
          </p>
          <h1 className="search-hero-title">
            Results for <span className="search-query">{searchQuery}</span>
          </h1>
          <p className="search-hero-meta">
            {searchResults.length} {searchResults.length === 1 ? "track" : "tracks"}
            {relatedArtists.length > 0 && (
              <>
                {" · "}
                {relatedArtists.length} {relatedArtists.length === 1 ? "artist" : "artists"}
              </>
            )}
          </p>
        </header>

        <div className={`search-top ${relatedArtists.length > 0 ? "" : "solo"}`}>
          <section className="search-top-result slide-up">
            <div className="home-section-header">
              <h2 className="section-heading">Top result</h2>
            </div>
            <div
              className={`search-featured ${currentSong?.videoId === topSong.videoId ? "is-playing" : ""}`}
              onClick={() => playFromSearch(topSong, 0)}
            >
              <div
                className="search-featured-art"
                style={{ backgroundImage: `url(${topSong.thumbnail_url})` }}
              >
                <div className="play-overlay">
                  <Play size={40} fill="white" color="white" />
                </div>
                <LikeButton
                  song={{
                    videoId: topSong.videoId,
                    title: topSong.title,
                    artist: topSong.uploader,
                    imageUrl: topSong.thumbnail_url,
                    duration: topSong.duration,
                  }}
                />
              </div>
              <div className="search-featured-copy">
                <span className="search-featured-label">Best match</span>
                <MarqueeText as="h3" className="search-featured-title" text={topSong.title} />
                <MarqueeText className="search-featured-artist" text={topSong.uploader} />
                <div className="search-featured-meta">
                  {topSong.duration && (
                    <span><Clock size={14} /> {topSong.duration}</span>
                  )}
                  {topSong.view_count && (
                    <span><Eye size={14} /> {topSong.view_count}</span>
                  )}
                </div>
                <span className="search-featured-play">
                  <Play size={16} fill="currentColor" />
                  Play
                </span>
              </div>
            </div>
          </section>

          {relatedArtists.length > 0 && (
            <section className="search-artists slide-up">
              <div className="home-section-header">
                <h2 className="section-heading">Artists</h2>
              </div>
              <div className="search-artist-scroller">
                {relatedArtists.map((artist, index) => (
                  <div key={`related-artist-${index}`} onClick={() => handleArtistClick(artist.artist_name)}>
                    <ArtistCard
                      artist={{
                        rank: index + 1,
                        artist_name: artist.artist_name,
                        thumbnail: artist.image || ''
                      }}
                      index={index}
                      showRank={false}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <section className="section-container slide-up">
          <div className="home-section-header">
            <h2 className="section-heading">Songs</h2>
          </div>
          <div className="search-song-list">
            <div className={`search-song-list-header${isLoggedIn ? " has-like" : ""}`}>
              <span>#</span>
              <span className="search-song-header-title">Title</span>
              <span>Duration</span>
              {isLoggedIn && <span />}
              <span>Views</span>
            </div>
            {searchResults.map((song, index) => {
              const isPlaying = currentSong?.videoId === song.videoId;
              return (
                <div
                  key={`${song.videoId}-${index}`}
                  className={`search-song-row${isPlaying ? " is-playing" : ""}${isLoggedIn ? " has-like" : ""}`}
                  onClick={() => playFromSearch(song, index)}
                >
                  <span className="search-song-index">
                    {isPlaying ? <Play size={14} fill="currentColor" /> : index + 1}
                  </span>
                  <div
                    className="search-song-thumb"
                    style={{ backgroundImage: `url(${song.thumbnail_url})` }}
                  >
                    <div className="search-song-play">
                      <Play size={16} fill="white" color="white" />
                    </div>
                  </div>
                  <div className="search-song-meta">
                    <MarqueeText as="h3" className="search-song-title" text={song.title} />
                    <MarqueeText className="search-song-artist" text={song.uploader} />
                  </div>
                  <span className="search-song-duration">{song.duration}</span>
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
                  <span className="search-song-views">{song.view_count}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  if (activeTab === "Home") {
    // Show full list views
    if (currentView === 'artists' && topArtists.length > 0) {
      return (
        <div className="chart-list-page">
          <button className="back-button" onClick={() => setCurrentView('home')}>
            <ArrowLeft size={20} />
            <span>Back to Home</span>
          </button>

          <header className="chart-list-header">
            <p className="home-eyebrow">
              <Trophy size={14} />
              Global rankings
            </p>
            <h1>Top Global Artists</h1>
            <p>Click an artist card to see their songs.</p>
          </header>

          <section className="chart-card-grid">
            <div className="chart-card-grid-inner">
              {topArtists.map((artist, index) => (
                <ArtistListItem
                  key={`full-artist-${artist.rank}-${index}`}
                  artist={artist}
                  index={index}
                  onClick={handleArtistClick}
                />
              ))}
            </div>
          </section>
        </div>
      );
    }

    if (currentView === 'globalSongs' && topGlobalSongs.length > 0) {
      return renderSongsChartPage(topGlobalSongs, {
        eyebrow: "Worldwide charts",
        title: "Top Global Songs",
        subtitle: "The full worldwide board. Hover a row to preview, tap to play.",
      });
    }

    if (currentView === 'countrySongs' && topCountrySongs.length > 0) {
      const countryName = getCountryName(userCountry);
      return renderSongsChartPage(topCountrySongs, {
        eyebrow: "Local heat",
        title: `Top in ${countryName}`,
        subtitle: `The full chart in ${countryName}. Hover a row to preview, tap to play.`,
        local: true,
      });
    }

    // Main home view
    if (isLoadingHomeData) {
      return (
        <div className="search-loading-container" style={{ marginTop: '100px' }}>
          <div className="music-visualizer">
            <div className="visualizer-bar" style={{ animationDelay: '-1.0s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.9s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.8s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.7s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.6s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.5s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.6s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.7s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.8s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-0.9s' }}></div>
            <div className="visualizer-bar" style={{ animationDelay: '-1.0s' }}></div>
          </div>
          <h2 className="loading-text">Curating best music for you...</h2>
          <p className="loading-subtext">Gathering top charts from around the world</p>
        </div>
      );
    }

    const featuredSong = topGlobalSongs[0];
    const chartSongs = topGlobalSongs.slice(1, 5);
    const boardCount = Math.min(6, Math.max(4, maxDisplayItems));
    const boardSongs = topGlobalSongs.slice(5, 5 + boardCount);
    const homeArtists = topArtists.slice(0, 12);
    const homeCountrySongs = topCountrySongs.slice(0, boardCount);
    const countryName = getCountryName(userCountry);

    return (
      <div ref={gridRef} className="home-page">
        <section className="home-stage slide-up">
          {featuredSong?.thumbnail && (
            <div
              className="home-stage-wash"
              style={{ backgroundImage: `url(${featuredSong.thumbnail})` }}
              aria-hidden="true"
            />
          )}
          <div className="home-stage-grid">
            <div className="home-stage-copy">
              <p className="home-eyebrow">
                <Flame size={14} />
                Tonight on HanyaMusic
              </p>
              <h1 className="home-hero-title">{getGreeting()}</h1>
              <p className="home-hero-subtitle">
                {isLoggedIn
                  ? "Charts from around the world, ready when you are."
                  : "Hear what's climbing worldwide. Sign up to save playlists and pick up where you left off."}
              </p>
              <div className="home-stats">
                {topArtists.length > 0 && (
                  <span className="home-stat">
                    <strong>{topArtists.length}</strong>
                    artists
                  </span>
                )}
                {topGlobalSongs.length > 0 && (
                  <span className="home-stat">
                    <strong>{topGlobalSongs.length}</strong>
                    global tracks
                  </span>
                )}
                {topCountrySongs.length > 0 && (
                  <span className="home-stat">
                    <strong>{countryName}</strong>
                    near you
                  </span>
                )}
              </div>
              <div className="home-stage-actions">
                {featuredSong && (
                  <button
                    type="button"
                    className="home-hero-cta"
                    onClick={() => handleChartSongClick(featuredSong, topGlobalSongs)}
                  >
                    <Play size={16} fill="currentColor" />
                    Play #1
                  </button>
                )}
                {!isLoggedIn && (
                  <button type="button" className="home-ghost-cta" onClick={onShowSignUp}>
                    Sign up free
                  </button>
                )}
                {topArtists.length > 0 && (
                  <button type="button" className="home-ghost-cta" onClick={() => setCurrentView('artists')}>
                    Top artists
                  </button>
                )}
              </div>
            </div>

            {featuredSong && (
              <div className="home-poster-wrap">
                <p className="home-poster-kicker">No. 1 worldwide</p>
                <SongPreviewCard
                  song={featuredSong}
                  index={0}
                  onPlay={onPlaySong}
                  onPlayChart={(song) => handleChartSongClick(song, topGlobalSongs)}
                  className="home-poster"
                  rankBadge="#1"
                  previewDisabled={Boolean(isPlayingAnySong)}
                />
              </div>
            )}
          </div>
        </section>

        {chartSongs.length > 0 && (
          <section className="home-climbers slide-up">
            <div className="home-section-header">
              <div>
                <h2 className="section-heading">Climbing right now</h2>
                <p className="section-subtitle">Ranks 2–5 on the global chart. Hover a row to preview.</p>
              </div>
              {topGlobalSongs.length > 5 && (
                <button className="home-see-all" onClick={() => setCurrentView('globalSongs')}>
                  Full chart
                  <ChevronRight size={18} />
                </button>
              )}
            </div>
            <div className="home-climber-grid">
              {chartSongs.map((song, index) => (
                <div key={`chart-${song.rank}-${index}`} className="home-chart-item">
                  <span className="home-chart-rank">{song.rank}</span>
                  <SongPreviewCard
                    song={song}
                    index={index + 1}
                    onPlay={onPlaySong}
                    onPlayChart={(chartSong) => handleChartSongClick(chartSong, topGlobalSongs)}
                    className="home-chart-row"
                    previewDisabled={Boolean(isPlayingAnySong)}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {topArtists.length > 0 && (
          <section className="section-container home-artists slide-up">
            <div className="home-section-header">
              <div>
                <h2 className="section-heading">Top Global Artists</h2>
                <p className="section-subtitle">Click an artist card to see more</p>
              </div>
              {topArtists.length > homeArtists.length && (
                <button className="home-see-all" onClick={() => setCurrentView('artists')}>
                  See all
                  <ChevronRight size={18} />
                </button>
              )}
            </div>
            <div className="home-artist-scroller" ref={artistScrollerRef}>
              {homeArtists.map((artist, index) => (
                <div key={`artist-${artist.rank}-${index}`} onClick={() => handleArtistClick(artist.artist_name)}>
                  <ArtistCard
                    artist={artist}
                    index={index}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {(boardSongs.length > 0 || homeCountrySongs.length > 0) && (
          <div className="home-boards">
            {boardSongs.length > 0 && (
              <section className="home-board slide-up">
                <div className="home-section-header">
                  <div>
                    <h2 className="section-heading">More worldwide</h2>
                    <p className="section-subtitle">Click a song to play it</p>
                  </div>
                  {topGlobalSongs.length > 5 && (
                    <button className="home-see-all" onClick={() => setCurrentView('globalSongs')}>
                      See all
                      <ChevronRight size={18} />
                    </button>
                  )}
                </div>
                <div className="home-board-list">
                  {boardSongs.map((song, index) => (
                    <div key={`global-song-${song.rank}-${index}`} className="home-chart-item">
                      <span className="home-chart-rank">{song.rank}</span>
                      <SongPreviewCard
                        song={song}
                        index={index}
                        onPlay={onPlaySong}
                        onPlayChart={(chartSong) => handleChartSongClick(chartSong, topGlobalSongs)}
                        className="home-chart-row"
                        previewDisabled={Boolean(isPlayingAnySong)}
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {homeCountrySongs.length > 0 && (
              <section className="home-board slide-up">
                <div className="home-section-header">
                  <div>
                    <h2 className="section-heading">Top in {countryName}</h2>
                    <p className="section-subtitle">Click a song to play it</p>
                  </div>
                  {topCountrySongs.length > homeCountrySongs.length && (
                    <button className="home-see-all" onClick={() => setCurrentView('countrySongs')}>
                      See all
                      <ChevronRight size={18} />
                    </button>
                  )}
                </div>
                <div className="home-board-list">
                  {homeCountrySongs.map((song, index) => (
                    <div key={`country-song-${song.rank}-${index}`} className="home-chart-item">
                      <span className="home-chart-rank">{song.rank}</span>
                      <SongPreviewCard
                        song={song}
                        index={index}
                        onPlay={onPlaySong}
                        onPlayChart={(chartSong) => handleChartSongClick(chartSong, topCountrySongs)}
                        className="home-chart-row"
                        previewDisabled={Boolean(isPlayingAnySong)}
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {!isLoadingHomeData && topArtists.length === 0 && topGlobalSongs.length === 0 && topCountrySongs.length === 0 && (
          <div className="home-empty">
            <p className="home-eyebrow">
              <Flame size={14} />
              Fresh charts incoming
            </p>
            <h1 className="main-heading">
              Welcome to <span className="brand-color">Hanya</span>Music
            </h1>
            <p className="main-subtitle">
              Search for your favorite music using the search bar above
            </p>
          </div>
        )}
      </div>
    );
  } else if (activeTab === "Trending") {
    return (
      <div>
        <h1 className="main-heading">
          Welcome to <span className="brand-color">Hanya</span>Music
        </h1>
        <p className="main-subtitle">
          Search for your favorite music using the search bar above
        </p>
      </div>
    );
  } else if (activeTab === "Playlists") {
    return (
      <Playlist
        apiBaseUrl={apiBaseUrl}
        isLoggedIn={isLoggedIn}
        onPlaySong={onPlaySong}
        onSetPlaylist={onSetPlaylist}
      />
    );
  }

  return (
    <div>
      <h1 className="main-heading">
        {activeTab}
      </h1>
      <p className="main-subtitle">
        This section is under development
      </p>
    </div>
  );
});
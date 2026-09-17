import React, { useState, useEffect, useRef } from "react";
import { ChevronRight, ArrowLeft, Trophy, Flame, Search, Play, Clock, Eye, Globe } from "lucide-react";
import { ArtistCard } from "./ArtistCard";
import { ArtistListItem } from "./ArtistListItem";
import { ArtistDetailView } from "./ArtistDetailView";
import { SongPreviewCard } from "./SongPreviewCard";
import { SongListItem } from "./SongListItem";
import { MarqueeText } from "./MarqueeText";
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
  isLoggedIn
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
      featuredLabel: string;
      listTitle: string;
      listSubtitle: string;
      local?: boolean;
    }
  ) => {
    const leadSong = songs[0];
    const podiumSongs = songs.slice(0, 3);
    const rankedSongs = songs.slice(podiumSongs.length >= 3 ? 3 : 0);
    const podiumOrder = podiumSongs.length >= 3
      ? [podiumSongs[1], podiumSongs[0], podiumSongs[2]]
      : podiumSongs;

    return (
      <div className="artists-page songs-page">
        <button className="back-button" onClick={() => setCurrentView('home')}>
          <ArrowLeft size={20} />
          <span>Back to Home</span>
        </button>

        <section className="artists-hero">
          <div className="artists-hero-copy">
            <p className="home-eyebrow">
              {copy.local ? <Flame size={14} /> : <Globe size={14} />}
              {copy.eyebrow}
            </p>
            <h1 className="artists-hero-title">{copy.title}</h1>
            <p className="artists-hero-subtitle">{copy.subtitle}</p>
            <p className="artists-hero-count">{songs.length} tracks on the board</p>
          </div>

          {leadSong && (
            <button
              type="button"
              className="artists-hero-featured"
              onClick={() => handleChartSongClick(leadSong, songs)}
            >
              <div
                className="artists-hero-photo"
                style={{ backgroundImage: `url(${leadSong.thumbnail})` }}
              >
                <span className="artists-hero-badge">#1</span>
              </div>
              <div className="artists-hero-featured-meta">
                <span>{copy.featuredLabel}</span>
                <strong>{leadSong.song_name}</strong>
                <em>{leadSong.artist_name}</em>
              </div>
            </button>
          )}
        </section>

        {podiumSongs.length >= 3 && (
          <section className="artists-podium">
            {podiumOrder.map((song) => (
              <button
                type="button"
                key={`podium-song-${song.rank}`}
                className={`artists-podium-card ${song.rank === 1 ? "is-first" : ""}`}
                onClick={() => handleChartSongClick(song, songs)}
              >
                <span className="artists-podium-rank">#{song.rank}</span>
                <div
                  className="artists-podium-photo"
                  style={{ backgroundImage: `url(${song.thumbnail})` }}
                />
                <span className="artists-podium-name">{song.song_name}</span>
                <span className="artists-podium-sub">{song.artist_name}</span>
              </button>
            ))}
          </section>
        )}

        {rankedSongs.length > 0 && (
          <section className="artists-list-section">
            <div className="home-section-header">
              <div>
                <h2 className="section-heading">
                  {podiumSongs.length >= 3 ? copy.listTitle : "Full ranking"}
                </h2>
                <p className="section-subtitle">{copy.listSubtitle}</p>
              </div>
            </div>
            <div className="artist-list-container">
              {rankedSongs.map((song, index) => (
                <SongListItem
                  key={`full-song-${song.rank}-${index}`}
                  song={song}
                  index={index}
                  onOpen={(song) => handleChartSongClick(song, songs)}
                />
              ))}
            </div>
          </section>
        )}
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
            <div className="search-song-list-header">
              <span>#</span>
              <span className="search-song-header-title">Title</span>
              <span>Duration</span>
              <span>Views</span>
            </div>
            {searchResults.map((song, index) => {
              const isPlaying = currentSong?.videoId === song.videoId;
              return (
                <div
                  key={`${song.videoId}-${index}`}
                  className={`search-song-row ${isPlaying ? "is-playing" : ""}`}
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
      const leadArtist = topArtists[0];
      const podiumArtists = topArtists.slice(0, 3);
      const rankedArtists = topArtists.slice(podiumArtists.length >= 3 ? 3 : 0);
      const podiumOrder = podiumArtists.length >= 3
        ? [podiumArtists[1], podiumArtists[0], podiumArtists[2]]
        : podiumArtists;

      return (
        <div className="artists-page">
          <button className="back-button" onClick={() => setCurrentView('home')}>
            <ArrowLeft size={20} />
            <span>Back to Home</span>
          </button>

          <section className="artists-hero">
            <div className="artists-hero-copy">
              <p className="home-eyebrow">
                <Trophy size={14} />
                Global rankings
              </p>
              <h1 className="artists-hero-title">Top Global Artists</h1>
              <p className="artists-hero-subtitle">
                The names heating up worldwide right now. Tap anyone to open their catalog.
              </p>
              <p className="artists-hero-count">{topArtists.length} artists on the board</p>
            </div>

            {leadArtist && (
              <button
                type="button"
                className="artists-hero-featured"
                onClick={() => handleArtistClick(leadArtist.artist_name)}
              >
                <div
                  className={`artists-hero-photo ${leadArtist.thumbnail ? "" : "is-fallback"}`}
                  style={leadArtist.thumbnail ? { backgroundImage: `url(${leadArtist.thumbnail})` } : undefined}
                >
                  {!leadArtist.thumbnail && (
                    <span className="artist-fallback-letter">
                      {leadArtist.artist_name.trim().charAt(0).toUpperCase() || "?"}
                    </span>
                  )}
                  <span className="artists-hero-badge">#1</span>
                </div>
                <div className="artists-hero-featured-meta">
                  <span>Currently on top</span>
                  <strong>{leadArtist.artist_name}</strong>
                </div>
              </button>
            )}
          </section>

          {podiumArtists.length >= 3 && (
            <section className="artists-podium">
              {podiumOrder.map((artist) => {
                const hasThumbnail = Boolean(artist.thumbnail);
                const initial = artist.artist_name.trim().charAt(0).toUpperCase() || "?";
                return (
                  <button
                    type="button"
                    key={`podium-${artist.rank}`}
                    className={`artists-podium-card ${artist.rank === 1 ? "is-first" : ""}`}
                    onClick={() => handleArtistClick(artist.artist_name)}
                  >
                    <span className="artists-podium-rank">#{artist.rank}</span>
                    <div
                      className={`artists-podium-photo ${hasThumbnail ? "" : "is-fallback"}`}
                      style={hasThumbnail ? { backgroundImage: `url(${artist.thumbnail})` } : undefined}
                    >
                      {!hasThumbnail && <span className="artist-fallback-letter">{initial}</span>}
                    </div>
                    <span className="artists-podium-name">{artist.artist_name}</span>
                  </button>
                );
              })}
            </section>
          )}

          {rankedArtists.length > 0 && (
            <section className="artists-list-section">
              <div className="home-section-header">
                <div>
                  <h2 className="section-heading">
                    {podiumArtists.length >= 3 ? "The rest of the chart" : "Full ranking"}
                  </h2>
                  <p className="section-subtitle">
                    {podiumArtists.length >= 3
                      ? "Keep scrolling the global ranking"
                      : "Tap an artist to open their songs"}
                  </p>
                </div>
              </div>
              <div className="artist-list-container">
                {rankedArtists.map((artist, index) => (
                  <ArtistListItem
                    key={`full-artist-${artist.rank}-${index}`}
                    artist={artist}
                    index={index}
                    onClick={handleArtistClick}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      );
    }

    if (currentView === 'globalSongs' && topGlobalSongs.length > 0) {
      return renderSongsChartPage(topGlobalSongs, {
        eyebrow: "Worldwide charts",
        title: "Top Global Songs",
        subtitle: "The tracks burning up around the world. Hover a row to preview, tap to play.",
        featuredLabel: "Currently on top",
        listTitle: "The rest of the chart",
        listSubtitle: "Hover to preview, tap to play",
      });
    }

    if (currentView === 'countrySongs' && topCountrySongs.length > 0) {
      const countryName = getCountryName(userCountry);
      return renderSongsChartPage(topCountrySongs, {
        eyebrow: "Local heat",
        title: `Top in ${countryName}`,
        subtitle: `What's playing in ${countryName} right now. Hover a row to preview, tap to play.`,
        featuredLabel: `Hottest in ${countryName}`,
        listTitle: "The rest of the chart",
        listSubtitle: "Hover to preview, tap to play",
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
    const remainingGlobalSongs = topGlobalSongs.slice(5, 5 + maxDisplayItems);
    const homeArtists = topArtists.slice(0, 12);
    const homeCountrySongs = topCountrySongs.slice(0, maxDisplayItems);

    return (
      <div ref={gridRef} className="home-page">
        <section className="home-hero slide-up">
          <div className="home-hero-copy">
            <p className="home-eyebrow">
              <Flame size={14} />
              HanyaMusic charts
            </p>
            <h1 className="home-hero-title">{getGreeting()}</h1>
            <p className="home-hero-subtitle">
              {isLoggedIn
                ? "The tracks and artists heating up around the world, curated for you."
                : "Hear what's burning worldwide. Sign up to save playlists and pick up where you left off."}
            </p>
            {!isLoggedIn && (
              <button className="home-hero-cta" onClick={onShowSignUp}>
                Sign Up Free
              </button>
            )}
          </div>

          {featuredSong && (
            <div className="home-hero-charts">
              <div className="home-featured-wrap">
                <SongPreviewCard
                  song={featuredSong}
                  index={0}
                  onPlay={onPlaySong}
                  onPlayChart={(song) => handleChartSongClick(song, topGlobalSongs)}
                  className="home-featured-card"
                  rankBadge="#1"
                />
              </div>
              {chartSongs.length > 0 && (
                <div className="home-chart-list">
                  {chartSongs.map((song, index) => (
                    <div key={`chart-${song.rank}-${index}`} className="home-chart-item">
                      <span className="home-chart-rank">{song.rank}</span>
                      <SongPreviewCard
                        song={song}
                        index={index + 1}
                        onPlay={onPlaySong}
                        onPlayChart={(chartSong) => handleChartSongClick(chartSong, topGlobalSongs)}
                        className="home-chart-row"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {topArtists.length > 0 && (
          <div className="section-container slide-up">
            <div className="home-section-header">
              <div>
                <h2 className="section-heading">Top Global Artists</h2>
                <p className="section-subtitle">Scroll to explore the names dominating worldwide</p>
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
          </div>
        )}

        {remainingGlobalSongs.length > 0 && (
          <div className="section-container slide-up">
            <div className="home-section-header">
              <div>
                <h2 className="section-heading">More Global Hits</h2>
                <p className="section-subtitle">Hover over a song to preview</p>
              </div>
              {topGlobalSongs.length > 5 && (
                <button className="home-see-all" onClick={() => setCurrentView('globalSongs')}>
                  See all
                  <ChevronRight size={18} />
                </button>
              )}
            </div>
            <div className="music-grid">
              {remainingGlobalSongs.map((song, index) => (
                <SongPreviewCard
                  key={`global-song-${song.rank}-${index}`}
                  song={song}
                  index={index}
                  onPlay={onPlaySong}
                  onPlayChart={(chartSong) => handleChartSongClick(chartSong, topGlobalSongs)}
                />
              ))}
            </div>
          </div>
        )}

        {topCountrySongs.length > 0 && (
          <div className="section-container slide-up">
            <div className="home-section-header">
              <div>
                <h2 className="section-heading">Top in {getCountryName(userCountry)}</h2>
                <p className="section-subtitle">Local heat, hover to preview</p>
              </div>
              {topCountrySongs.length > homeCountrySongs.length && (
                <button className="home-see-all" onClick={() => setCurrentView('countrySongs')}>
                  See all
                  <ChevronRight size={18} />
                </button>
              )}
            </div>
            <div className="music-grid">
              {homeCountrySongs.map((song, index) => (
                <SongPreviewCard
                  key={`country-song-${song.rank}-${index}`}
                  song={song}
                  index={index}
                  onPlay={onPlaySong}
                  onPlayChart={(chartSong) => handleChartSongClick(chartSong, topCountrySongs)}
                />
              ))}
            </div>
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
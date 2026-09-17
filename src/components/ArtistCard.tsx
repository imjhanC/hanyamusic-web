import type { TopArtist } from "../types";
import { MarqueeText } from "./MarqueeText";

interface ArtistCardProps {
  artist: TopArtist;
  index: number;
  showRank?: boolean;
}

export const ArtistCard = ({ artist, index, showRank = true }: ArtistCardProps) => {
  const handleClick = () => {
    // Placeholder for future artist page navigation
    console.log('Artist clicked:', artist.artist_name);
  };

  const hasThumbnail = Boolean(artist.thumbnail);
  const initial = artist.artist_name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div
      key={`artist-${artist.rank}-${index}`}
      className="artist-card slide-up"
      onClick={handleClick}
      style={{ cursor: 'pointer' }}
    >
      <div
        className={`artist-card-image ${hasThumbnail ? "" : "is-fallback"}`}
        style={hasThumbnail ? {
          backgroundImage: `url(${artist.thumbnail})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          position: 'relative'
        } : { position: 'relative' }}
      >
        {!hasThumbnail && <span className="artist-fallback-letter">{initial}</span>}
        {showRank && (
          <div className="artist-overlay">
            <span className="artist-rank">#{artist.rank}</span>
          </div>
        )}
      </div>
      <MarqueeText as="h3" className="artist-card-name" text={artist.artist_name} />
    </div>
  );
};


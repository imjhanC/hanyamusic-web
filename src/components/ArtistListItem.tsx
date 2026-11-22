import type { TopArtist } from "../types";
import { MarqueeText } from "./MarqueeText";

interface ArtistListItemProps {
  artist: TopArtist;
  index: number;
  onClick?: (artistName: string) => void;
}

export const ArtistListItem = ({ artist, index, onClick }: ArtistListItemProps) => {
  const hasThumbnail = Boolean(artist.thumbnail);
  const initial = artist.artist_name.trim().charAt(0).toUpperCase() || "?";

  return (
    <button
      type="button"
      className="chart-card"
      style={{ animationDelay: `${Math.min(index, 12) * 0.04}s` }}
      onClick={() => onClick?.(artist.artist_name)}
    >
      <div
        className={`chart-card-photo ${hasThumbnail ? "" : "is-fallback"}`}
        style={hasThumbnail ? { backgroundImage: `url(${artist.thumbnail})` } : undefined}
      >
        {!hasThumbnail && <span className="artist-fallback-letter">{initial}</span>}
        <span className="chart-card-rank">#{artist.rank}</span>
        <span className="chart-card-hover">See songs</span>
      </div>
      <MarqueeText className="chart-card-name" text={artist.artist_name} />
    </button>
  );
};

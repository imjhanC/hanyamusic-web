import type { TopArtist } from "../types";
import { ChevronRight } from "lucide-react";

interface ArtistListItemProps {
  artist: TopArtist;
  index: number;
  onClick?: (artistName: string) => void;
}

export const ArtistListItem = ({ artist, index, onClick }: ArtistListItemProps) => {
  const hasThumbnail = Boolean(artist.thumbnail);
  const initial = artist.artist_name.trim().charAt(0).toUpperCase() || "?";
  const isTopThree = artist.rank <= 3;

  return (
    <button
      type="button"
      className={`artist-list-item ${isTopThree ? "is-top" : ""}`}
      style={{ animationDelay: `${Math.min(index, 12) * 0.03}s` }}
      onClick={() => onClick?.(artist.artist_name)}
    >
      <span className="artist-list-rank">#{artist.rank}</span>
      <div
        className={`artist-list-image ${hasThumbnail ? "" : "is-fallback"}`}
        style={hasThumbnail ? { backgroundImage: `url(${artist.thumbnail})` } : undefined}
      >
        {!hasThumbnail && <span className="artist-fallback-letter">{initial}</span>}
      </div>
      <span className="artist-list-name">{artist.artist_name}</span>
      <ChevronRight size={18} className="artist-list-chevron" />
    </button>
  );
};

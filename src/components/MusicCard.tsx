import { Play } from "lucide-react";
import type { Song } from "../types";
import { MarqueeText } from "./MarqueeText";
import { LikeButton } from "./Playlist/likedSongs";

interface MusicCardProps {
  song: Song;
  index: number;
  onPlay: (song: Song) => void;
}

export const MusicCard = ({ song, index, onPlay }: MusicCardProps) => {
  return (
    <div 
      key={`${song.videoId}-${index}`} 
      className="music-card slide-up"
      onClick={() => onPlay(song)}
      style={{ cursor: 'pointer' }}
    >
      <div
        className="music-card-image"
        style={{
          backgroundImage: `url(${song.thumbnail_url})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          position: 'relative'
        }}
      >
        <div className="play-overlay">
          <Play size={40} fill="white" color="white" />
        </div>
      </div>
      <LikeButton
        song={{
          videoId: song.videoId,
          title: song.title,
          artist: song.uploader,
          imageUrl: song.thumbnail_url,
          duration: song.duration,
        }}
      />
      <MarqueeText as="h3" className="music-card-title" text={song.title} />
      <MarqueeText className="music-card-artist" text={song.uploader} />
      <div className="song-info">
        <span>{song.duration}</span>
        <span>{song.view_count}</span>
      </div>
    </div>
  );
};
import { useRef, useState, useEffect, useCallback } from 'react';

interface AudioPlayerProps {
  /** URL of the audio source, or null if unavailable. */
  src: string | null;
  autoPlay?: boolean;
  onEnded?: () => void;
  /** When true, shows only the play/pause button with no time display. */
  compact?: boolean;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function AudioPlayer({
  src,
  autoPlay = false,
  onEnded,
  compact = false,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Reset state when src changes
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [src]);

  // Autoplay handling
  useEffect(() => {
    if (autoPlay && src && audioRef.current) {
      audioRef.current.play().catch(() => {
        // Autoplay may be blocked by the browser; ignore silently.
      });
    }
  }, [autoPlay, src]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !src) return;

    if (isPlaying) {
      audio.pause();
    } else {
      audio.play().catch(() => {});
    }
  }, [isPlaying, src]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    onEnded?.();
  };

  const disabled = !src;

  return (
    <div className="inline-flex items-center gap-2">
      {src && (
        <audio
          ref={audioRef}
          src={src}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={handleEnded}
          preload="metadata"
        />
      )}

      <button
        type="button"
        onClick={togglePlay}
        disabled={disabled}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        className={`
          flex items-center justify-center w-10 h-10 rounded-full
          text-lg transition-colors duration-150
          ${
            disabled
              ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
              : 'bg-[#2563EB] text-white hover:bg-[#1d4ed8] active:bg-[#1e40af] cursor-pointer'
          }
        `.trim()}
      >
        {isPlaying ? '\u23F8' : '\u25B6'}
      </button>

      {!compact && (
        <span className="text-sm text-gray-500 tabular-nums min-w-[5ch]">
          {formatTime(currentTime)}/{formatTime(duration)}
        </span>
      )}
    </div>
  );
}

interface RecordButtonProps {
  isRecording: boolean;
  /** Elapsed recording time in seconds. */
  recordingTime: number;
  onStart: () => void;
  onStop: () => void;
  disabled?: boolean;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export default function RecordButton({
  isRecording,
  recordingTime,
  onStart,
  onStop,
  disabled = false,
}: RecordButtonProps) {
  const handleClick = () => {
    if (disabled) return;
    if (isRecording) {
      onStop();
    } else {
      onStart();
    }
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled}
        aria-label={isRecording ? 'Stop recording' : 'Start recording'}
        className={`
          w-20 h-20 rounded-full flex items-center justify-center
          text-white text-3xl transition-all duration-200
          focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-300
          ${
            disabled
              ? 'bg-gray-300 cursor-not-allowed'
              : isRecording
                ? 'bg-red-600 hover:bg-red-700 animate-pulse cursor-pointer'
                : 'bg-red-500 hover:bg-red-600 active:bg-red-700 cursor-pointer'
          }
        `.trim()}
      >
        {isRecording ? (
          /* Stop icon: white square */
          <span className="block w-7 h-7 rounded-sm bg-white" />
        ) : (
          /* Microphone emoji */
          <span role="img" aria-hidden="true">
            🎙️
          </span>
        )}
      </button>

      <span
        className={`text-sm font-medium tabular-nums ${
          disabled
            ? 'text-gray-400'
            : isRecording
              ? 'text-red-600'
              : 'text-gray-500'
        }`}
      >
        {isRecording ? formatTimer(recordingTime) : 'Tap to Record'}
      </span>
    </div>
  );
}

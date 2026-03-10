interface ProgressBarProps {
  /** Progress value from 0 to 100 */
  value: number;
  className?: string;
  /** Fill color as a CSS color value. Defaults to '#2563EB' (accent blue). */
  color?: string;
}

export default function ProgressBar({
  value,
  className = '',
  color = '#2563EB',
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div
      className={`h-3 bg-gray-200 rounded-full overflow-hidden ${className}`.trim()}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-all duration-500 ease-out"
        style={{ width: `${clamped}%`, backgroundColor: color }}
      />
    </div>
  );
}

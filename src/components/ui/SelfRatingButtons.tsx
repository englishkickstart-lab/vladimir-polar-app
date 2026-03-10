interface SelfRatingButtonsProps {
  onRate: (rating: 1 | 3 | 5) => void;
  disabled?: boolean;
}

interface RatingOption {
  rating: 1 | 3 | 5;
  label: string;
  emoji: string;
  classes: string;
}

const options: RatingOption[] = [
  {
    rating: 5,
    label: 'I said it well',
    emoji: '\u{1F44D}',
    classes:
      'bg-green-50 text-green-700 border-green-200 hover:bg-green-100 active:bg-green-200',
  },
  {
    rating: 3,
    label: 'Not sure',
    emoji: '\u{1F914}',
    classes:
      'bg-yellow-50 text-yellow-700 border-yellow-200 hover:bg-yellow-100 active:bg-yellow-200',
  },
  {
    rating: 1,
    label: 'I struggled',
    emoji: '\u{1F61E}',
    classes:
      'bg-red-50 text-red-700 border-red-200 hover:bg-red-100 active:bg-red-200',
  },
];

export default function SelfRatingButtons({
  onRate,
  disabled = false,
}: SelfRatingButtonsProps) {
  return (
    <div className="flex flex-col sm:flex-row gap-3">
      {options.map(({ rating, label, emoji, classes }) => (
        <button
          key={rating}
          type="button"
          onClick={() => onRate(rating)}
          disabled={disabled}
          className={`
            flex-1 flex items-center justify-center gap-2
            px-4 py-3 rounded-xl border text-base font-medium
            transition-colors duration-150 cursor-pointer
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2563EB]/50
            ${classes}
            ${disabled ? 'opacity-50 cursor-not-allowed pointer-events-none' : ''}
          `.trim()}
        >
          <span className="text-xl" role="img" aria-hidden="true">
            {emoji}
          </span>
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

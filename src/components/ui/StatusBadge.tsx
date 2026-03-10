type WordStatus = 'new' | 'learning' | 'reviewing' | 'learned' | 'lapsed';

interface StatusBadgeProps {
  status: WordStatus;
}

const statusClasses: Record<WordStatus, string> = {
  new: 'bg-gray-100 text-gray-600',
  learning: 'bg-blue-100 text-blue-700',
  reviewing: 'bg-yellow-100 text-yellow-700',
  learned: 'bg-green-100 text-green-700',
  lapsed: 'bg-red-100 text-red-700',
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`
        inline-block px-2.5 py-0.5 text-xs font-medium rounded-full capitalize
        ${statusClasses[status]}
      `.trim()}
    >
      {status}
    </span>
  );
}

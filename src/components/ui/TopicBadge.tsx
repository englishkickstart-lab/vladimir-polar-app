type Topic = 'conference' | 'science' | 'travel' | 'social' | 'hotel' | 'japan';

interface TopicBadgeProps {
  topic: Topic;
}

const topicClasses: Record<Topic, string> = {
  conference: 'bg-indigo-100 text-indigo-700',
  science: 'bg-emerald-100 text-emerald-700',
  travel: 'bg-sky-100 text-sky-700',
  social: 'bg-purple-100 text-purple-700',
  hotel: 'bg-amber-100 text-amber-700',
  japan: 'bg-rose-100 text-rose-700',
};

export default function TopicBadge({ topic }: TopicBadgeProps) {
  return (
    <span
      className={`
        inline-block px-2.5 py-0.5 text-xs font-medium rounded-full capitalize
        ${topicClasses[topic]}
      `.trim()}
    >
      {topic}
    </span>
  );
}

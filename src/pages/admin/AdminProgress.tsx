import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Card from '@/components/ui/Card'
import { format, startOfWeek, eachWeekOfInterval, subWeeks } from 'date-fns'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import type { TopicTag, SelfRating } from '@/types/index'

const TOPIC_COLORS: Record<TopicTag, string> = {
  conference: '#6366f1',
  science: '#10b981',
  travel: '#0ea5e9',
  social: '#a855f7',
  hotel: '#f59e0b',
  japan: '#f43f5e',
}

const TOPICS: TopicTag[] = ['conference', 'science', 'travel', 'social', 'hotel', 'japan']

interface CumulativePoint {
  date: string
  count: number
}

interface WeeklySessionPoint {
  week: string
  sessions: number
}

interface RatingDistPoint {
  label: string
  count: number
}

interface TopicCompletionPoint {
  topic: string
  total: number
  learned: number
  pct: number
}

interface RatingTrendPoint {
  week: string
  avg: number
}

export default function AdminProgress() {
  const [loading, setLoading] = useState(true)

  const [cumulativeData, setCumulativeData] = useState<CumulativePoint[]>([])
  const [weeklySessionsData, setWeeklySessionsData] = useState<WeeklySessionPoint[]>([])
  const [ratingDistData, setRatingDistData] = useState<RatingDistPoint[]>([])
  const [topicCompletionData, setTopicCompletionData] = useState<TopicCompletionPoint[]>([])
  const [ratingTrendData, setRatingTrendData] = useState<RatingTrendPoint[]>([])

  useEffect(() => {
    fetchAll()
  }, [])

  async function fetchAll() {
    setLoading(true)
    await Promise.all([
      fetchCumulative(),
      fetchWeeklySessions(),
      fetchRatingDistribution(),
      fetchTopicCompletion(),
      fetchRatingTrend(),
    ])
    setLoading(false)
  }

  async function fetchCumulative() {
    const { data } = await supabase
      .from('ps_word_cards')
      .select('first_seen_at')
      .not('first_seen_at', 'is', null)
      .order('first_seen_at', { ascending: true })

    if (!data || data.length === 0) {
      setCumulativeData([])
      return
    }

    // Group by date, build cumulative count
    const dateMap = new Map<string, number>()
    data.forEach((c) => {
      const d = c.first_seen_at!.split('T')[0]
      dateMap.set(d, (dateMap.get(d) ?? 0) + 1)
    })

    const sortedDates = Array.from(dateMap.keys()).sort()
    let cumulative = 0
    const points: CumulativePoint[] = sortedDates.map((d) => {
      cumulative += dateMap.get(d)!
      return {
        date: format(new Date(d), 'MMM d'),
        count: cumulative,
      }
    })

    setCumulativeData(points)
  }

  async function fetchWeeklySessions() {
    const { data } = await supabase
      .from('ps_sessions')
      .select('started_at')
      .order('started_at', { ascending: true })

    if (!data || data.length === 0) {
      setWeeklySessionsData([])
      return
    }

    const now = new Date()
    const earliest = new Date(data[0].started_at)
    const weeks = eachWeekOfInterval({ start: earliest, end: now }, { weekStartsOn: 1 })

    const weekMap = new Map<string, number>()
    weeks.forEach((w) => {
      weekMap.set(format(w, 'yyyy-MM-dd'), 0)
    })

    data.forEach((s) => {
      const weekStart = startOfWeek(new Date(s.started_at), { weekStartsOn: 1 })
      const key = format(weekStart, 'yyyy-MM-dd')
      weekMap.set(key, (weekMap.get(key) ?? 0) + 1)
    })

    const points: WeeklySessionPoint[] = Array.from(weekMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([weekKey, count]) => ({
        week: format(new Date(weekKey), 'MMM d'),
        sessions: count,
      }))

    setWeeklySessionsData(points)
  }

  async function fetchRatingDistribution() {
    // Fetch all attempts with ratings
    const { data } = await supabase
      .from('ps_attempts')
      .select('say_rating, use_rating')

    if (!data) {
      setRatingDistData([])
      return
    }

    const counts: Record<number, number> = { 1: 0, 3: 0, 5: 0 }
    data.forEach((a) => {
      if (a.say_rating && a.say_rating in counts) counts[a.say_rating as number]++
      if (a.use_rating && a.use_rating in counts) counts[a.use_rating as number]++
    })

    const points: RatingDistPoint[] = [
      { label: 'Struggled (1)', count: counts[1] },
      { label: 'Not sure (3)', count: counts[3] },
      { label: 'Well (5)', count: counts[5] },
    ]

    setRatingDistData(points)
  }

  async function fetchTopicCompletion() {
    // Fetch words with their topic tags
    const { data: words } = await supabase
      .from('ps_words')
      .select('id, topic_tag, is_active')
      .eq('is_active', true)

    // Fetch word_cards with learned status
    const { data: cards } = await supabase
      .from('ps_word_cards')
      .select('word_id, status')

    if (!words) {
      setTopicCompletionData([])
      return
    }

    const learnedSet = new Set<string>()
    if (cards) {
      cards.forEach((c) => {
        if (c.status === 'learned') learnedSet.add(c.word_id)
      })
    }

    const topicStats: Record<TopicTag, { total: number; learned: number }> = {
      conference: { total: 0, learned: 0 },
      science: { total: 0, learned: 0 },
      travel: { total: 0, learned: 0 },
      social: { total: 0, learned: 0 },
      hotel: { total: 0, learned: 0 },
      japan: { total: 0, learned: 0 },
    }

    words.forEach((w) => {
      const tag = w.topic_tag as TopicTag
      if (tag in topicStats) {
        topicStats[tag].total++
        if (learnedSet.has(w.id)) topicStats[tag].learned++
      }
    })

    const points: TopicCompletionPoint[] = TOPICS.map((t) => ({
      topic: t.charAt(0).toUpperCase() + t.slice(1),
      total: topicStats[t].total,
      learned: topicStats[t].learned,
      pct: topicStats[t].total > 0
        ? Math.round((topicStats[t].learned / topicStats[t].total) * 100)
        : 0,
    }))

    setTopicCompletionData(points)
  }

  async function fetchRatingTrend() {
    const { data } = await supabase
      .from('ps_attempts')
      .select('say_rating, use_rating, created_at')
      .order('created_at', { ascending: true })

    if (!data || data.length === 0) {
      setRatingTrendData([])
      return
    }

    // Group ratings by week
    const weekMap = new Map<string, number[]>()

    data.forEach((a) => {
      const weekStart = startOfWeek(new Date(a.created_at), { weekStartsOn: 1 })
      const key = format(weekStart, 'yyyy-MM-dd')

      if (!weekMap.has(key)) weekMap.set(key, [])
      const ratings = weekMap.get(key)!

      if (a.say_rating) ratings.push(a.say_rating)
      if (a.use_rating) ratings.push(a.use_rating)
    })

    const points: RatingTrendPoint[] = Array.from(weekMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([weekKey, ratings]) => ({
        week: format(new Date(weekKey), 'MMM d'),
        avg:
          ratings.length > 0
            ? Math.round((ratings.reduce((s, r) => s + r, 0) / ratings.length) * 10) / 10
            : 0,
      }))

    setRatingTrendData(points)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-[#334155] text-sm">Loading progress data...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-[#334155]">Detailed Progress</h1>

      {/* Words Learned Over Time */}
      <Card>
        <h2 className="text-sm font-semibold text-[#334155] mb-4 uppercase tracking-wide">
          Words Learned Over Time (Cumulative)
        </h2>
        {cumulativeData.length === 0 ? (
          <p className="text-sm text-gray-500">No data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={cumulativeData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Line
                type="monotone"
                dataKey="count"
                stroke="#2563eb"
                strokeWidth={2}
                dot={{ r: 3 }}
                name="Total words"
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </Card>

      {/* Sessions Per Week */}
      <Card>
        <h2 className="text-sm font-semibold text-[#334155] mb-4 uppercase tracking-wide">
          Sessions Per Week
        </h2>
        {weeklySessionsData.length === 0 ? (
          <p className="text-sm text-gray-500">No data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={weeklySessionsData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="sessions" fill="#2563eb" radius={[4, 4, 0, 0]} name="Sessions" />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>

      {/* Self-Rating Distribution */}
      <Card>
        <h2 className="text-sm font-semibold text-[#334155] mb-4 uppercase tracking-wide">
          Self-Rating Distribution
        </h2>
        {ratingDistData.every((d) => d.count === 0) ? (
          <p className="text-sm text-gray-500">No ratings yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={ratingDistData} layout="horizontal">
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} name="Count">
                <Cell fill="#ef4444" />
                <Cell fill="#f59e0b" />
                <Cell fill="#22c55e" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>

      {/* Topic Completion */}
      <Card>
        <h2 className="text-sm font-semibold text-[#334155] mb-4 uppercase tracking-wide">
          Topic Completion
        </h2>
        {topicCompletionData.length === 0 ? (
          <p className="text-sm text-gray-500">No data yet.</p>
        ) : (
          <div className="space-y-3">
            {topicCompletionData.map((t, i) => (
              <div key={t.topic}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-[#334155] font-medium">{t.topic}</span>
                  <span className="text-xs text-gray-500">
                    {t.learned}/{t.total} ({t.pct}%)
                  </span>
                </div>
                <div className="w-full h-4 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${t.pct}%`,
                      backgroundColor: TOPIC_COLORS[TOPICS[i]],
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Average Rating Trend */}
      <Card>
        <h2 className="text-sm font-semibold text-[#334155] mb-4 uppercase tracking-wide">
          Average Rating Trend
        </h2>
        {ratingTrendData.length === 0 ? (
          <p className="text-sm text-gray-500">No data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={ratingTrendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                domain={[0, 5]}
                tick={{ fontSize: 11, fill: '#64748b' }}
                ticks={[0, 1, 2, 3, 4, 5]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Line
                type="monotone"
                dataKey="avg"
                stroke="#10b981"
                strokeWidth={2}
                dot={{ r: 3 }}
                name="Avg rating"
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </Card>
    </div>
  )
}

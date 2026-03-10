import { useEffect, useState } from 'react'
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
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { WordStatus, TopicTag } from '@/types/index'
import Card from '@/components/ui/Card'

// ---- colour constants ----
const ACCENT = '#2563EB'
const PRIMARY = '#1A3A5C'

const STATUS_COLORS: Record<WordStatus, string> = {
  new: '#9CA3AF',
  learning: '#3B82F6',
  reviewing: '#F59E0B',
  learned: '#10B981',
  lapsed: '#EF4444',
}

const TOPIC_COLORS: Record<TopicTag, string> = {
  conference: '#6366F1',
  science: '#10B981',
  travel: '#0EA5E9',
  social: '#A855F7',
  hotel: '#F59E0B',
  japan: '#F43F5E',
}

// ---- data shapes ----
interface CumulativePoint {
  date: string
  count: number
}

interface WeeklySessionPoint {
  week: string
  sessions: number
}

interface TopicSlice {
  topic: string
  count: number
}

interface StatusBlock {
  status: WordStatus
  count: number
}

interface RatingPoint {
  week: string
  avgRating: number
}

// ---- helpers ----
function isoWeek(dateStr: string): string {
  const d = new Date(dateStr)
  const day = d.getDay()
  // Adjust to Monday start
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  const monday = new Date(d.setDate(diff))
  return monday.toISOString().split('T')[0]
}

function formatShortDate(val: string | number): string {
  const iso = String(val)
  return new Date(iso + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

export default function Progress() {
  const { user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [hasData, setHasData] = useState(false)

  const [cumulativeData, setCumulativeData] = useState<CumulativePoint[]>([])
  const [weeklySessionData, setWeeklySessionData] = useState<WeeklySessionPoint[]>([])
  const [topicData, setTopicData] = useState<TopicSlice[]>([])
  const [statusData, setStatusData] = useState<StatusBlock[]>([])
  const [ratingData, setRatingData] = useState<RatingPoint[]>([])

  useEffect(() => {
    if (!user) return

    async function fetchAll() {
      setLoading(true)
      const studentId = user!.id

      const [cardsRes, sessionsRes, attemptsRes] = await Promise.all([
        // All word_cards with word info
        supabase
          .from('ps_word_cards')
          .select('status, first_seen_at, word_id, words!inner(topic_tag)')
          .eq('student_id', studentId),

        // All completed sessions
        supabase
          .from('ps_sessions')
          .select('started_at')
          .eq('student_id', studentId)
          .eq('completed', true)
          .order('started_at', { ascending: true }),

        // All attempts with a use_rating
        supabase
          .from('ps_attempts')
          .select('created_at, use_rating')
          .eq('student_id', studentId)
          .not('use_rating', 'is', null)
          .order('created_at', { ascending: true }),
      ])

      // Supabase !inner join returns `words` as an array with one element
      // or as an object, depending on the schema. Cast through unknown
      // to handle both cases safely.
      const rawCards = (cardsRes.data ?? []) as unknown as Array<{
        status: WordStatus
        first_seen_at: string | null
        word_id: string
        words: { topic_tag: TopicTag } | Array<{ topic_tag: TopicTag }>
      }>

      // Normalize so words is always a flat object
      const cards = rawCards.map((c) => ({
        ...c,
        words: Array.isArray(c.words) ? c.words[0] : c.words,
      }))

      const sessions = (sessionsRes.data ?? []) as Array<{ started_at: string }>

      const attempts = (attemptsRes.data ?? []) as Array<{
        created_at: string
        use_rating: number
      }>

      // If no cards and no sessions, show empty state
      if (cards.length === 0 && sessions.length === 0) {
        setHasData(false)
        setLoading(false)
        return
      }

      setHasData(true)

      // ---- Cumulative words learned ----
      const learnedCards = cards
        .filter((c) => c.status === 'learned' && c.first_seen_at)
        .map((c) => c.first_seen_at!.split('T')[0])
        .sort()

      if (learnedCards.length > 0) {
        const dateCountMap = new Map<string, number>()
        for (const d of learnedCards) {
          dateCountMap.set(d, (dateCountMap.get(d) ?? 0) + 1)
        }
        const sortedDates = Array.from(dateCountMap.keys()).sort()
        let cumulative = 0
        const points: CumulativePoint[] = []
        for (const date of sortedDates) {
          cumulative += dateCountMap.get(date)!
          points.push({ date, count: cumulative })
        }
        setCumulativeData(points)
      }

      // ---- Sessions per week ----
      if (sessions.length > 0) {
        const weekMap = new Map<string, number>()
        for (const s of sessions) {
          const wk = isoWeek(s.started_at)
          weekMap.set(wk, (weekMap.get(wk) ?? 0) + 1)
        }
        const sorted = Array.from(weekMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([week, count]) => ({ week, sessions: count }))
        setWeeklySessionData(sorted)
      }

      // ---- Topic breakdown ----
      const topicMap = new Map<string, number>()
      for (const c of cards) {
        if (['learning', 'reviewing', 'learned'].includes(c.status)) {
          const tag = c.words?.topic_tag
          if (tag) {
            topicMap.set(tag, (topicMap.get(tag) ?? 0) + 1)
          }
        }
      }
      if (topicMap.size > 0) {
        setTopicData(
          Array.from(topicMap.entries())
            .map(([topic, count]) => ({ topic, count }))
            .sort((a, b) => b.count - a.count)
        )
      }

      // ---- SRS health status blocks ----
      const statusMap = new Map<WordStatus, number>()
      for (const c of cards) {
        statusMap.set(c.status, (statusMap.get(c.status) ?? 0) + 1)
      }
      const allStatuses: WordStatus[] = [
        'new',
        'learning',
        'reviewing',
        'learned',
        'lapsed',
      ]
      setStatusData(
        allStatuses.map((s) => ({ status: s, count: statusMap.get(s) ?? 0 }))
      )

      // ---- Average self-rating over time ----
      if (attempts.length > 0) {
        const weekRatings = new Map<string, number[]>()
        for (const a of attempts) {
          const wk = isoWeek(a.created_at)
          const arr = weekRatings.get(wk) ?? []
          arr.push(a.use_rating)
          weekRatings.set(wk, arr)
        }
        const sorted = Array.from(weekRatings.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([week, ratings]) => ({
            week,
            avgRating:
              Math.round(
                (ratings.reduce((sum, r) => sum + r, 0) / ratings.length) * 10
              ) / 10,
          }))
        setRatingData(sorted)
      }

      setLoading(false)
    }

    fetchAll()
  }, [user])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-400 text-lg">Loading your progress...</div>
      </div>
    )
  }

  if (!hasData) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-[#1A3A5C]">My Progress</h1>
        <Card className="text-center py-16">
          <p className="text-xl text-gray-500 mb-2">
            Start your first session to see progress here!
          </p>
          <p className="text-gray-400">
            Your charts and stats will appear after you complete a session.
          </p>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#1A3A5C]">My Progress</h1>

      {/* SRS Health */}
      <Card>
        <h2 className="text-lg font-semibold text-[#1A3A5C] mb-4">
          Word Status Overview
        </h2>
        <div className="flex flex-wrap gap-3">
          {statusData.map((s) => (
            <div
              key={s.status}
              className="flex flex-col items-center min-w-[80px] rounded-xl p-3"
              style={{ backgroundColor: STATUS_COLORS[s.status] + '18' }}
            >
              <span
                className="text-2xl font-bold"
                style={{ color: STATUS_COLORS[s.status] }}
              >
                {s.count}
              </span>
              <span className="text-xs capitalize text-gray-600 mt-1">
                {s.status}
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* Charts grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cumulative words learned */}
        {cumulativeData.length > 0 && (
          <Card>
            <h2 className="text-lg font-semibold text-[#1A3A5C] mb-4">
              Words Learned Over Time
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={cumulativeData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatShortDate}
                    tick={{ fontSize: 12, fill: '#9CA3AF' }}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#9CA3AF' }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    labelFormatter={(label) => formatShortDate(String(label))}
                    formatter={(value) => [String(value), 'Words learned']}
                  />
                  <Line
                    type="monotone"
                    dataKey="count"
                    stroke={ACCENT}
                    strokeWidth={2}
                    dot={{ r: 3, fill: ACCENT }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        {/* Sessions per week */}
        {weeklySessionData.length > 0 && (
          <Card>
            <h2 className="text-lg font-semibold text-[#1A3A5C] mb-4">
              Sessions Per Week
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklySessionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis
                    dataKey="week"
                    tickFormatter={formatShortDate}
                    tick={{ fontSize: 12, fill: '#9CA3AF' }}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#9CA3AF' }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    labelFormatter={(label) =>
                      `Week of ${formatShortDate(String(label))}`
                    }
                    formatter={(value) => [String(value), 'Sessions']}
                  />
                  <Bar
                    dataKey="sessions"
                    fill={PRIMARY}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        {/* Topic breakdown */}
        {topicData.length > 0 && (
          <Card>
            <h2 className="text-lg font-semibold text-[#1A3A5C] mb-4">
              Words by Topic
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={topicData}
                    dataKey="count"
                    nameKey="topic"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    innerRadius={45}
                    label={(props) => {
                      const { name, value } = props as { name: string; value: number }
                      return `${name} (${value})`
                    }}
                  >
                    {topicData.map((entry) => (
                      <Cell
                        key={entry.topic}
                        fill={
                          TOPIC_COLORS[entry.topic as TopicTag] ?? '#6B7280'
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => [
                      String(value),
                      String(name).charAt(0).toUpperCase() + String(name).slice(1),
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        {/* Average self-rating */}
        {ratingData.length > 0 && (
          <Card>
            <h2 className="text-lg font-semibold text-[#1A3A5C] mb-4">
              Average Self-Rating Over Time
            </h2>
            <p className="text-sm text-gray-400 mb-3">
              Your confidence rating each week (1 = low, 5 = high)
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={ratingData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis
                    dataKey="week"
                    tickFormatter={formatShortDate}
                    tick={{ fontSize: 12, fill: '#9CA3AF' }}
                  />
                  <YAxis
                    domain={[0, 5]}
                    ticks={[1, 2, 3, 4, 5]}
                    tick={{ fontSize: 12, fill: '#9CA3AF' }}
                  />
                  <Tooltip
                    labelFormatter={(label) =>
                      `Week of ${formatShortDate(String(label))}`
                    }
                    formatter={(value) => [
                      Number(value).toFixed(1),
                      'Avg rating',
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey="avgRating"
                    stroke="#10B981"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#10B981' }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}

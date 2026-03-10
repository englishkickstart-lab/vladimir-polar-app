import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import TopicBadge from '@/components/ui/TopicBadge'
import StatusBadge from '@/components/ui/StatusBadge'
import type { Word, WordStatus, TopicTag } from '@/types/index'

interface WordWithStatus extends Word {
  student_status: WordStatus | null
}

const TOPICS: TopicTag[] = ['conference', 'science', 'travel', 'social', 'hotel', 'japan']

type SortField = 'sort_order' | 'word' | 'topic_tag'
type SortDir = 'asc' | 'desc'

export default function WordList() {
  const [words, setWords] = useState<WordWithStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [filterTopic, setFilterTopic] = useState<TopicTag | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortField, setSortField] = useState<SortField>('sort_order')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useEffect(() => {
    fetchWords()
  }, [])

  async function fetchWords() {
    setLoading(true)

    // Fetch all words
    const { data: wordsData, error: wordsError } = await supabase
      .from('ps_words')
      .select('*')
      .order('sort_order', { ascending: true })

    if (wordsError || !wordsData) {
      console.error('Failed to fetch words:', wordsError?.message)
      setLoading(false)
      return
    }

    // Fetch word cards to get student statuses
    const { data: cardsData } = await supabase
      .from('ps_word_cards')
      .select('word_id, status')

    const statusMap = new Map<string, WordStatus>()
    if (cardsData) {
      cardsData.forEach((c) => statusMap.set(c.word_id, c.status as WordStatus))
    }

    const merged: WordWithStatus[] = (wordsData as Word[]).map((w) => ({
      ...w,
      student_status: statusMap.get(w.id) ?? null,
    }))

    setWords(merged)
    setLoading(false)
  }

  async function toggleActive(word: WordWithStatus) {
    setTogglingId(word.id)
    const newValue = !word.is_active
    const { error } = await supabase
      .from('ps_words')
      .update({ is_active: newValue })
      .eq('id', word.id)

    if (!error) {
      setWords((prev) =>
        prev.map((w) => (w.id === word.id ? { ...w, is_active: newValue } : w))
      )
    }
    setTogglingId(null)
  }

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDir('asc')
    }
  }

  function sortIndicator(field: SortField): string {
    if (sortField !== field) return ''
    return sortDir === 'asc' ? ' \u2191' : ' \u2193'
  }

  // Filter and sort
  const filtered = words
    .filter((w) => {
      if (filterTopic !== 'all' && w.topic_tag !== filterTopic) return false
      if (searchQuery && !w.word.toLowerCase().includes(searchQuery.toLowerCase())) return false
      return true
    })
    .sort((a, b) => {
      let cmp = 0
      if (sortField === 'sort_order') {
        cmp = a.sort_order - b.sort_order
      } else if (sortField === 'word') {
        cmp = a.word.localeCompare(b.word)
      } else if (sortField === 'topic_tag') {
        cmp = a.topic_tag.localeCompare(b.topic_tag)
      }
      return sortDir === 'asc' ? cmp : -cmp
    })

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-[#334155] text-sm">Loading words...</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-xl font-bold text-[#334155]">Word Management</h1>
        <Link to="/admin/words/new">
          <Button variant="primary" size="sm">
            + Add New Word
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <Card className="!p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div>
            <label htmlFor="topic-filter" className="sr-only">
              Filter by topic
            </label>
            <select
              id="topic-filter"
              value={filterTopic}
              onChange={(e) => setFilterTopic(e.target.value as TopicTag | 'all')}
              className="block w-full sm:w-auto px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Topics</option>
              {TOPICS.map((t) => (
                <option key={t} value={t}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label htmlFor="search-input" className="sr-only">
              Search words
            </label>
            <input
              id="search-input"
              type="text"
              placeholder="Search words..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="block w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <p className="text-sm text-gray-500 self-center whitespace-nowrap">
            {filtered.length} of {words.length} words
          </p>
        </div>
      </Card>

      {/* Table */}
      <Card className="!p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                <th
                  className="px-4 py-3 font-medium cursor-pointer select-none"
                  onClick={() => handleSort('sort_order')}
                >
                  #{sortIndicator('sort_order')}
                </th>
                <th
                  className="px-4 py-3 font-medium cursor-pointer select-none"
                  onClick={() => handleSort('word')}
                >
                  Word{sortIndicator('word')}
                </th>
                <th
                  className="px-4 py-3 font-medium cursor-pointer select-none"
                  onClick={() => handleSort('topic_tag')}
                >
                  Topic{sortIndicator('topic_tag')}
                </th>
                <th className="px-4 py-3 font-medium">Active</th>
                <th className="px-4 py-3 font-medium">Student Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    No words found.
                  </td>
                </tr>
              ) : (
                filtered.map((w) => (
                  <tr key={w.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-2.5 text-[#334155] tabular-nums">
                      {w.sort_order}
                    </td>
                    <td className="px-4 py-2.5 text-[#334155] font-medium">{w.word}</td>
                    <td className="px-4 py-2.5">
                      <TopicBadge topic={w.topic_tag} />
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => toggleActive(w)}
                        disabled={togglingId === w.id}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                          w.is_active ? 'bg-green-500' : 'bg-gray-300'
                        } ${togglingId === w.id ? 'opacity-50' : ''}`}
                        aria-label={`Toggle active for ${w.word}`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            w.is_active ? 'translate-x-4.5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      {w.student_status ? (
                        <StatusBadge status={w.student_status} />
                      ) : (
                        <span className="text-xs text-gray-400">--</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/admin/words/${w.id}`}
                          className="text-blue-600 hover:text-blue-800 text-xs font-medium"
                        >
                          Edit
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

import { useEffect, useState, useMemo } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { Word, WordCard, WordStatus, TopicTag } from '@/types/index'
import Card from '@/components/ui/Card'
import StatusBadge from '@/components/ui/StatusBadge'
import TopicBadge from '@/components/ui/TopicBadge'
import AudioPlayer from '@/components/ui/AudioPlayer'

type FilterTab = 'all' | WordStatus

interface WordWithCard extends Word {
  card: WordCard | null
  effectiveStatus: WordStatus
}

const TABS: { key: FilterTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'learning', label: 'Learning' },
  { key: 'reviewing', label: 'Reviewing' },
  { key: 'learned', label: 'Learned' },
]

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function Words() {
  const { user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [words, setWords] = useState<WordWithCard[]>([])
  const [activeTab, setActiveTab] = useState<FilterTab>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [recordings, setRecordings] = useState<Record<string, string | null>>({})

  useEffect(() => {
    if (!user) return

    async function fetchWords() {
      setLoading(true)

      // Fetch active words
      const { data: wordsData, error: wordsError } = await supabase
        .from('ps_words')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })

      if (wordsError) {
        console.error('Failed to fetch words:', wordsError.message)
        setLoading(false)
        return
      }

      // Fetch this student's word_cards
      const { data: cardsData, error: cardsError } = await supabase
        .from('ps_word_cards')
        .select('*')
        .eq('student_id', user!.id)

      if (cardsError) {
        console.error('Failed to fetch word_cards:', cardsError.message)
        setLoading(false)
        return
      }

      // Build a map of word_id -> WordCard
      const cardMap = new Map<string, WordCard>()
      for (const card of (cardsData ?? []) as WordCard[]) {
        cardMap.set(card.word_id, card)
      }

      // Merge words with their cards
      const merged: WordWithCard[] = ((wordsData ?? []) as Word[]).map((w) => {
        const card = cardMap.get(w.id) ?? null
        return {
          ...w,
          card,
          effectiveStatus: card ? card.status : ('new' as WordStatus),
        }
      })

      setWords(merged)
      setLoading(false)
    }

    fetchWords()
  }, [user])

  // Filter words by tab
  const filtered = useMemo(() => {
    if (activeTab === 'all') return words
    return words.filter((w) => w.effectiveStatus === activeTab)
  }, [words, activeTab])

  // Count per tab
  const counts = useMemo(() => {
    const c: Record<FilterTab, number> = {
      all: words.length,
      new: 0,
      learning: 0,
      reviewing: 0,
      learned: 0,
      lapsed: 0,
    }
    for (const w of words) {
      c[w.effectiveStatus] = (c[w.effectiveStatus] ?? 0) + 1
    }
    return c
  }, [words])

  // Fetch Stage 4 recording when a word is expanded
  async function fetchRecording(wordId: string) {
    if (recordings[wordId] !== undefined || !user) return

    const { data } = await supabase
      .from('ps_attempts')
      .select('recording_url')
      .eq('student_id', user.id)
      .eq('word_id', wordId)
      .eq('stage', 4)
      .not('recording_url', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)

    const url = data && data.length > 0 ? data[0].recording_url : null
    setRecordings((prev) => ({ ...prev, [wordId]: url }))
  }

  function handleExpand(wordId: string) {
    if (expandedId === wordId) {
      setExpandedId(null)
    } else {
      setExpandedId(wordId)
      fetchRecording(wordId)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-400 text-lg">Loading your words...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#1A3A5C]">My Words</h1>

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? 'bg-[#2563EB] text-white'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {tab.label} ({counts[tab.key] ?? 0})
          </button>
        ))}
      </div>

      {/* Word grid */}
      {filtered.length === 0 ? (
        <Card>
          <p className="text-gray-400 text-center py-8">
            No words in this category yet.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((w) => {
            const isExpanded = expandedId === w.id
            return (
              <Card
                key={w.id}
                className={`cursor-pointer transition-shadow hover:shadow-md ${
                  isExpanded ? 'ring-2 ring-[#2563EB]/30' : ''
                }`}
              >
                {/* Collapsed card content */}
                <div onClick={() => handleExpand(w.id)}>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-[#1A3A5C]">
                      {w.word}
                    </h3>
                    <StatusBadge status={w.effectiveStatus} />
                  </div>
                  <p className="text-gray-400 italic text-sm mb-2">
                    {w.phonetics}
                  </p>
                  <div className="flex items-center gap-2">
                    <TopicBadge topic={w.topic_tag as TopicTag} />
                    {w.card?.last_reviewed_at && (
                      <span className="text-xs text-gray-400">
                        Reviewed {formatDate(w.card.last_reviewed_at)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Expanded details */}
                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                        Definition
                      </p>
                      <p className="text-base text-gray-700">
                        {w.definition_simple}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                        Example sentence
                      </p>
                      <p className="text-base text-gray-600 italic">
                        {w.context_sentence}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                        Quiz question
                      </p>
                      <div className="space-y-1">
                        {[w.mc_correct, w.mc_wrong_1, w.mc_wrong_2]
                          .sort()
                          .map((option) => (
                            <div
                              key={option}
                              className={`px-3 py-1.5 rounded-lg text-sm ${
                                option === w.mc_correct
                                  ? 'bg-green-50 text-green-700 font-medium'
                                  : 'bg-gray-50 text-gray-600'
                              }`}
                            >
                              {option}
                              {option === w.mc_correct && (
                                <span className="ml-1 text-green-500"> (correct)</span>
                              )}
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Stage 4 recording playback */}
                    {recordings[w.id] !== undefined && (
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                          Your last recording
                        </p>
                        {recordings[w.id] ? (
                          <AudioPlayer src={recordings[w.id]} compact />
                        ) : (
                          <p className="text-sm text-gray-400">
                            No recording yet
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

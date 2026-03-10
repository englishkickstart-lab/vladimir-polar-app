export type UserRole = 'student' | 'admin'

export type WordStatus = 'new' | 'learning' | 'reviewing' | 'learned' | 'lapsed'

export type TopicTag = 'conference' | 'science' | 'travel' | 'social' | 'hotel' | 'japan'

export type PartOfSpeech = 'noun' | 'verb' | 'adjective' | 'adverb' | 'phrase'

export type AttemptType = 'new' | 'review'

export type SelfRating = 1 | 3 | 5

export interface UserProfile {
  id: string
  email: string
  role: UserRole
  full_name: string
  created_at: string
}

export interface Word {
  id: string
  word: string
  phonetics: string
  part_of_speech: PartOfSpeech
  definition_simple: string
  context_sentence: string
  spoken_prompt: string
  mc_correct: string
  mc_wrong_1: string
  mc_wrong_2: string
  topic_tag: TopicTag
  audio_url: string | null
  image_url: string | null
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface WordCard {
  id: string
  student_id: string
  word_id: string
  status: WordStatus
  interval_days: number
  ease_factor: number
  repetitions: number
  next_review_date: string | null
  last_reviewed_at: string | null
  first_seen_at: string | null
  word?: Word
}

export interface Session {
  id: string
  student_id: string
  started_at: string
  completed_at: string | null
  new_words_count: number
  review_words_count: number
  completed: boolean
}

export interface Attempt {
  id: string
  session_id: string
  word_id: string
  student_id: string
  stage: number
  attempt_type: AttemptType
  mc_answer: string | null
  mc_correct: boolean | null
  say_rating: SelfRating | null
  use_rating: SelfRating | null
  recording_url: string | null
  created_at: string
  word?: Word
}

export interface Streak {
  id: string
  student_id: string
  current_streak: number
  longest_streak: number
  last_session_date: string | null
}

// Session state machine
export type SessionState =
  | 'session_intro'
  | 'stage_1_meet'
  | 'stage_2_understand'
  | 'stage_2_feedback'
  | 'stage_3_say'
  | 'stage_3_playback'
  | 'stage_4_use'
  | 'stage_4_playback'
  | 'stage_5_lock'
  | 'review_stage_4'
  | 'review_stage_4_playback'
  | 'free_talk'
  | 'session_complete'

export interface SessionWord {
  word: Word
  wordCard: WordCard | null
  type: 'new' | 'review'
}

export interface McOption {
  text: string
  isCorrect: boolean
}

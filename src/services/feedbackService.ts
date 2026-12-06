import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { getFirebaseAuth, getFirebaseDb } from './firebase'

export const FEEDBACK_CATEGORIES = [
  'Overall Rating',
  'Bug Report',
  'Gameplay Experience',
  'Suggestions',
  'General',
] as const

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]

export interface FeedbackDraft {
  rating: number
  category: FeedbackCategory
  title: string
  description: string
  contactEmail?: string
}

export interface FeedbackSubmitResult {
  ok: boolean
  id?: string
  error?: string
}

export function validateFeedbackInput(draft: FeedbackDraft): string | null {
  if (!Number.isInteger(draft.rating) || draft.rating < 1 || draft.rating > 5) {
    return 'Please select an overall rating between 1 and 5 stars.'
  }
  if (!FEEDBACK_CATEGORIES.includes(draft.category)) {
    return 'Please select a valid feedback category.'
  }
  const title = draft.title.trim()
  if (title.length < 3 || title.length > 100) {
    return 'Title must be between 3 and 100 characters.'
  }
  const description = draft.description.trim()
  if (description.length < 10 || description.length > 1500) {
    return 'Description must be between 10 and 1500 characters.'
  }
  const email = (draft.contactEmail || '').trim()
  if (email.length > 0) {
    if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'Please enter a valid contact email (max 120 characters) or leave it blank.'
    }
  }
  return null
}

export async function submitFeedback(draft: FeedbackDraft): Promise<FeedbackSubmitResult> {
  const validationError = validateFeedbackInput(draft)
  if (validationError) {
    return { ok: false, error: validationError }
  }

  const db = getFirebaseDb()
  if (!db) {
    return {
      ok: false,
      error: 'Feedback service is unavailable: Firebase is not configured in this environment.',
    }
  }

  const auth = getFirebaseAuth()
  const user = auth?.currentUser ?? null
  const isGuest = !user
  const cleanEmail = (draft.contactEmail || '').trim()

  const payload = {
    rating: draft.rating,
    category: draft.category,
    title: draft.title.trim(),
    description: draft.description.trim(),
    contactEmail: cleanEmail.length > 0 ? cleanEmail : null,
    userId: user ? user.uid : null,
    displayName: user ? (user.displayName || user.email?.split('@')[0] || 'Player').slice(0, 80) : null,
    isGuest,
    createdAt: serverTimestamp(),
    status: 'pending' as const,
  }

  try {
    const ref = await addDoc(collection(db, 'game_feedback'), payload)
    return { ok: true, id: ref.id }
  } catch (err) {
    const code = (err as { code?: string })?.code || ''
    if (code === 'permission-denied') {
      return {
        ok: false,
        error: 'Submission rejected by Firestore security rules. Please check your input or try again later.',
      }
    }
    return {
      ok: false,
      error: err instanceof Error ? `Failed to submit feedback: ${err.message}` : 'Failed to submit feedback.',
    }
  }
}

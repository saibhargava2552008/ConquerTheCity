import assert from 'node:assert/strict'
import { isFirebaseConfigured } from '../src/services/firebase'
import {
  FEEDBACK_CATEGORIES,
  submitFeedback,
  validateFeedbackInput,
} from '../src/services/feedbackService'

async function run() {
  // 1. Unconfigured env check
  assert.equal(isFirebaseConfigured(), false, 'Firebase should report unconfigured without VITE_FIREBASE_* env')

  // 2. Category coverage
  assert.deepEqual([...FEEDBACK_CATEGORIES], [
    'Overall Rating',
    'Bug Report',
    'Gameplay Experience',
    'Suggestions',
    'General',
  ])

  // 3. Validation checks
  assert.ok(validateFeedbackInput({ rating: 0, category: 'General', title: 'Valid Title', description: 'Valid description text here.' }))
  assert.ok(validateFeedbackInput({ rating: 6, category: 'General', title: 'Valid Title', description: 'Valid description text here.' }))
  assert.ok(validateFeedbackInput({ rating: 5, category: 'General', title: 'ab', description: 'Valid description text here.' }))
  assert.ok(validateFeedbackInput({ rating: 5, category: 'General', title: 'Valid Title', description: 'Too short' }))
  assert.ok(validateFeedbackInput({ rating: 5, category: 'General', title: 'Valid Title', description: 'Valid description text here.', contactEmail: 'not-an-email' }))

  assert.equal(
    validateFeedbackInput({
      rating: 5,
      category: 'Bug Report',
      title: 'Harbour crate check',
      description: 'Tested Mission 1 and Mission 12 on Seaview Town.',
      contactEmail: '',
    }),
    null
  )

  assert.equal(
    validateFeedbackInput({
      rating: 4,
      category: 'Suggestions',
      title: 'Great coastal atmosphere',
      description: 'Looking forward to Vardhan City in future updates.',
      contactEmail: 'player@example.com',
    }),
    null
  )

  // 4. Never fake success when Firebase is unavailable
  const res = await submitFeedback({
    rating: 5,
    category: 'Overall Rating',
    title: 'Offline test',
    description: 'Verifying submitFeedback returns an honest error when unconfigured.',
  })
  assert.equal(res.ok, false)
  assert.ok(typeof res.error === 'string' && res.error.includes('unavailable'))

  console.log('ALL_FIREBASE_FEEDBACK_UNIT_TESTS_PASSED')
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})

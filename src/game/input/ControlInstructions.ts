export type ControlMode = 'desktop' | 'touch'

export interface ControlLabels {
  mode: ControlMode
  interact: string
  interactKey: string
  move: string
  moveKey: string
  camera: string
  jump: string
  handbrake: string
  sprint: string
  attack: string
  block: string
  dodge: string
  combatKey: string
  escortKey: string
  pause: string
  journalBtn: string
  journalCloseBtn: string
  guideShowBtn: string
  guideHideBtn: string
  skipTutorialBtn: string
  hpControlsHint: string
}

const DESKTOP_LABELS: ControlLabels = {
  mode: 'desktop',
  interact: 'Press [F]',
  interactKey: 'F',
  move: 'WASD',
  moveKey: 'W A S D',
  camera: 'Mouse Move',
  jump: 'Space',
  handbrake: 'Use [Space]',
  sprint: 'Press [Shift]',
  attack: '[Left Click] or [G]',
  block: 'Hold [Right Click / B]',
  dodge: 'press [Q]',
  combatKey: 'Click / G • B • Q',
  escortKey: 'W A S D • G',
  pause: 'Esc',
  journalBtn: '[M] Journal & Map',
  journalCloseBtn: 'Close [M]',
  guideShowBtn: '[H] Show Mission Guide',
  guideHideBtn: '[H] Hide',
  skipTutorialBtn: 'Skip Tutorial [X]',
  hpControlsHint: 'G: Hit • B: Block • Q: Dodge',
}

const TOUCH_LABELS: ControlLabels = {
  mode: 'touch',
  interact: 'Tap Use',
  interactKey: 'Use',
  move: 'Virtual Joystick',
  moveKey: 'Joystick',
  camera: 'Drag Camera Area',
  jump: 'Tap Jump',
  handbrake: 'Tap Jump',
  sprint: 'Push Joystick Edge',
  attack: 'Tap Hit',
  block: 'Hold Block',
  dodge: 'tap Dodge',
  combatKey: 'Hit • Block • Dodge',
  escortKey: 'Joystick • Hit',
  pause: 'Tap Pause',
  journalBtn: 'Journal & Map',
  journalCloseBtn: 'Close',
  guideShowBtn: 'Show Mission Guide',
  guideHideBtn: 'Hide',
  skipTutorialBtn: 'Skip Tips',
  hpControlsHint: 'Hit • Block • Dodge',
}

export function getControlMode(isTouchDevice: boolean): ControlMode {
  return isTouchDevice ? 'touch' : 'desktop'
}

export function getControlLabels(isTouchDevice: boolean): ControlLabels {
  return isTouchDevice ? TOUCH_LABELS : DESKTOP_LABELS
}

export function formatPromptKey(key: string, isTouchDevice: boolean): string {
  if (!isTouchDevice) return key
  const upper = key.trim().toUpperCase()
  if (upper === 'F' || upper === 'E') return 'Use'
  if (upper === 'SPACE') return 'Jump'
  if (upper === 'G') return 'Hit'
  if (upper === 'Q') return 'Dodge'
  if (upper === 'B') return 'Block'
  if (upper === 'ESC' || upper === 'ESCAPE') return 'Pause'
  return key
}

/**
 * Adapts mission/objective/interaction descriptions for touch devices while
 * keeping desktop text verbatim.
 */
export function formatInstructionForDevice(text: string, isTouchDevice: boolean): string {
  if (!isTouchDevice || !text) return text

  return text
    .replace(/Use Left Click or \[G\] to strike, Right Click or \[B\] to block, and \[Q\] to dodge!?/gi, 'Tap Hit to strike, hold Block to block, and tap Dodge to dodge!')
    .replace(/\[?Left Click\]?\s*(?:or|\/)\s*\[?G\]?/gi, 'Tap Hit')
    .replace(/\[?Right Click\]?\s*(?:or|\/)\s*\[?B\]?/gi, 'Hold Block')
    .replace(/\(\s*\[F\]\s*\)/gi, '(Tap Use)')
    .replace(/Press\s*\[?F\]?/gi, 'Tap Use')
    .replace(/press\s*\[?F\]?/g, 'tap Use')
    .replace(/Press\s*\[?E\]?/gi, 'Tap Use')
    .replace(/Use\s*\[Space\]/gi, 'Tap Jump')
    .replace(/Press\s*\[?Space\]?/gi, 'Tap Jump')
    .replace(/\[Space\]/gi, 'Jump')
    .replace(/Press\s*\[?Shift\]?/gi, 'Push the virtual joystick to the edge')
    .replace(/\[Shift\]/gi, 'the joystick edge')
    .replace(/press\s*\[?Q\]?/g, 'tap Dodge')
    .replace(/Press\s*\[?Q\]?/gi, 'Tap Dodge')
    .replace(/\[Q\]/g, 'Dodge')
    .replace(/\[B\]/g, 'Block')
    .replace(/\[G\]/g, 'Hit')
    .replace(/\[F\]/g, 'Use')
    .replace(/\[E\]/g, 'Use')
    .replace(/\bW\s*A\s*S\s*D\b/g, 'the virtual joystick')
    .replace(/\bWASD\b/g, 'the virtual joystick')
    .replace(/Arrow keys/gi, 'the virtual joystick')
    .replace(/Mouse movement/gi, 'Drag the camera area')
    .replace(/Press\s*(?:Esc|Escape)/gi, 'Tap Pause')
    .replace(/\[Esc(?:ape)?\]/gi, 'Pause')
}

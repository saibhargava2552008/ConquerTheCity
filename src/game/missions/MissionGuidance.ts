import type { ActiveObjectiveSnapshot } from './MissionTypes'
import { getControlLabels } from '../input/ControlInstructions'

export interface ObjectiveGuidance {
  taskTitle: string
  steps: string[]
  controlKey: string
  controlAction: string
  destinationLabel: string
  nextStepHint: string
}

export interface TutorialHint {
  id: 'movement' | 'interact' | 'combat' | 'vehicle'
  title: string
  keyHint: string
  body: string
}

export const TUTORIAL_HINTS: Record<TutorialHint['id'], TutorialHint> = {
  movement: {
    id: 'movement',
    title: 'Movement & Camera',
    keyHint: 'W A S D + Mouse',
    body: 'Move with WASD, hold Shift to sprint, Space to jump, and move the mouse to look around. Follow glowing beacons to start missions.',
  },
  interact: {
    id: 'interact',
    title: 'Interacting & Collecting',
    keyHint: 'F',
    body: 'Approach characters, clues, or terminals until the prompt appears, then press F to interact or collect.',
  },
  combat: {
    id: 'combat',
    title: 'Combat Controls',
    keyHint: 'Click / G • B • Q',
    body: 'Strike enemies with Left Click (or G), hold Right Click (or B) to block 70% damage, and press Q to dodge-roll.',
  },
  vehicle: {
    id: 'vehicle',
    title: 'Vehicles & Pursuit',
    keyHint: 'F + W A S D',
    body: 'Stand beside an Auto-Rickshaw, Scooter, or Bicycle and press F to board. Drive with WASD and Space to handbrake.',
  },
}

export const TOUCH_TUTORIAL_HINTS: Record<TutorialHint['id'], TutorialHint> = {
  movement: {
    id: 'movement',
    title: 'Touch Controls',
    keyHint: 'Joystick + Drag',
    body: 'Move with the left virtual joystick, drag on the right side to turn the camera, and tap Jump to leap.',
  },
  interact: {
    id: 'interact',
    title: 'Use & Collect',
    keyHint: 'Use',
    body: 'Approach characters, clues, or markers and tap Use when the prompt appears.',
  },
  combat: {
    id: 'combat',
    title: 'Combat Actions',
    keyHint: 'Hit • Dodge • Block',
    body: 'Tap Hit to strike, Dodge to roll away, and hold Block to reduce incoming damage.',
  },
  vehicle: {
    id: 'vehicle',
    title: 'Vehicles & Driving',
    keyHint: 'Use + Joystick',
    body: 'Stand beside a vehicle and tap Use to board or exit. Steer with the left joystick and tap Jump to brake.',
  },
}

export function resolveTutorialHint(hint: TutorialHint, isTouchDevice: boolean): TutorialHint {
  return isTouchDevice ? TOUCH_TUTORIAL_HINTS[hint.id] : hint
}

/**
 * Generates dynamic, objective-specific step-by-step guidance from the live ActiveObjectiveSnapshot.
 */
export function resolveObjectiveGuidance(
  snapshot: ActiveObjectiveSnapshot,
  isDriving: boolean,
  hasActivePrompt: boolean,
  isTouchDevice = false
): ObjectiveGuidance {
  const labels = getControlLabels(isTouchDevice)
  const obj = snapshot.objective
  const distText = snapshot.distanceToTarget !== null ? `${snapshot.distanceToTarget}m away` : 'Nearby'
  const nextStepHint = snapshot.nextObjectiveTitle
    ? `Next: ${snapshot.nextObjectiveTitle}`
    : 'Next: Complete Mission & Claim Rewards'

  // Boss override
  if (snapshot.bossName) {
    return {
      taskTitle: obj.title,
      steps: [
        `Engage ${snapshot.bossName} (${distText}).`,
        'Watch for the expanding red ring ground-slam in Phase 2 & 3.',
        isTouchDevice
          ? 'Tap Dodge during the warning, then counter with Hit.'
          : 'Dodge with [Q] during the warning, then counter with [Click / G].',
      ],
      controlKey: labels.combatKey,
      controlAction: 'ATTACK / BLOCK / DODGE',
      destinationLabel: `${snapshot.bossName} (${distText})`,
      nextStepHint,
    }
  }

  switch (obj.type) {
    case 'interact_object':
      return {
        taskTitle: obj.title,
        steps: [
          'Follow the glowing teal marker.',
          `Reach the target (${distText}).`,
          `${labels.interact} when the interaction prompt appears.`,
        ],
        controlKey: hasActivePrompt ? labels.interactKey : labels.moveKey,
        controlAction: hasActivePrompt ? 'INTERACT NOW' : 'FOLLOW MARKER',
        destinationLabel: `Interaction Target (${distText})`,
        nextStepHint,
      }

    case 'collect_item': {
      const remaining = Math.max(0, snapshot.progressRequired - snapshot.progressCurrent)
      return {
        taskTitle: obj.title,
        steps: [
          'Follow the gold crate beacons.',
          `Move close to each item (${remaining} remaining, ${distText}).`,
          `${labels.interact} to collect evidence/items.`,
        ],
        controlKey: hasActivePrompt ? labels.interactKey : labels.moveKey,
        controlAction: hasActivePrompt ? 'COLLECT ITEM' : 'SEARCH AREA',
        destinationLabel: `Next Collectible (${distText})`,
        nextStepHint,
      }
    }

    case 'defeat_enemies': {
      const remaining = Math.max(0, snapshot.progressRequired - snapshot.progressCurrent)
      return {
        taskTitle: obj.title,
        steps: [
          `Locate the ${remaining} remaining hostiles (${distText}).`,
          isTouchDevice
            ? 'Tap Hit to strike in 3-hit combos.'
            : 'Strike with [Left Click] or [G] in 3-hit combos.',
          `${labels.block} to block or ${labels.dodge} to dodge.`,
        ],
        controlKey: labels.combatKey,
        controlAction: 'COMBAT ENGAGE',
        destinationLabel: `Hostile Target (${distText})`,
        nextStepHint,
      }
    }

    case 'survive_encounter':
      return {
        taskTitle: obj.title,
        steps: [
          'Hold your ground or defeat the attacking wave early.',
          isTouchDevice
            ? 'Tap Dodge to evade incoming rushes and hold Block to guard.'
            : 'Use [Q] to dodge incoming rushes and [B] to block.',
          snapshot.timeRemaining !== null
            ? `Survive for ${snapshot.timeRemaining}s (or defeat all enemies).`
            : 'Defeat all attackers to advance.',
        ],
        controlKey: isTouchDevice ? 'Hit • Dodge' : 'Click / G • Q',
        controlAction: 'SURVIVE AMBUSH',
        destinationLabel: `Ambush Zone (${distText})`,
        nextStepHint,
      }

    case 'protect_npc':
    case 'follow_target': {
      const allyName = obj.npc?.name || 'Ally'
      return {
        taskTitle: obj.title,
        steps: [
          `Stay close to ${allyName} so they follow you safely.`,
          `Lead ${allyName} to the teal safe zone (${distText}).`,
          'Eliminate any attackers blocking the path.',
        ],
        controlKey: labels.escortKey,
        controlAction: `ESCORT ${allyName.toUpperCase()}`,
        destinationLabel: `Safe Zone (${distText})`,
        nextStepHint,
      }
    }

    case 'escape_pursuit':
    case 'timed_challenge':
      if (obj.requireVehicle && !isDriving) {
        return {
          taskTitle: obj.title,
          steps: [
            'Locate a nearby Auto-Rickshaw, Scooter, or Bicycle.',
            isTouchDevice ? 'Stand next to it and tap Use to board.' : 'Stand next to it and press [F] to board.',
            `Race to the destination (${distText}) before time expires!`,
          ],
          controlKey: labels.interactKey,
          controlAction: 'ENTER VEHICLE',
          destinationLabel: `Checkpoint (${distText})`,
          nextStepHint,
        }
      }
      return {
        taskTitle: obj.title,
        steps: [
          isDriving ? 'Drive fast toward the teal beacon.' : 'Sprint or drive toward the teal beacon.',
          `Reach the destination (${distText}) before the timer hits zero.`,
          isDriving
            ? isTouchDevice
              ? 'Tap Jump to handbrake on sharp turns.'
              : 'Use [Space] to handbrake on sharp turns.'
            : isTouchDevice
              ? 'Push the virtual joystick to the edge to sprint.'
              : 'Press [Shift] to sprint.',
        ],
        controlKey: isDriving
          ? isTouchDevice
            ? 'Joystick • Jump'
            : 'W A S D • Space'
          : isTouchDevice
            ? 'Joystick'
            : 'W A S D • Shift',
        controlAction: isDriving ? 'DRIVE TO TARGET' : 'SPRINT TO TARGET',
        destinationLabel: `Destination (${distText})`,
        nextStepHint,
      }

    case 'solve_puzzle':
      return {
        taskTitle: obj.title,
        steps: [
          `Approach the terminal (${distText}).`,
          `${labels.interact} to open the security puzzle.`,
          'Select the answer matching your collected clues.',
        ],
        controlKey: hasActivePrompt ? labels.interactKey : labels.moveKey,
        controlAction: hasActivePrompt ? 'OPEN TERMINAL' : 'GO TO TERMINAL',
        destinationLabel: `Puzzle Terminal (${distText})`,
        nextStepHint,
      }

    case 'reach_location':
    default:
      return {
        taskTitle: obj.title,
        steps: [
          'Follow the glowing teal beacon.',
          `Head toward the marked area (${distText}).`,
        ],
        controlKey: labels.moveKey,
        controlAction: 'MOVE TO LOCATION',
        destinationLabel: `Target Zone (${distText})`,
        nextStepHint,
      }
  }
}

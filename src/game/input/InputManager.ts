import type { InputState } from '../core/Types'

export function isTouchPrimaryDevice(): boolean {
  if (typeof window === 'undefined') return false
  const coarsePrimary = Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  const noHover = Boolean(window.matchMedia?.('(hover: none)').matches)
  const uaMobile =
    typeof navigator !== 'undefined' &&
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(navigator.userAgent || '')
  const fineHoverDesktop = Boolean(window.matchMedia?.('(pointer: fine) and (hover: hover)').matches)
  const hasTouchEvent = 'ontouchstart' in window
  return coarsePrimary || noHover || uaMobile || (hasTouchEvent && !fineHoverDesktop)
}

export function isTouchCapableDevice(): boolean {
  if (typeof window === 'undefined') return false
  if (isTouchPrimaryDevice()) return true
  const hasTouchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0
  const coarseAny = Boolean(window.matchMedia?.('(any-pointer: coarse)').matches)
  return hasTouchPoints || coarseAny || 'ontouchstart' in window
}

export function isEditableEventTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false
  const el = target as {
    tagName?: string
    isContentEditable?: boolean
    getAttribute?: (name: string) => string | null
  }
  if (el.isContentEditable) return true
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : ''
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (typeof el.getAttribute === 'function' && el.getAttribute('contenteditable') === 'true') return true
  return false
}

export function isTextEntryActive(eventTarget?: EventTarget | null): boolean {
  if (isEditableEventTarget(eventTarget)) return true
  if (typeof document !== 'undefined' && isEditableEventTarget(document.activeElement)) return true
  return false
}

export class InputManager {
  private domElement: HTMLElement
  private state: InputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
    sprint: false,
    interact: false,
    handbrake: false,
    attack: false,
    block: false,
    dodge: false,
    movementX: 0,
    movementY: 0,
    scrollDelta: 0,
  }

  private isLocked = false
  private shortcutsBlocked = false
  private touchInputMode = isTouchPrimaryDevice()
  private onLockStateChange?: (locked: boolean) => void
  private isInteractKeyDown = false
  private isAttackKeyDown = false
  private isDodgeKeyDown = false

  private boundOnKeyDown: (e: KeyboardEvent) => void
  private boundOnKeyUp: (e: KeyboardEvent) => void
  private boundOnMouseMove: (e: MouseEvent) => void
  private boundOnWheel: (e: WheelEvent) => void
  private boundOnPointerLockChange: () => void
  private boundOnPointerLockError: (e: Event) => void
  private boundOnClick: () => void
  private boundOnMouseDown: (e: MouseEvent) => void
  private boundOnMouseUp: (e: MouseEvent) => void
  private boundOnBlur: () => void
  private boundOnVisibilityChange: () => void

  constructor(domElement: HTMLElement, onLockStateChange?: (locked: boolean) => void) {
    this.domElement = domElement
    this.onLockStateChange = onLockStateChange

    this.boundOnKeyDown = this.onKeyDown.bind(this)
    this.boundOnKeyUp = this.onKeyUp.bind(this)
    this.boundOnMouseMove = this.onMouseMove.bind(this)
    this.boundOnWheel = this.onWheel.bind(this)
    this.boundOnPointerLockChange = this.onPointerLockChange.bind(this)
    this.boundOnPointerLockError = this.onPointerLockError.bind(this)
    this.boundOnClick = this.onClick.bind(this)
    this.boundOnMouseDown = this.onMouseDown.bind(this)
    this.boundOnMouseUp = this.onMouseUp.bind(this)
    this.boundOnBlur = this.onBlur.bind(this)
    this.boundOnVisibilityChange = this.onVisibilityChange.bind(this)

    this.attachListeners()
  }

  private attachListeners(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.boundOnKeyDown)
      window.addEventListener('keyup', this.boundOnKeyUp)
      window.addEventListener('mousemove', this.boundOnMouseMove)
      window.addEventListener('mousedown', this.boundOnMouseDown)
      window.addEventListener('mouseup', this.boundOnMouseUp)
      window.addEventListener('wheel', this.boundOnWheel, { passive: true })
      window.addEventListener('blur', this.boundOnBlur)
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundOnVisibilityChange)
      document.addEventListener('pointerlockchange', this.boundOnPointerLockChange)
      document.addEventListener('pointerlockerror', this.boundOnPointerLockError)
    }
    this.domElement.addEventListener?.('click', this.boundOnClick)
  }

  /**
   * Resets all held keyboard states and input deltas.
   * Prevents stuck movement/sprint/jump inputs when window blurs or visibility changes.
   */
  public resetHeldKeys(): void {
    this.state.forward = false
    this.state.backward = false
    this.state.left = false
    this.state.right = false
    this.state.jump = false
    this.state.sprint = false
    this.state.interact = false
    this.state.handbrake = false
    this.state.attack = false
    this.state.block = false
    this.state.dodge = false
    this.isInteractKeyDown = false
    this.isAttackKeyDown = false
    this.isDodgeKeyDown = false
    this.state.movementX = 0
    this.state.movementY = 0
    this.state.scrollDelta = 0
  }

  private onBlur(): void {
    this.resetHeldKeys()
  }

  private onVisibilityChange(): void {
    if (document.hidden) {
      this.resetHeldKeys()
    }
  }

  private onClick(): void {
    if (!this.isLocked) {
      this.requestPointerLock()
    }
  }

  public setTouchInputMode(enabled: boolean): void {
    this.touchInputMode = enabled
  }

  public requestPointerLock(forceTouchMode = false): void {
    if (forceTouchMode) {
      this.touchInputMode = true
    }

    const useTouchLock =
      forceTouchMode ||
      this.touchInputMode ||
      isTouchPrimaryDevice() ||
      typeof this.domElement.requestPointerLock !== 'function'

    if (useTouchLock) {
      if (!this.isLocked) {
        this.isLocked = true
        this.onLockStateChange?.(true)
      }
      return
    }

    const fallbackToTouchIfCapable = () => {
      if (isTouchCapableDevice()) {
        this.touchInputMode = true
        if (!this.isLocked) {
          this.isLocked = true
          this.onLockStateChange?.(true)
        }
      }
    }

    try {
      const maybePromise = this.domElement.requestPointerLock() as unknown as Promise<void> | undefined
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          fallbackToTouchIfCapable()
        })
      }
    } catch (err) {
      console.warn('Pointer lock request failed:', err)
      fallbackToTouchIfCapable()
    }
  }

  public exitPointerLock(): void {
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock()
      return
    }
    if (this.isLocked) {
      this.isLocked = false
      this.resetHeldKeys()
      this.onLockStateChange?.(false)
    }
  }

  public setTouchMove(forward: boolean, backward: boolean, left: boolean, right: boolean, sprint = false): void {
    this.state.forward = forward
    this.state.backward = backward
    this.state.left = left
    this.state.right = right
    this.state.sprint = sprint
  }

  public addTouchCameraDelta(dx: number, dy: number): void {
    this.state.movementX += dx
    this.state.movementY += dy
  }

  public setTouchAction(action: 'jump' | 'interact' | 'attack' | 'dodge' | 'block', pressed: boolean): void {
    switch (action) {
      case 'jump':
        this.state.jump = pressed
        this.state.handbrake = pressed
        break
      case 'interact':
        if (pressed && !this.isInteractKeyDown) {
          this.state.interact = true
          this.isInteractKeyDown = true
        } else if (!pressed) {
          this.state.interact = false
          this.isInteractKeyDown = false
        }
        break
      case 'attack':
        if (pressed && !this.isAttackKeyDown) {
          this.state.attack = true
          this.isAttackKeyDown = true
        } else if (!pressed) {
          this.state.attack = false
          this.isAttackKeyDown = false
        }
        break
      case 'dodge':
        if (pressed && !this.isDodgeKeyDown) {
          this.state.dodge = true
          this.isDodgeKeyDown = true
        } else if (!pressed) {
          this.state.dodge = false
          this.isDodgeKeyDown = false
        }
        break
      case 'block':
        this.state.block = pressed
        break
    }
  }

  private onPointerLockChange(): void {
    this.isLocked = document.pointerLockElement === this.domElement
    if (!this.isLocked) {
      // Clear held inputs when pointer lock is released to avoid lingering movement
      this.resetHeldKeys()
    }
    this.onLockStateChange?.(this.isLocked)
  }

  private onPointerLockError(e: Event): void {
    console.warn('Pointer lock error:', e)
    if (this.touchInputMode || isTouchCapableDevice()) {
      this.touchInputMode = true
      this.isLocked = true
      this.onLockStateChange?.(true)
      return
    }
    this.isLocked = false
    this.resetHeldKeys()
    this.onLockStateChange?.(false)
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.shortcutsBlocked || isTextEntryActive(e.target)) {
      this.resetHeldKeys()
      return
    }

    // Avoid interfering with browser shortcuts if Alt/Meta are pressed
    if (e.altKey || e.metaKey) {
      this.resetHeldKeys()
      return
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = true
        break
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = true
        break
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = true
        break
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = true
        break
      case 'Space':
        this.state.jump = true
        this.state.handbrake = true
        // Prevent default spacebar page scrolling
        e.preventDefault()
        break
      case 'KeyF':
        if (!e.repeat && !this.isInteractKeyDown) {
          this.state.interact = true
          this.isInteractKeyDown = true
        }
        break
      case 'ShiftLeft':
      case 'ShiftRight':
        this.state.sprint = true
        break
      case 'KeyG':
        if (!e.repeat && !this.isAttackKeyDown) {
          this.state.attack = true
          this.isAttackKeyDown = true
        }
        break
      case 'KeyB':
        this.state.block = true
        break
      case 'KeyQ':
        if (!e.repeat && !this.isDodgeKeyDown) {
          this.state.dodge = true
          this.isDodgeKeyDown = true
        }
        break
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (this.shortcutsBlocked || isTextEntryActive(e.target)) {
      this.resetHeldKeys()
      return
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = false
        break
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = false
        break
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = false
        break
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = false
        break
      case 'Space':
        this.state.jump = false
        this.state.handbrake = false
        break
      case 'KeyF':
        this.state.interact = false
        this.isInteractKeyDown = false
        break
      case 'ShiftLeft':
      case 'ShiftRight':
        this.state.sprint = false
        break
      case 'KeyG':
        this.state.attack = false
        this.isAttackKeyDown = false
        break
      case 'KeyB':
        this.state.block = false
        break
      case 'KeyQ':
        this.state.dodge = false
        this.isDodgeKeyDown = false
        break
    }
  }

  private onMouseDown(e: MouseEvent): void {
    if (!this.isLocked) return
    if (e.button === 0) {
      this.state.attack = true
    } else if (e.button === 2) {
      this.state.block = true
    }
  }

  private onMouseUp(e: MouseEvent): void {
    if (e.button === 2) {
      this.state.block = false
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.isLocked) {
      this.state.movementX += e.movementX || 0
      this.state.movementY += e.movementY || 0
    }
  }

  private onWheel(e: WheelEvent): void {
    if (this.isLocked) {
      this.state.scrollDelta += e.deltaY
    }
  }

  /**
   * Returns current input snapshot and consumes frame-accumulated deltas
   */
  public consumeInput(): InputState {
    const snapshot: InputState = {
      forward: this.state.forward,
      backward: this.state.backward,
      left: this.state.left,
      right: this.state.right,
      jump: this.state.jump,
      sprint: this.state.sprint,
      interact: this.state.interact,
      handbrake: this.state.handbrake,
      attack: this.state.attack,
      block: this.state.block,
      dodge: this.state.dodge,
      movementX: this.state.movementX,
      movementY: this.state.movementY,
      scrollDelta: this.state.scrollDelta,
    }

    // Single-pulse interact / attack / dodge
    this.state.interact = false
    this.state.attack = false
    this.state.dodge = false

    // Reset accumulated mouse/scroll deltas
    this.state.movementX = 0
    this.state.movementY = 0
    this.state.scrollDelta = 0

    return snapshot
  }

  public setShortcutsBlocked(blocked: boolean): void {
    this.shortcutsBlocked = blocked
    if (blocked) {
      this.resetHeldKeys()
    }
  }

  public getIsLocked(): boolean {
    return this.isLocked
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.boundOnKeyDown)
      window.removeEventListener('keyup', this.boundOnKeyUp)
      window.removeEventListener('mousemove', this.boundOnMouseMove)
      window.removeEventListener('mousedown', this.boundOnMouseDown)
      window.removeEventListener('mouseup', this.boundOnMouseUp)
      window.removeEventListener('wheel', this.boundOnWheel)
      window.removeEventListener('blur', this.boundOnBlur)
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundOnVisibilityChange)
      document.removeEventListener('pointerlockchange', this.boundOnPointerLockChange)
      document.removeEventListener('pointerlockerror', this.boundOnPointerLockError)
    }
    this.domElement.removeEventListener?.('click', this.boundOnClick)

    if (this.isLocked) {
      this.exitPointerLock()
    }
  }
}

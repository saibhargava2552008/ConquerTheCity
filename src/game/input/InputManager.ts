import type { InputState } from '../core/Types'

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
    movementX: 0,
    movementY: 0,
    scrollDelta: 0,
  }

  private isLocked = false
  private onLockStateChange?: (locked: boolean) => void
  private isInteractKeyDown = false

  private boundOnKeyDown: (e: KeyboardEvent) => void
  private boundOnKeyUp: (e: KeyboardEvent) => void
  private boundOnMouseMove: (e: MouseEvent) => void
  private boundOnWheel: (e: WheelEvent) => void
  private boundOnPointerLockChange: () => void
  private boundOnPointerLockError: (e: Event) => void
  private boundOnClick: () => void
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
    this.boundOnBlur = this.onBlur.bind(this)
    this.boundOnVisibilityChange = this.onVisibilityChange.bind(this)

    this.attachListeners()
  }

  private attachListeners(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.boundOnKeyDown)
      window.addEventListener('keyup', this.boundOnKeyUp)
      window.addEventListener('mousemove', this.boundOnMouseMove)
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
    this.isInteractKeyDown = false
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

  public requestPointerLock(): void {
    try {
      this.domElement.requestPointerLock()
    } catch (err) {
      console.warn('Pointer lock request failed:', err)
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock()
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
    this.isLocked = false
    this.resetHeldKeys()
    this.onLockStateChange?.(false)
  }

  private onKeyDown(e: KeyboardEvent): void {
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
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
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
      movementX: this.state.movementX,
      movementY: this.state.movementY,
      scrollDelta: this.state.scrollDelta,
    }

    // Single-pulse interact: consume interact keypress so it triggers once per press
    this.state.interact = false

    // Reset accumulated mouse/scroll deltas
    this.state.movementX = 0
    this.state.movementY = 0
    this.state.scrollDelta = 0

    return snapshot
  }

  public getIsLocked(): boolean {
    return this.isLocked
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.boundOnKeyDown)
      window.removeEventListener('keyup', this.boundOnKeyUp)
      window.removeEventListener('mousemove', this.boundOnMouseMove)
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

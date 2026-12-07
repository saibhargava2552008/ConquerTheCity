import React, { useRef, useState } from 'react'
import type { InputManager } from '../game/input/InputManager'

interface TouchControlsProps {
  visible: boolean
  inputManager: InputManager | null
  hasInteractPrompt?: boolean
  onPause: () => void
  onInteractGesture?: () => void
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  visible,
  inputManager,
  hasInteractPrompt,
  onPause,
  onInteractGesture,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 })
  const joystickPointerIdRef = useRef<number | null>(null)
  const joystickCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const cameraPointerIdRef = useRef<number | null>(null)
  const cameraLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  if (!visible || !inputManager) return null

  const maxRadius = 40

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joystickCenterRef.current.x
    const dy = clientY - joystickCenterRef.current.y
    const dist = Math.hypot(dx, dy)
    const clamped = Math.min(dist, maxRadius)
    const angle = Math.atan2(dy, dx)
    const ox = dist > 0 ? Math.cos(angle) * clamped : 0
    const oy = dist > 0 ? Math.sin(angle) * clamped : 0
    setKnobOffset({ x: ox, y: oy })

    const nx = ox / maxRadius
    const ny = oy / maxRadius
    const mag = Math.hypot(nx, ny)
    inputManager.setTouchMove(ny < -0.25, ny > 0.25, nx < -0.25, nx > 0.25, mag > 0.82)
  }

  const resetJoystick = () => {
    joystickPointerIdRef.current = null
    setKnobOffset({ x: 0, y: 0 })
    inputManager.setTouchMove(false, false, false, false, false)
  }

  return (
    <div className="touch-controls-root" data-testid="touch-controls">
      {/* Right-side invisible camera orbit drag area */}
      <div
        className="touch-camera-zone"
        onPointerDown={e => {
          if (cameraPointerIdRef.current !== null) return
          cameraPointerIdRef.current = e.pointerId
          cameraLastRef.current = { x: e.clientX, y: e.clientY }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e => {
          if (cameraPointerIdRef.current !== e.pointerId) return
          const dx = e.clientX - cameraLastRef.current.x
          const dy = e.clientY - cameraLastRef.current.y
          cameraLastRef.current = { x: e.clientX, y: e.clientY }
          inputManager.addTouchCameraDelta(dx * 1.45, dy * 1.2)
        }}
        onPointerUp={e => {
          if (cameraPointerIdRef.current === e.pointerId) {
            cameraPointerIdRef.current = null
          }
        }}
        onPointerCancel={e => {
          if (cameraPointerIdRef.current === e.pointerId) {
            cameraPointerIdRef.current = null
          }
        }}
      />

      {/* Pause button for touch devices */}
      <button
        type="button"
        className="touch-pause-btn"
        aria-label="Pause Game"
        onClick={onPause}
      >
        ❚❚ Pause
      </button>

      {/* Left virtual movement joystick */}
      <div
        className="touch-joystick-base"
        onPointerDown={e => {
          if (joystickPointerIdRef.current !== null) return
          joystickPointerIdRef.current = e.pointerId
          const rect = e.currentTarget.getBoundingClientRect()
          joystickCenterRef.current = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          }
          e.currentTarget.setPointerCapture(e.pointerId)
          updateJoystick(e.clientX, e.clientY)
        }}
        onPointerMove={e => {
          if (joystickPointerIdRef.current !== e.pointerId) return
          updateJoystick(e.clientX, e.clientY)
        }}
        onPointerUp={e => {
          if (joystickPointerIdRef.current === e.pointerId) {
            resetJoystick()
          }
        }}
        onPointerCancel={e => {
          if (joystickPointerIdRef.current === e.pointerId) {
            resetJoystick()
          }
        }}
      >
        <div
          className="touch-joystick-knob"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Right action buttons */}
      <div className="touch-actions-pad">
        <button
          type="button"
          className={`touch-action-btn ${hasInteractPrompt ? 'touch-action-highlight' : ''}`}
          onPointerDown={e => {
            e.preventDefault()
            inputManager.setTouchAction('interact', true)
            onInteractGesture?.()
          }}
          onPointerUp={() => inputManager.setTouchAction('interact', false)}
          onPointerCancel={() => inputManager.setTouchAction('interact', false)}
        >
          Use
        </button>
        <button
          type="button"
          className="touch-action-btn"
          onPointerDown={e => {
            e.preventDefault()
            inputManager.setTouchAction('jump', true)
          }}
          onPointerUp={() => inputManager.setTouchAction('jump', false)}
          onPointerCancel={() => inputManager.setTouchAction('jump', false)}
        >
          Jump
        </button>
        <button
          type="button"
          className="touch-action-btn touch-action-attack"
          onPointerDown={e => {
            e.preventDefault()
            inputManager.setTouchAction('attack', true)
          }}
          onPointerUp={() => inputManager.setTouchAction('attack', false)}
          onPointerCancel={() => inputManager.setTouchAction('attack', false)}
        >
          Hit
        </button>
        <button
          type="button"
          className="touch-action-btn"
          onPointerDown={e => {
            e.preventDefault()
            inputManager.setTouchAction('dodge', true)
          }}
          onPointerUp={() => inputManager.setTouchAction('dodge', false)}
          onPointerCancel={() => inputManager.setTouchAction('dodge', false)}
        >
          Dodge
        </button>
        <button
          type="button"
          className="touch-action-btn"
          onPointerDown={e => {
            e.preventDefault()
            inputManager.setTouchAction('block', true)
          }}
          onPointerUp={() => inputManager.setTouchAction('block', false)}
          onPointerCancel={() => inputManager.setTouchAction('block', false)}
        >
          Block
        </button>
      </div>
    </div>
  )
}

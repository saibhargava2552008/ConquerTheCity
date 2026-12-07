import React from 'react'

export const RotateDeviceOverlay: React.FC = () => {
  return (
    <div
      data-testid="rotate-device-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 95,
        background: 'rgba(7, 11, 20, 0.96)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        textAlign: 'center',
        color: '#f8fafc',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        pointerEvents: 'auto',
      }}
    >
      {/* Rotating Phone Illustration */}
      <div
        aria-hidden="true"
        style={{
          width: '92px',
          height: '92px',
          borderRadius: '20px',
          background: 'rgba(0, 245, 212, 0.1)',
          border: '1px solid rgba(0, 245, 212, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '20px',
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
        }}
      >
        <svg width="54" height="54" viewBox="0 0 64 64" fill="none">
          <rect
            x="18"
            y="10"
            width="28"
            height="44"
            rx="5"
            stroke="#00f5d4"
            strokeWidth="3"
            transform="rotate(-18 32 32)"
          />
          <circle cx="35" cy="46" r="2" fill="#ffd166" transform="rotate(-18 32 32)" />
          <path
            d="M49 20C53 25 54 32 51 39"
            stroke="#ffd166"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M47 36L51 40L56 36"
            stroke="#ffd166"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div
        style={{
          fontSize: '11px',
          fontWeight: 800,
          letterSpacing: '1.8px',
          color: '#00f5d4',
          marginBottom: '8px',
          textTransform: 'uppercase',
        }}
      >
        CONQUER THE CITY
      </div>

      <h2 style={{ margin: '0 0 10px', fontSize: '24px', fontWeight: 800, color: '#ffffff' }}>
        Rotate Your Phone
      </h2>

      <p
        style={{
          margin: '0 0 14px',
          maxWidth: '300px',
          fontSize: '15px',
          lineHeight: 1.5,
          color: '#cbd5e1',
        }}
      >
        Rotate your device to landscape to play Conquer The City.
      </p>

      <div
        style={{
          fontSize: '12px',
          color: '#94a3b8',
          padding: '8px 14px',
          borderRadius: '999px',
          background: 'rgba(255, 255, 255, 0.05)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
        }}
      >
        Full-screen 16:9 gameplay starts automatically in landscape
      </div>
    </div>
  )
}

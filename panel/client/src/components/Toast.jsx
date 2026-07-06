import React from 'react';

export default function Toast({ message, type = 'success' }) {
  const colors = { success: 'var(--success)', error: 'var(--danger)', info: 'var(--accent)' };
  const icons  = { success: '✓', error: '✕', info: 'ℹ' };

  return (
    <div style={{
      background: 'var(--surface)',
      border: `1px solid ${colors[type] ?? colors.success}`,
      borderLeft: `4px solid ${colors[type] ?? colors.success}`,
      borderRadius: 6,
      padding: '10px 16px',
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      minWidth: 240,
      maxWidth: 360,
      boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
      animation: 'slideIn 0.2s ease',
    }}>
      <span style={{ color: colors[type], fontWeight: 700 }}>{icons[type]}</span>
      <span>{message}</span>
      <style>{`@keyframes slideIn { from { transform: translateX(100%); opacity:0 } to { transform: translateX(0); opacity:1 } }`}</style>
    </div>
  );
}

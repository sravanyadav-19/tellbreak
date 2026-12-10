import React from 'react';
import { orderedLockStates } from '../lockState.js';

export default function LockTrack({ locks = [], label = 'Lock states' }) {
  return <section className="lock-track" aria-label={label}>{orderedLockStates(locks).map(({ lock, status }, index) => {
    const isOpen = status === 'open';
    return <div className={`lock-card ${isOpen ? 'opened' : ''}`} key={lock}>
      <div className="lock-no">0{index + 1} / {lock}</div>
      <div className="lock-icon">{isOpen ? '✓' : '▣'}</div>
      <strong>{isOpen ? 'OPENED' : 'SEALED'}</strong>
    </div>;
  })}</section>;
}

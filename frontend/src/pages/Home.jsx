import React from 'react';

export default function Home({ name, setName, createRoom, actionBusy, joinCode, setJoinCode, joinRoom, botCount, setBotCount }) {
  return (
    <main className="hero-wrap">
      <div className="hero-copy"><div className="eyebrow"><span className="pulse"></span> FOUR LOCKS. TWELVE NUMBERS. ONE TRAITOR.</div><h1>Trust is the<br/><em>weakest link.</em></h1><p className="hero-intro">Work the clues. Trade what you know. Find the genuine keys before the alarm hits three — and figure out who is trying to stop you.</p><div className="hero-meta"><span>02—06 OPERATIVES</span><i></i><span>30 SEC TALK PHASE</span><i></i><span>TEXT ONLY</span></div></div>
      <section className="launch-card"><div className="card-kicker">SECURE ACCESS <span>●</span></div><label>OPERATIVE CALLSIGN</label><input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" maxLength={20}/><button className="primary-btn" disabled={actionBusy} onClick={createRoom}>CREATE A ROOM <span>↗</span></button><div className="divider"><span>OR JOIN A TEAM</span></div><div className="join-row"><input value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="ROOM CODE" maxLength={5}/><button className="secondary-btn" disabled={actionBusy} onClick={joinRoom}>JOIN</button></div><label className="bot-label">COOPERATIVE PRACTICE</label><select className="bot-select" value={botCount} onChange={e => setBotCount(Number(e.target.value))}><option value="0">Human lobby</option><option value="1">1 helper bot (tutorial)</option><option value="2">2 helper bots (tutorial)</option></select><div className="fine-print">2–3 players: cooperative · 4–6 players: one hidden Mole</div></section>
      <div className="hero-locks"><span>SECURITY GRID</span><div>{['A','B','C','D'].map((l,i)=><div className="grid-lock" key={l}><b>0{i+1}</b><strong>{l}</strong><small>LOCK</small></div>)}</div></div>
    </main>
  );
}

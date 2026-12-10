import React from 'react';

const modes = [
  { players: '2–3', mode: 'Cooperative', mole: 'No Mole' },
  { players: '4–6', mode: 'Hidden-role', mole: 'One human Mole' }
];

export default function HowToPlay({ onBack }) {
  return <main className="howto-wrap">
    <div className="eyebrow">FIELD MANUAL / FIRST BRIEFING</div>
    <h1>How to play <em>TELLBREAK</em></h1>
    <p className="howto-lede">Work together to crack four locks. Share what you know—but in a larger crew, someone may be working against you.</p>

    <section className="howto-section panel">
      <div className="panel-head"><span>THE OBJECTIVE</span><span>FOUR LOCKS · SIX ROUNDS</span></div>
      <p>Discover the genuine number for each of Locks A, B, C and D, then open all four before the alarm reaches 3 or the sixth round ends.</p>
    </section>

    <section className="howto-section panel">
      <div className="panel-head"><span>CHOOSE YOUR CREW SIZE</span><span>2–6 PLAYERS</span></div>
      <div className="howto-mode-grid">{modes.map(item => <article className="howto-mode" key={item.players}><b>{item.players} PLAYERS</b><strong>{item.mode}</strong><span>{item.mole}</span></article>)}</div>
      <p>At 2–3 players everyone is Crew. At 4–6 players, exactly one human is secretly the Mole.</p>
    </section>

    <section className="howto-section panel">
      <div className="panel-head"><span>NUMBERS & CLUES</span><span>PRIVATE + PUBLIC</span></div>
      <ul>
        <li>Each player receives six different numbers from 1 to 12. The same number can appear in more than one player's hand.</li>
        <li>Exactly four numbers are genuine lock answers; the other eight values are decoys. Every true answer is held by at least one Crew member.</li>
        <li>Your number hand and private clue are visible only to you during the match. Public clues are shared with everyone.</li>
        <li>The Mole receives decoys only. Share clue text and deductions in chat, but the game never shows another player's hand during an active match.</li>
      </ul>
    </section>

    <section className="howto-section panel">
      <div className="panel-head"><span>ROLES</span><span>TRUST IS A RESOURCE</span></div>
      <div className="howto-role-grid">
        <article><h2>THE CREW</h2><p>Compare public and private clues, identify true lock numbers, and open all four locks before the crew runs out of time or alarm tolerance.</p></article>
        <article><h2>THE MOLE</h2><p>Blend in, bluff, and try to steer the crew into wrong attempts. The Mole can Jam once during discussion. A correctly identified Mole becomes an observer but remains on the Mole side for scoring.</p></article>
      </div>
    </section>

    <section className="howto-section panel">
      <div className="panel-head"><span>A ROUND</span><span>30-SECOND PHASES</span></div>
      <ol>
        <li><b>Briefing:</b> review your role, numbers, and private clue.</li>
        <li><b>Talk Phase:</b> discuss clues and plans for 30 seconds.</li>
        <li><b>Secret Choice:</b> each active player secretly attempts one of their numbers on a sealed lock, or passes.</li>
        <li><b>Simultaneous Reveal:</b> actions are revealed together. Correct attempts open locks; each wrong attempt adds one alarm.</li>
        <li><b>Result:</b> review the outcome, then continue to the next round unless the match has ended.</li>
      </ol>
    </section>

    <section className="howto-section panel">
      <div className="panel-head"><span>MOLE TOOLS & VOTING</span><span>ONCE PER MATCH</span></div>
      <ul>
        <li><b>Jam:</b> the Mole may cut up to 10 seconds from Talk Phase once per match. The actor is not publicly identified.</li>
        <li><b>Accusation:</b> the crew has one accusation per match. The accused cannot vote; a strict majority of the other seats must vote Yes. A failed accusation adds one alarm.</li>
      </ul>
    </section>

    <section className="howto-section panel howto-winning">
      <div className="panel-head"><span>HOW TO WIN</span><span>ALARM STARTS AT 0 · LIMIT 3</span></div>
      <p><b>Crew wins</b> by opening all four locks. In Mole mode, the Mole wins if the alarm reaches 3 or six rounds end before all locks are open. If the final lock opens in the same reveal that brings the alarm to 3, Crew wins. In Cooperative mode, reaching the alarm limit or round limit is a crew failure.</p>
    </section>

    <button className="primary-btn howto-back" onClick={onBack}>BACK TO OPERATIONS</button>
  </main>;
}

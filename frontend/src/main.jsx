import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { isLockSelectable } from './lockState.js';
import LockTrack from './components/LockTrack.jsx';
import { apiRequest } from './api/httpClient.js';
import { CONFIG_ERROR } from './api/config.js';
import { createGameSocket, disposeGameSocket } from './api/socket.js';
import { readSavedSession, saveSession, clearSavedSession } from './api/sessionStore.js';
import HowToPlay from './pages/HowToPlay.jsx';
import Home from './pages/Home.jsx';
import Lobby from './pages/Lobby.jsx';
import Game from './pages/Game.jsx';
import './style.css';

function App() {
  const [socket, setSocket] = useState(null), [connected, setConnected] = useState(false);
  const [screen, setScreen] = useState('home'), [howToReturn, setHowToReturn] = useState('home'), [name, setName] = useState(''), [joinCode, setJoinCode] = useState(''), [botCount, setBotCount] = useState(0), [actionBusy, setActionBusy] = useState(false), [backendReady, setBackendReady] = useState(null);
  const [room, setRoom] = useState(null), [sessionToken, setSessionToken] = useState(''), [game, setGame] = useState(null), [history, setHistory] = useState(null), [timer, setTimer] = useState(0);
  const [chatText, setChatText] = useState(''), [error, setError] = useState(''), [toast, setToast] = useState('');
  const [lockChoice, setLockChoice] = useState('A'), [numberChoice, setNumberChoice] = useState(''), [accusation, setAccusation] = useState(null), [voteSent, setVoteSent] = useState(false), [myId, setMyId] = useState(null);

  useEffect(() => {
    let active = true;
    apiRequest('/health').then(() => { if (active) setBackendReady(true); }).catch(error => {
      if (active) { setBackendReady(false); if (error.code === 'configuration_error') setError(error.message); }
    });
    const s = createGameSocket();
    if (!s) { setError(CONFIG_ERROR || 'Socket configuration is unavailable.'); return () => { active = false; }; }
    setSocket(s);
    s.on('connect', async () => {
      if (!active) return;
      setConnected(true); setError('');
      const saved = readSavedSession();
      if (!saved?.code || !saved?.token || !saved?.name) return;
      try {
        const state = await apiRequest(`/api/rooms/${encodeURIComponent(saved.code)}/state`, { token: saved.token });
        if (!active) return;
        setRoom(state.room); setMyId(saved.playerId || null); setSessionToken(saved.token);
        if (state.game) { setGame(state.game); setScreen('game'); }
        else if (state.history) { setHistory(state.history); setScreen('history'); }
        else setScreen('lobby');
      } catch (restoreError) {
        if ([401, 404].includes(restoreError.status)) {
          clearSavedSession(); setScreen('home'); setError('Your saved room session has expired. Join or create a room again.'); return;
        }
        setError('Could not restore room state yet. Reconnecting to the game session…');
      }
      s.emit('room:join', { code: saved.code, name: saved.name, sessionToken: saved.token });
    });
    s.on('disconnect', () => { if (active) setConnected(false); });
    s.on('connect_error', () => { if (active) { setConnected(false); setError('Cannot reach the game server. Reconnecting…'); } });
    s.on('server:error', payload => { setError(payload?.message || 'The server rejected that request.'); setTimeout(() => setError(''), 5000); });
    s.on('room:session', data => {
      const prev = readSavedSession();
      setMyId(data.playerId); setSessionToken(data.sessionToken || ''); if (data.name) setName(data.name); if (data.code) setJoinCode(data.code);
      saveSession({ code: data.code || prev?.code, name: data.name || prev?.name || '', token: data.sessionToken, playerId: data.playerId });
    });
    s.on('room:updated', data => { setRoom(data); if (data.started) setScreen(old => old === 'lobby' ? 'game' : old); else if (data.players?.length) setScreen(old => old === 'home' ? 'lobby' : old); });
    s.on('game:started', () => { setScreen('game'); setHistory(null); });
    s.on('game:briefing', data => { setGame(data); setScreen('game'); setVoteSent(Boolean(data.you?.voteSubmitted)); setAccusation(data.activeAccusation || null); });
    s.on('game:phaseChanged', data => setGame(old => old ? { ...old, phase: data.phase, round: data.round ?? old.round } : { phase: data.phase, round: data.round }));
    s.on('game:timerUpdated', data => setTimer(data.secondsRemaining ?? 0));
    s.on('chat:message', message => setGame(old => old ? { ...old, chat: [...(old.chat || []), message].slice(-100) } : old));
    s.on('mole:jammed', data => { setToast(`JAM — ${data.secondsRemaining}s remain`); setTimeout(() => setToast(''), 2600); });
    s.on('mole:accusationStarted', data => { setAccusation(data); setVoteSent(false); });
    s.on('mole:accusationResult', data => { setAccusation(null); setVoteSent(false); setToast(data.correct ? 'Mole identified. Their actions are disabled.' : 'Accusation failed. Alarm increased.'); setTimeout(() => setToast(''), 3500); });
    s.on('game:roundResult', data => setGame(old => old ? { ...old, result: data, alarm: data.alarm, locks: data.locks } : old));
    s.on('game:alarmUpdated', data => setGame(old => old ? { ...old, alarm: data.alarm } : old));
    s.on('game:ended', data => { setGame(old => old ? { ...old, ended: data } : old); setScreen('history'); });
    s.on('game:history', data => { setHistory(data); setScreen('history'); });
    s.on('game:actionSubmitted', data => {
      if (data?.accepted === false && data?.retryable) {
        setGame(old => old ? { ...old, locks: data.locks || old.locks } : old);
        setToast('That lock is already open. Choose another; your action is still available.'); setTimeout(() => setToast(''), 3000); return;
      }
      if (data?.type === 'attempt' || data?.type === 'pass') setGame(old => old ? { ...old, you: { ...old.you, actionSubmitted: true } } : old);
      setToast('Submission received privately.'); setTimeout(() => setToast(''), 1600);
    });
    s.connect();
    return () => { active = false; disposeGameSocket(s); };
  }, []);

  const isHost = room?.hostId === myId;
  useEffect(() => {
    const locks = game?.locks || [];
    const selected = locks.find(lock => lock.lock === lockChoice);
    if (selected?.status === 'open') {
      const next = locks.find(lock => lock.status !== 'open');
      if (next) setLockChoice(next.lock);
    }
  }, [game?.locks, lockChoice]);
  function openHowToPlay() { setHowToReturn(screen); setScreen('how-to-play'); }
  function goHome() {
    if (room?.started) return;
    if (room) { socket?.emit('room:leave', {}); setRoom(null); setMyId(null); setSessionToken(''); clearSavedSession(); }
    setScreen('home');
  }
  async function createRoom() {
    setError(''); if (!name.trim()) return setError('Enter a display name first.');
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const result = await apiRequest('/api/rooms', { method: 'POST', body: { name, bots: botCount, tutorial: botCount > 0 } });
      setSessionToken(result.session.token); if (!saveSession(result.session)) setToast('Session could not be saved in this browser; keep this tab open.'); setMyId(result.session.playerId); setRoom(result.room); setScreen('lobby');
      socket?.emit('room:join', { code: result.session.code, name: result.session.name, sessionToken: result.session.token });
    } catch (requestError) { setError(requestError.message); }
    finally { setActionBusy(false); }
  }
  async function joinRoom() {
    setError(''); if (!name.trim() || joinCode.trim().length < 4) return setError('Enter your name and a room code.');
    if (actionBusy) return;
    setActionBusy(true);
    const saved = readSavedSession(); const code = joinCode.trim().toUpperCase();
    try {
      const result = await apiRequest(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: 'POST', body: { name, ...(saved?.code === code && saved?.token ? { sessionToken: saved.token } : {}) }
      });
      setSessionToken(result.session.token); if (!saveSession(result.session)) setToast('Session could not be saved in this browser; keep this tab open.'); setMyId(result.session.playerId); setRoom(result.room); setScreen(result.room.started ? 'game' : 'lobby');
      socket?.emit('room:join', { code: result.session.code, name: result.session.name, sessionToken: result.session.token });
    } catch (requestError) { setError(requestError.message); }
    finally { setActionBusy(false); }
  }
  async function startGame() {
    const token = sessionToken || readSavedSession()?.token; if (!room || !token) return setError('Your room session is missing. Rejoin the room.');
    try { await apiRequest(`/api/rooms/${encodeURIComponent(room.code)}/start`, { method: 'POST', token, body: {} }); }
    catch (requestError) { setError(requestError.message); }
  }
  async function toggleReady() {
    const token = sessionToken || readSavedSession()?.token; if (!room || !token) return setError('Your room session is missing. Rejoin the room.');
    const self = room.players.find(player => player.id === myId); if (!self) return;
    try { await apiRequest(`/api/rooms/${encodeURIComponent(room.code)}/ready`, { method: 'POST', token, body: { ready: !self.ready } }); }
    catch (requestError) { setError(requestError.message); }
  }
  async function copyRoomCode() {
    const code = room?.code;
    if (!code) return;
    try {
      let copied = false;
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        try { await navigator.clipboard.writeText(code); copied = true; } catch { /* try legacy clipboard below */ }
      }
      if (!copied) {
        const input = document.createElement('textarea'); input.value = code; input.setAttribute('readonly', '');
        input.style.position = 'fixed'; input.style.opacity = '0'; document.body.appendChild(input); input.select();
        copied = document.execCommand('copy'); input.remove();
      }
      if (!copied) throw new Error('Clipboard unavailable');
      setToast('Room code copied.'); setTimeout(() => setToast(''), 2200);
    } catch { setError('Could not copy automatically. Select and copy the room code shown above.'); }
  }
  function submit(type) { if (type === 'pass') socket.emit('game:submitAction', { type: 'pass' }); else socket.emit('game:submitAction', { type: 'attempt', lock: lockChoice, number: Number(numberChoice) }); }
  function sendChat(e) { e.preventDefault(); if (chatText.trim()) { socket.emit('chat:send', { text: chatText }); setChatText(''); } }
  function sendAccusation(e) { e.preventDefault(); const target = e.currentTarget.elements.target.value; if (target) socket.emit('mole:accuse', { playerId: target }); }

  return <div className="app-shell">
    <header className="topbar"><a className="brand" onClick={goHome}><span className="brand-mark">T</span><span>TELLBREAK<span className="brand-sub">COVERT LOCKDOWN</span></span></a><div className="top-status">{screen !== 'how-to-play' && <button className="howto-nav" onClick={openHowToPlay}>HOW TO PLAY</button>}<span className={`status-dot ${connected && backendReady !== false ? 'online' : ''}`}></span>{connected && backendReady !== false ? 'SYSTEM ONLINE' : backendReady === false ? 'SERVER OFFLINE' : 'CONNECTING'}<span className="top-sep">/</span>V1.1</div></header>
    {error && <div className="notice error">{error}<button onClick={() => setError('')}>×</button></div>}
    {toast && <div className="toast">{toast}</div>}
    {screen === 'home' && <Home name={name} setName={setName} createRoom={createRoom} actionBusy={actionBusy} joinCode={joinCode} setJoinCode={setJoinCode} joinRoom={joinRoom} botCount={botCount} setBotCount={setBotCount} />}
    {screen === 'how-to-play' && <HowToPlay onBack={() => setScreen(howToReturn)} />}
    {screen === 'lobby' && room && <Lobby room={room} isHost={isHost} copyRoomCode={copyRoomCode} startGame={startGame} toggleReady={toggleReady} myId={myId} />}
    {screen === 'game' && game && <Game game={game} room={room} timer={timer} lockChoice={lockChoice} setLockChoice={setLockChoice} numberChoice={numberChoice} setNumberChoice={setNumberChoice} submit={submit} sendChat={sendChat} chatText={chatText} setChatText={setChatText} sendAccusation={sendAccusation} accusation={accusation} voteSent={voteSent} setVoteSent={setVoteSent} socket={socket} />}
    {screen === 'history' && <main className="history-wrap"><div className="eyebrow">OPERATION COMPLETE</div><h1>Match debrief.</h1>{history?<><div className={`winner-banner ${history.winner==='Crew'?'crew-win':'mole-win'}`}><small>WINNING SIDE</small><strong>{history.winner==='Crew'?'THE CREW':history.winner==='Mole'?'THE MOLE':'NO SIDE'}</strong><span>Round {history.round} · Alarm {history.alarm}/3</span></div>{history.locks?.length>0&&<LockTrack locks={history.locks} label="Final lock states" />}<div className="history-grid"><section className="panel"><div className="panel-head"><span>TRUE LOCK ASSIGNMENTS</span><span>REVEALED</span></div>{Object.entries(history.solution||{}).map(([lock,n])=><div className="history-row" key={lock}><b>LOCK {lock}</b><strong>{n}</strong></div>)}</section><section className="panel"><div className="panel-head"><span>ROLES & HANDS</span><span>REVEALED</span></div>{Object.entries(history.roles||{}).map(([id,role])=><div className="history-player" key={id}><b>{room?.players?.find(p=>p.id===id)?.name||'Operative'}</b><span>{role}</span><small>Numbers: {(history.hands?.[id]||[]).join(' · ')}</small></div>)}</section><section className="panel"><div className="panel-head"><span>PUBLIC CLUES</span><span>SHARED</span></div>{(history.publicClues||[]).map((clue,i)=><div className="clue-line" key={`public-${i}`}><span>{String(i+1).padStart(2,'0')}</span>{clue.text}</div>)}</section><section className="panel"><div className="panel-head"><span>PRIVATE CLUES</span><span>REVEALED</span></div>{Object.entries(history.privateClues||{}).map(([id,clue])=><div className="history-player" key={id}><b>{room?.players?.find(p=>p.id===id)?.name||'Operative'}</b><small>{clue?.text||'No private clue recorded'}</small></div>)}</section><section className="panel full-history"><div className="panel-head"><span>ROUND-BY-ROUND ACTIONS</span><span>FULL HISTORY</span></div>{(history.rounds||[]).map(r=><div className="history-round" key={r.round}><b>ROUND {r.round}</b><span>Opened {r.openedNow.join(', ')||'—'} · {r.errors} errors</span>{r.actions.map((a,i)=><small key={i}>{a.name}: {a.action.type==='attempt'?`Lock ${a.action.lock} with ${a.action.number}`:'Pass'}</small>)}</div>)}</section></div></>:<div className="panel waiting-history">Match history is loading…</div>}{room && <section className="panel rematch-panel"><div className="panel-head"><span>REMATCH WITH THIS CREW</span><span>{room.players.filter(p=>p.ready).length}/{room.players.length} READY</span></div><p className="muted">Everyone opts in before the host starts a fresh match. The room code and crew stay the same.</p><button className="ready-btn" onClick={toggleReady}>{room.players.find(p=>p.id===myId)?.ready?'CANCEL REMATCH READY':'READY FOR REMATCH'}</button>{isHost&&<button className="primary-btn" disabled={room.players.length<2||room.players.some(p=>!p.ready)||room.players.some(p=>p.bot)&&room.players.length>3} onClick={startGame}>START REMATCH <span>↗</span></button>}</section>}<button className="primary-btn back-home" onClick={()=>{socket?.emit('room:leave',{});setRoom(null);setGame(null);setHistory(null);setMyId(null);setSessionToken('');setScreen('home');clearSavedSession()}}>RETURN TO OPERATIONS</button></main>}
    <footer><span>TELLBREAK / V1.1</span><span>SERVER-AUTHORITATIVE · HIDDEN INFORMATION PROTECTED</span></footer>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);

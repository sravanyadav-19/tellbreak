import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../gameEngine.js';
import { AccusationManager } from '../accusationManager.js';
import { MoleManager } from '../moleManager.js';
import { RoomManager } from '../roomManager.js';
import { clueIsTrue } from '../clueValidator.js';

function seeded(seed=55) { let x=seed>>>0; return ()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296}; }
function engine(ids=['a','b'], moleId=null) { return new GameEngine({playerIds:ids,names:Object.fromEntries(ids.map((x,i)=>[x,`Player ${i+1}`])),moleId,random:seeded(22)}); }
function fixed(g, hands, solution) { g.distribution.hands=hands; g.solution=Object.freeze({...solution}); g.phase='Secret Choice'; g.actionDeadline=Date.now()+60_000; }

test('engine clues, lock resolution, and revealed history share one truthful solution', () => {
  for (let n=2;n<=6;n++) for(let seed=1;seed<=3;seed++) {
    const ids=Array.from({length:n},(_,i)=>`x${i}`), moleId=n>=4?ids[(seed+1)%n]:null;
    const g=new GameEngine({playerIds:ids,moleId,random:seeded(seed*73+n)});
    assert.strictEqual(g.solution,g.puzzle.solution);
    assert.deepEqual(g.finalHistory().solution,g.solution);
    for(const clue of [...g.puzzle.publicClues,...Object.values(g.puzzle.privateByPlayer)]) assert.ok(clueIsTrue(clue,g.solution));
    const keyValues=Object.values(g.solution);
    assert.equal(new Set(keyValues).size,4);
    for(const id of ids) { assert.equal(g.distribution.hands[id].length,6); assert.equal(new Set(g.distribution.hands[id]).size,6); }
    for(const value of keyValues) {
      assert.ok(ids.filter(id=>id!==moleId).some(id=>g.distribution.hands[id].includes(value)));
      assert.equal(g.distribution.classifications[value],'key');
    }
    if(moleId) assert.ok(g.distribution.hands[moleId].every(value=>g.distribution.classifications[value]==='decoy'));
  }
});

test('complete cooperative match opens four locks across rounds and only then exposes full history', () => {
  const g=engine(); fixed(g,{a:[1,2,3,4,5,6],b:[7,8,9,10,11,12]},{A:1,B:7,C:2,D:8});
  g.phase='Briefing'; g.beginTalk(); assert.equal(g.phase,'Talk Phase'); g.talkExpired();
  assert.equal(g.phase,'Secret Choice');
  g.submitAction('a',{type:'attempt',lock:'A',number:1});
  const first=g.submitAction('b',{type:'attempt',lock:'B',number:7});
  assert.equal(first.terminal,null); assert.equal(g.openLocks.size,2); assert.equal(g.stateFor('a').solution,undefined);
  g.nextRound(); g.beginTalk(); g.talkExpired();
  g.submitAction('a',{type:'attempt',lock:'C',number:2});
  const final=g.submitAction('b',{type:'attempt',lock:'D',number:8});
  assert.equal(final.terminal.winner,'Crew'); assert.equal(final.terminal.solution.A,1); assert.equal(final.terminal.round,2);
});

test('last-solved Lock A is open in reveal, terminal history and final client state', () => {
  const g=engine();
  fixed(g,{a:[8,1,4,6,7,9],b:[3,5,2,10,11,12]},{A:8,B:3,C:5,D:2});
  g.openLocks=new Set(['B','C','D']);
  g.submitAction('a',{type:'attempt',lock:'A',number:8});
  const final=g.submitAction('b',{type:'pass'});
  assert.equal(final.terminal.winner,'Crew');
  assert.deepEqual(final.result.locks.map(l=>[l.lock,l.status]),[['A','open'],['B','open'],['C','open'],['D','open']]);
  assert.deepEqual(final.terminal.locks,final.result.locks);
  assert.deepEqual(g.publicState().locks,final.result.locks);
});

test('simultaneous failures each raise alarm, duplicate player action and forged ownership are rejected', () => {
  const g=engine(); fixed(g,{a:[1,2,3,4,5,6],b:[7,8,9,10,11,12]},{A:1,B:2,C:3,D:4});
  assert.throws(()=>g.submitAction('a',{type:'attempt',lock:'A',number:7}),/not in your hand/i);
  assert.throws(()=>g.submitAction('a',{type:'attempt',lock:'Z',number:1}),/invalid lock/i);
  assert.deepEqual(g.submitAction('a',{type:'attempt',lock:'A',number:5}),{submitted:true,count:1,required:2});
  assert.throws(()=>g.submitAction('a',{type:'pass'}),/already submitted/i);
  const result=g.submitAction('b',{type:'attempt',lock:'A',number:7});
  assert.equal(result.result.errors,2); assert.equal(result.result.alarm,2); assert.equal(result.terminal,null);
  assert.equal(g.openLocks.size,0);
});

test('missed submissions become passes; correct target opens once and opened locks reject later attempts', () => {
  const g=engine(); fixed(g,{a:[1,2,3,4,5,6],b:[7,8,9,10,11,12]},{A:1,B:2,C:3,D:4});
  g.submitAction('a',{type:'attempt',lock:'A',number:1});
  const result=g.resolveDeadline();
  assert.deepEqual(result.result.openedNow,['A']); assert.equal(result.result.errors,0);
  assert.equal(g.openLocks.size,1); assert.equal(result.result.alarm,0);
  g.nextRound(); g.phase='Secret Choice';
  const stale = g.submitAction('a',{type:'attempt',lock:'A',number:1});
  assert.deepEqual(stale,{ignored:true,retryable:true,reason:'lock-open',submitted:false});
  assert.equal(g.actions.has('a'),false);
  assert.deepEqual(g.submitAction('a',{type:'attempt',lock:'B',number:2}),{submitted:true,count:1,required:2});
  assert.equal(g.actions.get('a').lock,'B');
});

test('alarm loss and six-round expiration are enforced', () => {
  const g=engine(); fixed(g,{a:[1,2,3,4,5,6],b:[7,8,9,10,11,12]},{A:1,B:2,C:3,D:4});
  g.alarm=1;
  g.submitAction('a',{type:'attempt',lock:'A',number:5});
  const end=g.submitAction('b',{type:'attempt',lock:'B',number:8});
  assert.equal(end.terminal.winner,'Crew failed'); assert.equal(end.terminal.alarm,3);
  const g2=engine(); fixed(g2,{a:[1,2,3,4,5,6],b:[7,8,9,10,11,12]},{A:1,B:2,C:3,D:4});
  g2.round=6; g2.submitAction('a',{type:'pass'}); const r=g2.submitAction('b',{type:'pass'});
  assert.equal(r.terminal.winner,'Crew failed'); assert.equal(r.terminal.round,6);
});

test('all-locks-open in the same reveal beats alarm reaching three', () => {
  const ids=['p0','p1','p2','p3','p4','p5']; const g=engine(ids,'p5');
  fixed(g,{p0:[1,2],p1:[3,4],p2:[5,6],p3:[7,8],p4:[9,10],p5:[11,12]},{A:1,B:3,C:5,D:7});
  g.alarm=1;
  g.submitAction('p0',{type:'attempt',lock:'A',number:1});
  g.submitAction('p1',{type:'attempt',lock:'B',number:3});
  g.submitAction('p2',{type:'attempt',lock:'C',number:5});
  g.submitAction('p3',{type:'attempt',lock:'D',number:7});
  g.submitAction('p4',{type:'attempt',lock:'A',number:9});
  const result=g.submitAction('p5',{type:'attempt',lock:'B',number:11});
  assert.equal(result.result.alarm,3); assert.equal(result.result.openedNow.length,4); assert.equal(result.terminal.winner,'Crew');
});

test('state filtering omits solution, all hands, private clues, and roles of other seats', () => {
  const g=engine(['a','b','c','d'],'d'); const view=g.stateFor('a');
  assert.ok(view.you.numbers.length); assert.ok(view.you.privateClue);
  assert.equal(view.solution,undefined); assert.equal(view.distributions,undefined);
  assert.equal(JSON.stringify(view).includes('privateByPlayer'),false);
  for(const p of view.players) { assert.equal(p.role,undefined); assert.equal(p.numbers,undefined); assert.equal(p.privateClue,undefined); }
  assert.equal(g.publicState().solution,undefined);
});

test('Jam is talk-only, one-use, cuts at most ten seconds and reveals no actor', () => {
  const m=new MoleManager('m');
  assert.throws(()=>m.jam('m','Briefing',30));
  assert.equal(m.jam('m','Talk Phase',30),20);
  assert.throws(()=>m.jam('m','Talk Phase',5));
});

test('correct accusation disables Mole, and uncast votes default to no when Talk Phase closes', () => {
  const g=engine(['a','b','c','m'],'m'); g.phase='Talk Phase'; g.talkDeadline=Date.now()+60_000;
  g.startAccusation('a','m'); g.castVote('a',true); g.castVote('b',true);
  const result=g.closeAccusation(); assert.equal(result.correct,true); assert.equal(result.alarmAdded,0); assert.equal(g.mole.disabled,true);
  g.phase='Secret Choice'; g.actionDeadline=Date.now()+30_000; assert.throws(()=>g.submitAction('m',{type:'pass'}),/observing/i);
  const bad=engine(['a','b','c','m'],'m'); bad.phase='Talk Phase'; bad.talkDeadline=Date.now()+60_000; bad.startAccusation('a','b'); bad.castVote('a',true);
  const failed=bad.closeAccusation(); assert.equal(failed.correct,false); assert.equal(failed.alarm,1);
});

test('accusation requires strict majority among all non-accused seats, accused cannot vote', () => {
  const a=new AccusationManager(['a','b','c','d']); a.start('a','d');
  assert.throws(()=>a.vote('d',true),/not eligible/i);
  assert.equal(a.vote('a',true),null); assert.equal(a.vote('b',false),null);
  const result=a.vote('c',true); assert.equal(result.passed,true); assert.equal(result.yes,2); assert.equal(result.required,2);
  assert.throws(()=>a.start('a','b'),/already used/i);
});

test('active disconnect retains seat and reconnect restores same player; expired active and lobby seats follow policy', () => {
  let now=1000; const rm=new RoomManager({now:()=>now,random:seeded(1)});
  const {room,player}=rm.create('socket-a','Alpha'); const disconnected=rm.disconnect('socket-a');
  assert.equal(disconnected.player.connected,false);
  const resumed=rm.join('socket-b',room.code,'Alpha',player.sessionToken);
  assert.equal(resumed.player.id,player.id); assert.equal(resumed.resumed,true); assert.equal(resumed.player.connected,true);
  rm.disconnect('socket-b'); room.game={finishedAt:null}; now+=61_000; rm.expireSeat(player.id); assert.ok(room.players.includes(player.id));
  const lobby=rm.create('socket-c','Beta'); rm.disconnect('socket-c'); now+=61_000; rm.expireSeat(lobby.player.id);
  assert.equal(rm.players.get(lobby.player.id),null);
});


test('completed rooms require an explicit same-roster rematch opt-in', () => {
  const rm = new RoomManager({ random: seeded(31) });
  const { room, player: host } = rm.create('host-socket', 'Host');
  const { player: guest } = rm.join('guest-socket', room.code, 'Guest');
  room.game = { finishedAt: Date.now() };
  assert.throws(() => rm.join('new-socket', room.code, 'Late player'), /original room members/i);
  host.ready = true; guest.ready = true;
  rm.resetReadyForRematch(room);
  assert.equal(host.ready, false); assert.equal(guest.ready, false);
  assert.throws(() => rm.start(host.id), /Every player must be ready/i);
  rm.setReady(host.id, true); rm.setReady(guest.id, true);
  room.historySaved = true;
  const rematch = rm.start(host.id);
  assert.equal(rematch, room); assert.ok(room.game); assert.equal(room.game.finishedAt, null); assert.equal(room.historySaved, false);
});


test('HTTP-created pending seats expire if the client never attaches a socket', () => {
  const rm = new RoomManager({ random: seeded(77) });
  const { room, player } = rm.create(null, 'Pending');
  rm.markSessionPending(player.id);
  assert.equal(player.connected, false); assert.equal(player.sessionPending, true);
  rm.expireSeat(player.id);
  assert.equal(rm.players.get(player.id), null);
  assert.equal(room.players.includes(player.id), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as clientIO } from 'socket.io-client';
import { RoomManager } from '../roomManager.js';
import { registerSocketHandlers } from '../socketHandlers.js';

function waitEvent(socket,event,timeout=5000) {
  return new Promise((resolve,reject)=>{ const timer=setTimeout(()=>{socket.off(event,handler);reject(new Error(`Timed out waiting for ${event}`))},timeout); const handler=data=>{clearTimeout(timer);resolve(data)}; socket.once(event,handler); });
}
function seeded(seed=3){let x=seed>>>0;return()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296};}

test('Socket.IO flow keeps briefing private and rejects forged or unowned action fields', {timeout:20000}, async t=>{
  const http=createServer(); const io=new Server(http,{cors:{origin:true}}); const manager=new RoomManager({random:seeded()});
  const registered=registerSocketHandlers(io,manager); await new Promise(r=>http.listen(0,'127.0.0.1',r));
  const port=http.address().port;
  const a=clientIO(`http://127.0.0.1:${port}`,{transports:['websocket'],reconnection:false});
  const b=clientIO(`http://127.0.0.1:${port}`,{transports:['websocket'],reconnection:false});
  t.after(async()=>{for(const tm of registered.timers.values())tm.stop();a.close();b.close();await new Promise(r=>io.close(r));});
  await Promise.all([waitEvent(a,'connect'),waitEvent(b,'connect')]);
  const aSession=waitEvent(a,'room:session'), aRoom=waitEvent(a,'room:updated');
  a.emit('room:create',{name:'Alpha'}); const [as,ar]=await Promise.all([aSession,aRoom]);
  const bSession=waitEvent(b,'room:session'), bRoom=waitEvent(b,'room:updated');
  b.emit('room:join',{name:'Bravo',code:ar.code}); const [bs,br]=await Promise.all([bSession,bRoom]);
  const room=manager.getRoom(ar.code); assert.equal(room.players.length,2); assert.ok(as.playerId); assert.ok(bs.playerId); assert.equal(br.players.length,2);
  const readyA=waitEvent(a,'room:updated'), readyB=waitEvent(b,'room:updated');
  a.emit('room:ready',{ready:true}); b.emit('room:ready',{ready:true}); await Promise.all([readyA,readyB]);
  const aBrief=waitEvent(a,'game:briefing'), bBrief=waitEvent(b,'game:briefing');
  a.emit('game:start',{}); const [av,bv]=await Promise.all([aBrief,bBrief]);
  assert.equal(av.you.id,as.playerId); assert.equal(bv.you.id,bs.playerId);
  assert.ok(av.you.numbers); assert.ok(av.you.privateClue); assert.equal(av.solution,undefined); assert.equal(av.distributions,undefined);
  assert.equal(JSON.stringify(av).includes(bv.you.privateClue.text),false);
  assert.equal(av.you.role,'Crew'); assert.equal(bv.you.role,'Crew');
  // Force the internal phase in this test so payload validation can be tested without waiting 30s.
  room.game.phase='Secret Choice'; room.game.actionDeadline=Date.now()+30_000;
  let err=waitEvent(a,'server:error'); a.emit('game:submitAction',{type:'attempt',lock:'A',number:99});
  assert.match((await err).message,/not in your hand/i);
  err=waitEvent(a,'server:error'); a.emit('game:submitAction',{type:'pass',role:'Mole'});
  assert.match((await err).message,/unexpected payload/i);
  room.game.openLocks.add('A');
  const ignored=waitEvent(a,'game:actionSubmitted'); a.emit('game:submitAction',{type:'attempt',lock:'A',number:av.you.numbers[0]});
  const ignoredAck=await ignored; assert.equal(ignoredAck.accepted,false); assert.equal(ignoredAck.retryable,true);
  assert.equal(room.game.actions.has(as.playerId),false);
  const accepted=waitEvent(a,'game:actionSubmitted'); a.emit('game:submitAction',{type:'attempt',lock:'B',number:av.you.numbers[0]});
  assert.equal((await accepted).accepted,true); assert.equal(room.game.actions.has(as.playerId),true);
  const ownState=waitEvent(a,'game:briefing'); a.emit('game:requestState',{}); const filtered=await ownState;
  assert.equal(filtered.you.id,as.playerId); assert.equal(filtered.solution,undefined);
});

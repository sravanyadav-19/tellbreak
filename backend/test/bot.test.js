import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseBotAction } from '../botManager.js';
import { enumerateSolutions } from '../clueValidator.js';

test('bot action uses only its filtered clues, own hand and public lock state', () => {
  const clue={type:'odd',lock:'A',text:'Lock A contains an odd number.'};
  const view={publicClues:[clue],you:{id:'bot',role:'Crew',numbers:[2,4],privateClue:{type:'even',lock:'B',text:'Lock B contains an even number.'}},locks:[{lock:'A',status:'sealed'},{lock:'B',status:'sealed'},{lock:'C',status:'open'},{lock:'D',status:'sealed'}]};
  const result=chooseBotAction(view);
  assert.ok(['attempt','pass'].includes(result.type));
  if(result.type==='attempt') {
    assert.ok(view.you.numbers.includes(result.number));
    assert.ok(view.locks.some(l=>l.lock===result.lock&&l.status!=='open'));
    assert.ok(enumerateSolutions([...view.publicClues,view.you.privateClue]).every(s=>s[result.lock]===result.number));
  }
  assert.equal(Object.hasOwn(view,'solution'),false);
});

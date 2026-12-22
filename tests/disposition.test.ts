import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDoNotCall, resolveCallStatus, resolveDisposition } from '../src/lib/compliance/disposition.ts';

test('every spelling of do-not-call suppresses, and lookalikes do not', () => {
  for (const d of ['DNC', 'DNC - Do Not Call', 'do_not_call', 'DNC_REQUESTED', 'dnc_list', 'DNCL', 'Do-Not-Contact', 'customer asked: do not call']) assert.ok(isDoNotCall(d), d);
  for (const d of ['Interested', 'Callback Requested', 'Do call again', '']) assert.ok(!isDoNotCall(d), d);
});

test('a closing provider event does not erase what the agent recorded', () => {
  assert.equal(resolveDisposition('DNC - Do Not Call', '', 'NORMAL_CLEARING'), 'DNC - Do Not Call');
  assert.equal(resolveDisposition('Exotel queued', '', 'Completed'), 'Completed');
  assert.equal(resolveDisposition('', '', 'Completed'), 'Completed');
  assert.equal(resolveDisposition('Interested', 'Callback Requested', 'Completed'), 'Callback Requested');
});

test('late events do not reopen a finished call', () => {
  assert.equal(resolveCallStatus('completed', 'ringing'), 'completed');
  assert.equal(resolveCallStatus('ending', 'connected'), 'ending');
  assert.equal(resolveCallStatus('ringing', 'connected'), 'connected');
  assert.equal(resolveCallStatus('connected', 'missed'), 'missed');
});

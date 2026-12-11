import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCrmPhone} from '../src/lib/crm-phone.ts';
test('India-first CRM phone normalization',()=>{
 for(const v of ['9810002023','+91 98100 02023','09810002023','919810002023','00919810002023']) assert.equal(normalizeCrmPhone(v),'+919810002023');
 for(const v of ['1234567890','981000202','98100020234','98abc10002023','',null]) assert.equal(normalizeCrmPhone(v),null);
 assert.equal(normalizeCrmPhone('+1 212 555 1234'),'+12125551234');
});

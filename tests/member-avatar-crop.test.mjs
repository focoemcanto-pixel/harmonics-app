import test from 'node:test';
import assert from 'node:assert/strict';
import {avatarCrop} from '../lib/contacts/avatar-crop.mjs';
test('centered landscape',()=>assert.deepEqual(avatarCrop(1200,800),{size:800,x:200,y:0}));
test('portrait top or bottom',()=>{assert.deepEqual(avatarCrop(800,1200,1,.5,0),{size:800,x:0,y:0});assert.deepEqual(avatarCrop(800,1200,1,.5,1),{size:800,x:0,y:400});});
test('zoom and offset clamp',()=>assert.deepEqual(avatarCrop(800,1200,2,2,-1),{size:400,x:400,y:0}));
test('bad dimensions rejected',()=>assert.throws(()=>avatarCrop(0,800)));

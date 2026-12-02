import test from 'node:test';
import assert from 'node:assert/strict';
import {canImportRepertoire} from '../lib/repertorio/import-permissions.mjs';
const workspaceId='f36dcd9b-22a9-487a-bf2e-691d17bd6294';
const contact={id:'8bb955e4-6f67-487c-9beb-f124ab264d80',workspace_id:workspaceId,is_active:true,can_manage_schedules:true,can_view_all_events:true};
const auth={ok:true,userId:'c7f38b9d-60d4-494e-9019-2a416e1442a0',email:'focoemcanto@gmail.com',workspaceId,contact,delegatedScheduleManager:true,canAdminWorkspace:false};
test('administrators and exact authorized account are permitted',()=>{
 assert.equal(canImportRepertoire(auth),true);
 assert.equal(canImportRepertoire({ok:true,canAdminWorkspace:true}),true);
});
test('unverified identities and other workspaces are denied',()=>{
 for(const a of [{...auth,ok:false},{...auth,email:'another@example.org'},{...auth,userId:'other'},{...auth,workspaceId:'other'},{...auth,contact:{...contact,id:'other'}},{...auth,contact:{...contact,workspace_id:'other'}}])assert.equal(canImportRepertoire(a),false);
});
test('revocation and inactive contacts deny the delegated capability',()=>{
 for(const a of [{...auth,delegatedScheduleManager:false},{...auth,contact:{...contact,is_active:false}},{...auth,contact:{...contact,can_manage_schedules:false}},{...auth,contact:{...contact,can_view_all_events:false}},null])assert.equal(canImportRepertoire(a),false);
});
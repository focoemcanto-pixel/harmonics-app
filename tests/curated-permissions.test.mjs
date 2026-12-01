import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canAddCuratedSong, canManageCuratedCatalog } from '../lib/sugestoes/curated-permissions.mjs';

const delegate = {ok:true,userId:'c7f38b9d-60d4-494e-9019-2a416e1442a0',email:'focoemcanto@gmail.com',workspaceId:'f36dcd9b-22a9-487a-bf2e-691d17bd6294',contact:{id:'8bb955e4-6f67-487c-9beb-f124ab264d80',is_active:true},delegatedAgendaViewer:true,canAdminWorkspace:false};
test('only designated active member can curate without admin settings',()=>{
 assert.equal(canAddCuratedSong(delegate),true);
 assert.equal(canManageCuratedCatalog(delegate),false);
 for(const patch of [{ok:false},{userId:'other'},{email:'other@example.com'},{workspaceId:'other'},{contact:{...delegate.contact,is_active:false}},{contact:{...delegate.contact,id:'other'}},{delegatedAgendaViewer:false}])
  assert.equal(canAddCuratedSong({...delegate,...patch}),false);
 assert.equal(canAddCuratedSong({ok:true,canAdminWorkspace:true}),true);
 assert.equal(canManageCuratedCatalog({ok:true,canAdminWorkspace:true}),true);
});
test('server authorizes member GET and POST, but never catalog settings PATCH',()=>{
 const route=readFileSync(new URL('../app/api/admin/suggestions/curated/route.js',import.meta.url),'utf8');
 const [get,post,patch]=route.split(/export async function (?:GET|POST|PATCH)\(request\) \{/).slice(1);
 for(const handler of [get,post]){assert.match(handler,/await curator\(request\)/);assert.match(handler,/!canAddCuratedSong\(auth\)/);}
 assert.match(post,/\.eq\('workspace_id', auth.workspaceId\)/);
 assert.match(patch,/await admin\(request\)/);
 assert.doesNotMatch(patch,/await curator\(request\)/);
});

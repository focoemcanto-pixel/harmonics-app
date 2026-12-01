// Narrow owner-authorized grant: only this verified auth identity and active
// Harmonics musician contact may add existing repertoire items. No admin promotion.
export function canAddCuratedSong(auth){
 if(!auth?.ok)return false;
 if(auth.canAdminWorkspace===true)return true;
 return auth.userId==='c7f38b9d-60d4-494e-9019-2a416e1442a0'
  &&String(auth.email||'').trim().toLowerCase()==='focoemcanto@gmail.com'
  &&auth.workspaceId==='f36dcd9b-22a9-487a-bf2e-691d17bd6294'
  &&auth.contact?.id==='8bb955e4-6f67-487c-9beb-f124ab264d80'
  &&auth.contact?.is_active===true
  &&auth.delegatedAgendaViewer===true;
}
export function canManageCuratedCatalog(auth){
 return auth?.ok===true&&auth.canAdminWorkspace===true;
}

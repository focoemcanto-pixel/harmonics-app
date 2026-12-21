// Retain one portal and the most recently visited Live in the authenticated route layout.
export function memberRoute(pathname,guide=''){
 const path=String(pathname||'').replace(/\/$/,'');
 if(path==='/membro'&&!guide)return {kind:'dashboard',id:null};
 const match=path.match(/^\/membro\/live\/([^/]+)$/);
 if(match)return {kind:'live',id:match[1]};
 return {kind:'other',id:null};
}
export function retainMemberRoutes(previous,route){
 const dashboard=previous.dashboard||route.kind==='dashboard';
 const liveId=route.kind==='live'?route.id:previous.liveId;
 return dashboard===previous.dashboard&&liveId===previous.liveId?previous:{dashboard,liveId};
}

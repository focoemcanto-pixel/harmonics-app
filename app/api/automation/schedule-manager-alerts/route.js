import {NextResponse} from 'next/server';
import {verifyCronRequest,cronDeniedResponse} from '@/lib/api/server-secrets';
import {runScheduleManagerAlerts} from '@/lib/automation/run-schedule-manager-alerts';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request){
 const auth=verifyCronRequest(request);
 if(!auth.ok)return cronDeniedResponse(auth,'[SCHEDULE_MANAGER_ALERTS]');
 try{
  const stats=await runScheduleManagerAlerts();
  return NextResponse.json({ok:stats.failed===0,workspacesProcessed:null,totalEligible:stats.eligible,totalSent:stats.sent,totalSkipped:stats.skipped,totalFailed:stats.failed,rules:stats.rules},{status:stats.failed?500:200});
 }catch(error){console.error('[SCHEDULE_MANAGER_ALERTS]',error?.message);return NextResponse.json({ok:false,error:'Falha na rotina de escalas.'},{status:500});}
}

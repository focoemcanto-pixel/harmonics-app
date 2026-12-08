import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { buildPrecontractValidityRenewal } from '@/lib/contracts/precontract-expiration';
import { ensureInternalPrecontractTemplate } from '@/lib/contracts/precontract-template';
import { parseTestFacts, parseTestQuoteRequest, toNativeFields, TEST_WORKSPACE } from '@/lib/ai/commercial/nara-test-precontract.mjs';

import { testCommercialContext } from '@/lib/ai/commercial/nara-test-commercial.mjs';

async function commercialContext(supabase, request) {
  const workspace = TEST_WORKSPACE;
  const [areas, rules, pricing, settings, events] = await Promise.all([
    supabase.from('ai_service_areas').select('*').eq('workspace_id', workspace),
    supabase.from('quote_price_rules').select('category,item_key,amount,valid_from,valid_until').eq('workspace_id', workspace),
    supabase.from('pricing_settings').select('*').eq('workspace_id', workspace).maybeSingle(),
    supabase.from('ai_workspace_settings').select('logistics_rules,min_margin_pct').eq('workspace_id', workspace).maybeSingle(),
    supabase.from('events').select('status').eq('workspace_id', workspace).eq('event_date', request.event_date),
  ]);
  if ([areas, rules, pricing, settings, events].some(query => query.error)) {
    throw Error('sandbox_commercial_unavailable');
  }
  return testCommercialContext(request, {
    areas: areas.data, rules: rules.data, pricing: pricing.data, settings: settings.data, events: events.data,
  });
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const ref = /^[a-f0-9]{32}$/;
const respond = (value,status=200) => NextResponse.json(value,{status,headers:{'Cache-Control':'no-store'}});
const digest = value => createHash('sha256').update(value).digest();
const same = (a,b) => timingSafeEqual(digest(a),digest(b));

export async function POST(request) {
  // Separate, dedicated service credential. Disabled unless configured.
  const secret = process.env.NARA_PRECONTRACT_TEST_TOKEN;
  const authorization = request.headers.get('authorization') || '';
  if (process.env.NARA_TEST_PRECONTRACT_ENABLED !== 'true' || !secret || secret.length<64 || authorization.length>256 || !same(authorization,'Bearer '+secret)) return respond({ok:false,error:'not_authorized'},401);
  try {
    const body = await request.text();
    if (body.length>12000) return respond({ok:false,error:'request_too_large'},413);
    const input=JSON.parse(body);
    const checkingQuote = input?.quote !== undefined;
    const keys = checkingQuote ? 'conversation_ref,message_ref,quote' : 'conversation_ref,facts,message_ref';
    if (!input || Object.keys(input).sort().join(',') !== keys || !ref.test(input.conversation_ref) || !ref.test(input.message_ref)) return respond({ok:false,error:'invalid_reference'},400);
    const today = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    let facts, quoteRequest;
    try {
      if (checkingQuote) quoteRequest = parseTestQuoteRequest(input.quote, today);
      else facts = parseTestFacts(input.facts, today);
    } catch { return respond({ok:false,error:'invalid_facts'},400); }
    const supabase=getSupabaseAdmin();
    const [{data:workspace,error:we},{data:type,error:te},{count:rules,error:re}] = await Promise.all([
      supabase.from('workspaces').select('id,key,is_active').eq('id',TEST_WORKSPACE).eq('key','banda-teste').eq('is_active',true).maybeSingle(),
      supabase.from('event_types').select('id,name,default_contract_template_id').eq('workspace_id',TEST_WORKSPACE).eq('slug','nara-homologacao-casamento').eq('is_active',true).maybeSingle(),
      supabase.from('automation_rules').select('id',{count:'exact',head:true}).eq('workspace_id',TEST_WORKSPACE).eq('is_active',true),
    ]);
    if(we||te||re||!workspace||!type?.default_contract_template_id||rules!==0) return respond({ok:false,error:'sandbox_unavailable'},409);
    if (checkingQuote) {
      return respond({ ok: true, test_only: true, ...await commercialContext(supabase, quoteRequest) });
    }
    const { agenda, offers } = await commercialContext(supabase, facts);
    if (agenda !== 'no_event_recorded') return respond({ ok: false, error: 'sandbox_agenda_review' }, 409);
    const official = offers[0];
    if (!official || Object.keys(official).some(key => official[key] !== facts[key])) {
      return respond({ ok: false, error: 'sandbox_quote_review' }, 409);
    }
    const {data:template,error:templateError}=await supabase.from('contract_templates').select('id').eq('id',type.default_contract_template_id).eq('workspace_id',TEST_WORKSPACE).eq('is_active',true).maybeSingle();
    if(templateError||!template) return respond({ok:false,error:'sandbox_template_missing'},409);
    // One unsigned test contract per authorized conversation and event date.
    const token = createHmac('sha256',secret).update('nara:test:v1:'+input.conversation_ref+':'+facts.event_date).digest('hex');
    const link = 'https://app.bandaharmonics.com/contrato/'+token;
    const fields = {...toNativeFields(facts),workspace_id:TEST_WORKSPACE,event_type_id:type.id,contract_template_id:template.id,contract_mode:'internal',public_token:token,generated_link:link};
    const columns = 'id,workspace_id,status,generated_link,event_id,contract_id,client_name,event_date,event_time,location_name,formation,instruments,reception_hours,reception_formation,reception_instruments,has_sound,base_amount,add_reception,add_sound,add_transport,agreed_amount,payment_method,contract_template_id,expires_at';
    const lookup=()=>supabase.from('precontracts').select(columns).eq('workspace_id',TEST_WORKSPACE).eq('public_token',token).maybeSingle();
    let {data:existing,error}=await lookup();
    if(error) return respond({ok:false,error:'lookup_failed'},503);
    let reused=!!existing;
    if (!existing) {
      const payload=await ensureInternalPrecontractTemplate({supabase,workspaceId:TEST_WORKSPACE,payload:fields});
      const inserted=await supabase.from('precontracts').insert({...payload,...buildPrecontractValidityRenewal({status:'link_generated'})}).select(columns).single();
      if(inserted.error) {
        if(inserted.error.code!=='23505') return respond({ok:false,error:'insert_failed'},503);
        const reread=await lookup(); if(reread.error||!reread.data) return respond({ok:false,error:'insert_unverified'},503);
        existing=reread.data; reused=true;
      } else existing=inserted.data;
    }
    if(!existing||existing.workspace_id!==TEST_WORKSPACE||!['link_generated','client_filling'].includes(existing.status)||existing.event_id||existing.contract_id||existing.generated_link!==link||Date.parse(existing.expires_at)<=Date.now()) return respond({ok:false,error:'not_editable'},409);
    const compare=['client_name','event_date','location_name','formation','instruments','reception_hours','reception_formation','reception_instruments','has_sound','base_amount','add_reception','add_sound','add_transport','agreed_amount','payment_method','contract_template_id'];
    const amounts=new Set(['base_amount','add_reception','add_sound','add_transport','agreed_amount','reception_hours']);
    if(String(existing.event_time).slice(0,5)!==fields.event_time||compare.some(k=>amounts.has(k)?Number(existing[k])!==Number(fields[k]):(existing[k]??null)!==(fields[k]??null))) return respond({ok:false,error:'existing_facts_changed'},409);
    // Validate the actual native public form read endpoint, not merely the INSERT result.
    const check=await fetch('https://app.bandaharmonics.com/api/public/contracts/'+token,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
    if(!check.ok) return respond({ok:false,error:'public_link_unverified'},503);
    const data=await check.json();
    if(data?.ok!==true||data?.signed||data?.precontract?.id!==existing.id||data?.precontract?.workspace_id!==TEST_WORKSPACE||!data?.precontract?.contract_source_html) return respond({ok:false,error:'public_link_unverified'},503);
    return respond({ok:true,test_only:true,precontract_id:existing.id,link,reused,signature_status:'pending'});
  } catch {
    return respond({ok:false,error:'test_precontract_unavailable'},503);
  }
}

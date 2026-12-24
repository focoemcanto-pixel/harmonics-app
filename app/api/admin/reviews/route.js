import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { requireAdminServer } from '@/lib/api/require-admin-server';
import { requireWorkspaceAdmin } from '@/lib/api/require-workspace-access';

export async function GET(request) {
  const adminGuard = await requireAdminServer(request);
  if (!adminGuard.ok) {
    return adminGuard.response;
  }

  try {
    const supabase = getSupabaseAdmin();

    // Depoimentos só do workspace de quem pede: a tabela não tem workspace, o vínculo é o evento.
    const workspace = await requireWorkspaceAdmin({ supabase, request, logPrefix: '[ADMIN_REVIEWS]' });
    if (!workspace.ok) {
      return NextResponse.json({ ok: false, error: workspace.error }, { status: workspace.status || 401 });
    }

    const { data, error } = await supabase
      .from('client_reviews')
      .select('*, events!inner(workspace_id)')
      .eq('events.workspace_id', workspace.workspaceId)
      .order('submitted_at', { ascending: false });

    if (error) throw error;

    return NextResponse.json({
      ok: true,
      reviews: (data || []).map(({ events: _event, ...review }) => review),
    });
  } catch (error) {
    console.error('Erro ao listar client_reviews:', error);
    return NextResponse.json(
      { error: error?.message || 'Erro ao listar avaliações' },
      { status: 500 }
    );
  }
}

// Only the authenticated dashboard handler and the authorized execution adapter
// may receive this repository. Workspace scope is taken from server context.
export function contractChangeStore(db, workspaceId) {
  if (!workspaceId) throw new TypeError('workspace_required');
  const select = 'SELECT record_json FROM nara_contract_changes WHERE workspace_id=?';
  const decode = (result) => result ? JSON.parse(result.record_json) : null;
  const get = async (id) => decode(await db.prepare(select + ' AND id=?').bind(workspaceId, id).first());

  async function replace(previous, next, now = null) {
    // Comparing the complete persisted record also prevents concurrent audit
    // writes and replayed decisions against the same proposal revision.
    const result = await db.prepare(
      'UPDATE nara_contract_changes SET status=?,revision=?,record_json=?'
      + ' WHERE workspace_id=? AND id=? AND record_json=? AND (? IS NULL OR expires_at>?)',
    ).bind(next.status, next.revision, JSON.stringify(next), workspaceId, previous.id,
      JSON.stringify(previous), now, now).run();
    return result.meta.changes === 1 ? next : null;
  }

  async function append(claim, event, status) {
    const row = await get(claim.id);
    if (row?.status !== 'executing' || row.revision !== claim.revision
      || row.approval?.actor !== claim.approval.actor) throw new Error('claim_lost');
    const result = await replace(row, { ...row, status, history: [...row.history, event] });
    if (!result) throw new Error('claim_lost');
  }

  return {
    get,
    async list() {
      const { results } = await db.prepare(select + ' ORDER BY rowid DESC LIMIT 100').bind(workspaceId).all();
      return results.map(decode);
    },
    async insert(row, intakeRef) {
      await db.prepare(
        'INSERT INTO nara_contract_changes(id,workspace_id,intake_ref,revision,status,expires_at,record_json)'
        + ' VALUES(?,?,?,?,?,?,?) ON CONFLICT(workspace_id,intake_ref) DO NOTHING',
      ).bind(row.id, workspaceId, intakeRef, row.revision, row.status, row.expiresAt, JSON.stringify(row)).run();
      return decode(await db.prepare(select + ' AND intake_ref=?').bind(workspaceId, intakeRef).first());
    },
    replace,
    claim: (row, now) => row.status === 'approved' && row.approval?.revision === row.revision
      ? replace(row, { ...row, status: 'executing', history: [...row.history, { type: 'execution_claimed', at: now }] }, now)
      : null,
    record: (claim, event) => append(claim, event, 'executing'),
    finish(claim, { status, ...event }) {
      return append(claim, event, status);
    },
  };
}

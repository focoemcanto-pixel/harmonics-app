// Run only after the bridge verifies its signature, mode and request shape.
export async function readTestDraft(database, messageRef) {
  const row = await database.prepare(
    `SELECT c.status,
            c.expires_at <= unixepoch() AS expired,
            COALESCE(a.expires_at > unixepoch(), 0) AS authorized,
            CASE
              WHEN c.status = 'drafted' AND c.expires_at > unixepoch() AND a.expires_at > unixepoch()
              THEN c.draft
            END AS draft
       FROM nara_test_cases c
       LEFT JOIN nara_test_authorization a ON a.conversation_ref = c.conversation_ref
      WHERE c.message_ref = ?`,
  ).bind(messageRef).first();

  if (!row) return { code: 404, body: { error: 'not_found' } };
  if (!row.authorized) return { code: 403, body: { error: 'test_not_authorized' } };
  if (row.expired) {
    // Established collectors clear pending state when the bridge reports closed.
    return { code: 200, body: { status: 'closed', reason: 'expired', draft: null, envios: false } };
  }
  return { code: 200, body: { status: row.status, draft: row.draft, envios: false } };
}

export async function closeTestTurn(database, messageRef, conversationRef, action) {
  // Preserve the contents and status of expired drafts.
  const sql = action === 'receipt'
    ? "UPDATE nara_test_cases SET status='closed' WHERE message_ref=? AND conversation_ref=? AND status='drafted' AND expires_at>unixepoch()"
    : "UPDATE nara_test_cases SET status='closed',draft=NULL WHERE message_ref=? AND conversation_ref=? AND status IN ('pending','drafted') AND expires_at>unixepoch()";
  return (await database.prepare(sql).bind(messageRef, conversationRef).run()).meta.changes === 1;
}

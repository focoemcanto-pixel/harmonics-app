const eventKey = value => String(value ?? '').trim();
const inactiveEvents = new Set(['cancelado', 'cancelled', 'canceled', 'deleted', 'archived', 'arquivado']);

/** Project assignments into the existing agenda without creating invitations. */
export function mergePersonalAgenda(invites, assignments, member) {
  if (!member?.id || !member.workspace_id) return invites;

  const represented = new Set(invites.map(invite => eventKey(invite.event_id)));
  const agenda = [...invites];

  for (const assignment of assignments) {
    const event = assignment.events;
    const eventId = eventKey(assignment.event_id);
    if (!eventId || represented.has(eventId) ||
        assignment.status !== 'confirmed' || assignment.is_active === false ||
        eventKey(assignment.musician_id) !== eventKey(member.id) ||
        eventKey(event?.id) !== eventId ||
        eventKey(event?.workspace_id) !== eventKey(member.workspace_id) ||
        inactiveEvents.has(String(event?.status || '').trim().toLowerCase())) continue;

    represented.add(eventId);
    agenda.push({
      id: `assignment:${assignment.id}`,
      event_id: eventId,
      contact_id: assignment.musician_id,
      status: 'confirmed',
      suggested_role_name: assignment.role,
      responded_at: assignment.confirmed_at || null,
      events: event,
      source_flags: { confirmedAssignment: true },
    });
  }

  return agenda;
}

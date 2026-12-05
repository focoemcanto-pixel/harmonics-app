// Fields consumed by buildMemberDashboardData and the synthetic global invite.
export const MEMBER_EVENT_FIELDS = [
  'id', 'workspace_id', 'client_name', 'event_date', 'event_time', 'location_name',
  'formation', 'instruments', 'has_sound', 'has_reception', 'reception_hours',
  'status', 'created_at', 'observations', 'band_notes', 'band_notes_updated_at',
  'band_notes_updated_by', 'reception_formation', 'reception_instruments',
  'has_antesala', 'antesala_enabled', 'antesala_duration_minutes', 'antesala_request_status',
].join(', ');

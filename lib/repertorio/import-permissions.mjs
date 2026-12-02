// Independent capability; never promotes the member to workspace admin.
export function canImportRepertoire(auth) {
  if (auth?.ok !== true) return false;
  if (auth.canAdminWorkspace === true) return true;
  return auth.userId === 'c7f38b9d-60d4-494e-9019-2a416e1442a0'
    && String(auth.email || '').trim().toLowerCase() === 'focoemcanto@gmail.com'
    && auth.workspaceId === 'f36dcd9b-22a9-487a-bf2e-691d17bd6294'
    && auth.contact?.id === '8bb955e4-6f67-487c-9beb-f124ab264d80'
    && auth.contact?.workspace_id === auth.workspaceId
    && auth.contact?.is_active === true
    && auth.contact?.can_manage_schedules === true
    && auth.contact?.can_view_all_events === true
    && auth.delegatedScheduleManager === true;
}

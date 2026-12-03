// Shared release contract: production builds activate the feature only when
// this release is deployed with the already provisioned private migration.
// Explicit 0 disables it at the next build; local/test opt in with 1.
export function memberAvailabilityEnabled(){
  const override=process.env.NEXT_PUBLIC_MEMBER_AVAILABILITY_ENABLED;
  return override==='1'||(override!=='0'&&process.env.NODE_ENV==='production');
}

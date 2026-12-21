import MemberDashboard from './MemberDashboard';

// The member layout owns interactive member routes. The onboarding guide is
// a separate entry so its simulated event can't enter the retained portal.
export default function MemberPage() {
  return <MemberDashboard />;
}

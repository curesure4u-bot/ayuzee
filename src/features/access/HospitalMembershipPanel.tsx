import { hospitalRoleLabels } from './roles';
import { useHospitalMembership } from './useHospitalMembership';
export function HospitalMembershipPanel() {
  const scope = useHospitalMembership();
  return <section className="profile-panel" aria-label="Hospital access"><h2>Hospital access</h2><p>Hospital assignments are separate from your account type. Only a trusted operator can assign your role and branch.</p>
    {scope.loading ? <p role="status">Checking current hospital assignments…</p> : scope.error ? <div role="alert"><p>Hospital assignments could not be checked.</p><button onClick={() => { void scope.retry(); }}>Retry hospital access</button></div> : scope.memberships.length === 0 ? <p>No active hospital assignment is available. Contact your organization if an assignment is missing.</p> : <>
      <label>Active hospital assignment<select value={scope.selected?.id ?? ''} onChange={event => scope.select(event.target.value)}><option value="" disabled>Choose your assignment</option>{scope.memberships.map(item => <option key={item.id} value={item.id}>{hospitalRoleLabels[item.role]} · branch {item.branch_id}</option>)}</select></label>
      {scope.selected && <p role="status">Selected: {hospitalRoleLabels[scope.selected.role]}. Access expires {new Date(scope.selected.expires_at).toLocaleString()}.</p>}
      {scope.hasMore && <p>The first 100 assignments are shown. Ask your organization to reconcile additional assignments before using another scope.</p>}
    </>}
  </section>;
}

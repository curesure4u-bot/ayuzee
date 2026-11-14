import { type ReactNode } from "react";
import { useHospitalMembership } from "@/features/access/useHospitalMembership";
import { Shield, Loader2 } from "lucide-react";

/**
 * HMS Role-based access guard.
 * Wraps a page/section and only renders children if user has required role.
 *
 * Usage:
 *   <HmsRoleGuard allowedRoles={["doctor", "admin"]}>
 *     <DoctorOnlyContent />
 *   </HmsRoleGuard>
 */

export type HmsRole = "admin" | "doctor" | "receptionist" | "pharmacist" | "lab_tech" | "therapist" | "nurse" | "accountant" | "hr" | "manager";

interface HmsRoleGuardProps {
  allowedRoles: HmsRole[];
  children: ReactNode;
  fallback?: ReactNode;
}

// Old labels are explicit navigation aliases, never global account roles. HR,
// accountant and manager are unmapped until their scoped module is implemented.
const legacyRoles: Partial<Record<ReturnType<typeof useHospitalMembership>['memberships'][number]['role'], HmsRole>> = {
  owner: 'admin', branch_admin: 'admin', branch_doctor: 'doctor', franchise_doctor: 'doctor', camp_doctor: 'doctor',
  therapist: 'therapist', pharmacist: 'pharmacist', lab_tech: 'lab_tech', receptionist: 'receptionist', nurse: 'nurse',
};
export const useHmsRole = () => {
  const { selected, loading, error } = useHospitalMembership();
  const role = selected && !loading && !error ? legacyRoles[selected.role] : undefined;
  const roles: HmsRole[] = role ? [role] : [];
  const hasRole = (requested: HmsRole) => roles.includes(requested);
  const hasAnyRole = (checkRoles: HmsRole[]) => checkRoles.some(hasRole);
  return { roles, loading, hasRole, hasAnyRole };
};

export const HmsRoleGuard = ({ allowedRoles, children, fallback }: HmsRoleGuardProps) => {
  const { loading, hasAnyRole } = useHmsRole();

  if (loading) {
    return (
      <div role="status" className="flex items-center justify-center gap-3 py-12 text-lg">
        <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none text-muted-foreground" />
        <span>Checking your permissions…</span>
      </div>
    );
  }

  if (!hasAnyRole(allowedRoles)) {
    if (fallback) return <>{fallback}</>;
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="h-14 w-14 rounded-full bg-red-100 grid place-items-center mb-3">
          <Shield className="h-7 w-7 text-red-600" />
        </div>
        <h2 className="font-semibold text-lg">Access Restricted</h2>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm">
          You don't have permission to access this section.
          Required role: {allowedRoles.join(" or ")}.
        </p>
        <p className="text-xs text-muted-foreground mt-3">
          Contact your administrator if you need access.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};

export default HmsRoleGuard;

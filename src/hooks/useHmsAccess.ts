import { useHospitalMembership } from "@/features/access/useHospitalMembership";

export type HmsRole = 
  | "owner" 
  | "branch_admin" 
  | "branch_doctor" 
  | "franchise_doctor" 
  | "therapist" 
  | "pharmacist" 
  | "lab_tech" 
  | "receptionist" 
  | "camp_doctor" 
  | "nurse"
  | "venue_partner"
  | "service_provider";

export type HmsModule = 
  | "dashboard" | "opd" | "clinical" | "patient" | "ipd" | "lab" 
  | "stock" | "accounts" | "mis" | "ayush" | "panchakarma" | "spine"
  | "hr" | "marketing" | "masters" | "reports" | "all";

export interface HmsPermissions {
  hasAccess: boolean;
  role: HmsRole | null;
  branch: string | null;
  branches: string[];        // multiple branches allowed
  modules: HmsModule[];      // which modules this user can access
  centerType: string | null;
  vaidyaAccess: boolean;     // separate Vaidya tools access
  accessExpiry: string | null; // for camp/temporary doctors
  loading: boolean;
}

// Compatibility navigation hint only. Every domain command must independently
// assert the membership, operation and actual target inside its transaction.
const legacyModules: Partial<Record<string, HmsModule>> = { administration: 'masters', reports: 'reports', clinical: 'clinical', schedule: 'opd', therapy: 'panchakarma', pharmacy: 'stock', laboratory: 'lab', registration: 'patient', nursing: 'ipd', venues: 'marketing', services: 'marketing' };
export const useHmsAccess = (): HmsPermissions => {
  const { selected, loading, error } = useHospitalMembership();
  const membership = !error && !loading ? selected : undefined;
  return {
    hasAccess: Boolean(membership), role: membership?.role ?? null,
    branch: membership?.branch_id ?? null, branches: membership ? [membership.branch_id] : [],
    modules: membership ? membership.modules.flatMap(module => legacyModules[module] ? [legacyModules[module]!] : []) : [],
    centerType: null, vaidyaAccess: false, accessExpiry: membership?.expires_at ?? null, loading,
  };
};

// Helper: Check if user can access a specific module
export const canAccessModule = (permissions: HmsPermissions, module: HmsModule): boolean => {
  if (!permissions.hasAccess) return false;
  return permissions.modules.includes(module);
};

// Helper: Check if user can access a specific branch's data
export const canAccessBranch = (permissions: HmsPermissions, branchName: string): boolean => {
  if (!permissions.hasAccess) return false;
  return permissions.branches.includes(branchName);
};

import { z } from 'zod';
export const professionalCategories = ['doctor', 'student', 'therapist', 'provider', 'venue_owner', 'manufacturer'] as const;
export const professionalCategory = z.enum(professionalCategories);
export const profileInput = z.object({
  full_name: z.string().trim().min(2).max(100), bio: z.string().max(2000), city: z.string().max(100), public_opt_in: z.boolean(),
  category: z.enum(['', 'Ayurveda', 'Siddha', 'Unani', 'Homeopathy', 'Yoga & Naturopathy']),
  specialization: z.string().max(120), clinic_name: z.string().max(150), experience_years: z.number().int().min(0).max(80).nullable(),
  fee_paise: z.number().int().min(0).max(100000000).nullable(), languages: z.array(z.string().min(1).max(50)).max(10),
  video_available: z.boolean(), in_clinic_available: z.boolean(),
}).strict();
export const profile = profileInput.extend({ id: z.string().uuid(), revision: z.number().int().positive() });
export const applicationInput = z.object({ category: professionalCategory, full_name: z.string().trim().min(2).max(100), credential_reference: z.string().trim().min(2).max(100), issuer: z.string().trim().min(2).max(150), qualification: z.string().trim().min(2).max(200), document_id: z.string().uuid(), request_key: z.string().uuid(), revision: z.number().int().nonnegative() }).strict();
export const application = applicationInput.omit({ request_key: true }).extend({
  id: z.string().uuid(), status: z.enum(['submitted', 'approval_pending', 'approved', 'rejected', 'suspended']),
  updated_at: z.string().datetime({ offset: true }), decision: z.object({ outcome: z.enum(['approve', 'reject', 'suspend']), reason: z.string(), created_at: z.string().datetime({ offset: true }) }).strict().nullable(),
});
export const decisionInput = z.object({ id: z.string().uuid(), revision: z.number().int().positive(), outcome: z.enum(['approve', 'reject', 'suspend']), reason: z.string().trim().min(10).max(1000), registry_checked: z.boolean() }).strict().refine(value => value.outcome !== 'approve' || value.registry_checked, 'Check the appropriate issuing authority before approving.');
export type ProfileInput = z.infer<typeof profileInput>;
export type Profile = z.infer<typeof profile>;
export type ApplicationInput = z.infer<typeof applicationInput>;
export type Application = z.infer<typeof application>;
export type Decision = z.infer<typeof decisionInput>;
export interface ProfileSource {
  profile(signal?: AbortSignal): Promise<Profile | null>;
  save(input: ProfileInput, revision: number): Promise<Profile>;
  applications(signal?: AbortSignal): Promise<Application[]>;
  submit(input: ApplicationInput): Promise<Application>;
  queue(category: z.infer<typeof professionalCategory>, page: number, signal?: AbortSignal): Promise<Application[]>;
  decide(input: Decision): Promise<Application>;
  upload(file: File): Promise<string>;
  document(id: string): Promise<Blob>;
}

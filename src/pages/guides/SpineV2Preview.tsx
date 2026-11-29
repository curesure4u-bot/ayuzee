const sections = [
  {
    id: "dashboard",
    title: "Dashboard",
    description: "See where assessment, examination, and follow-up fit into the daily workflow.",
    example: "Start with an assessment awaiting review, then open the examination section.",
  },
  {
    id: "assessment",
    title: "Assessment",
    description: "Review the proposed intake and posture assessment workflow.",
    example: "A sample intake can move from draft to clinician review. This preview accepts no photos or submissions.",
  },
  {
    id: "examination",
    title: "7-System Examination",
    description: "See where a clinician would record examination findings and review the assessment.",
    example: "An assessment can be marked for review before a clinician prepares a care plan.",
  },
  {
    id: "patients",
    title: "Patient Management",
    description: "See how intake, visits, and follow-up would appear together in a patient timeline.",
    example: "A fictional record could show three milestones: intake completed, visit scheduled, follow-up due.",
  },
  {
    id: "protocols",
    title: "Treatment Protocols",
    description: "Explore the workflow for drafting and reviewing a clinician-led care plan.",
    example: "A draft could record its reviewer, session schedule, and next review date.",
  },
  {
    id: "packages",
    title: "Packages & Pricing",
    description: "Review where approved package details would appear alongside a care plan.",
    example: "Compare intended fields such as package name, visit count, and duration before discussing an option.",
  },
  {
    id: "outcomes",
    title: "Outcomes & Tracking",
    description: "See how a clinician would review baseline and follow-up observations.",
    example: "A follow-up entry could show its assessment date, review status, and next appointment.",
  },
  {
    id: "franchise",
    title: "Franchise KPIs",
    description: "Preview the categories used for branch-level operational reporting.",
    example: "A future report could summarize scheduled visits, completed visits, and pending follow-ups by branch.",
  },
] as const;

export function SpineV2Preview() {
  return (
    <section aria-labelledby="spine-v2-preview">
      <h2 id="spine-v2-preview" className="scroll-mt-24">Spine AYUSH V2 preview</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Explore the planned HMS sections using fictional examples. The preview has no patient records, uploads, or payments.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {sections.map(({ id, title, description, example }) => (
          <details key={id} className="self-start rounded-lg border bg-card">
            <summary className="min-h-11 cursor-pointer rounded-lg px-4 py-3 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {title}
            </summary>
            <div className="px-4 pb-4 text-sm text-muted-foreground">
              <p>{description}</p>
              <p className="mt-2">{example}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

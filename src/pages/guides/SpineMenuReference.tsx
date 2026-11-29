const menuGroups = [
  ["Owner Only", "Administration and Chief Physician Suite"],
  ["Daily Operations", "Command center, dashboard, and safety checklists"],
  ["Patient Journey", "Assessment, examination, disease map, and dermatome mapper"],
  ["Treatment Planning", "Protocol builders, therapy comparison, and packages"],
  ["Treatment Delivery", "Therapy catalog and session documentation"],
  ["Tracking & Outcomes", "Outcome tracker, patient journey, recovery scores, and discharge planning"],
  ["Mind-Body", "Dispenza tools and their planned access tiers"],
  ["Clinical Knowledge", "Learning modules, clinical resources, and videos"],
  ["Franchise Tools", "Setup wizard, branch configuration, and patient portal"],
  ["Growth & Revenue", "Memberships, success stories, and offers"],
  ["Content & Marketing", "Video library, social hub, and integrations"],
  ["Referral & Influencer", "Referral network and sign-up"],
  ["Longevity & Rejuvenation", "Wellness age, Rasayana, and retreats"],
  ["Vitality & Vajikarana", "Vitality hub, pelvic floor, and confidential assessment"],
  ["Spinal Injury Rehab & CSR", "Rehab registry, remote follow-up, and CSR fund"],
  ["Community & Business", "Follow-up rules, pipeline, cashflow game, and branch metrics"],
  ["Productivity", "Task tracker"],
] as const;

export function SpineMenuReference() {
  return (
    <section aria-labelledby="spine-menu-reference">
      <h2 id="spine-menu-reference">11. Spine menu reference</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        These menu groups describe the planned HMS workspace. Availability depends on the feature release and your workspace access.
      </p>
      <dl className="divide-y rounded-lg border bg-card">
        {menuGroups.map(([name, items]) => (
          <div key={name} className="grid gap-1 px-4 py-3 sm:grid-cols-3 sm:gap-4">
            <dt className="font-medium">{name}</dt>
            <dd className="m-0 text-sm text-muted-foreground sm:col-span-2">{items}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

import { Link } from "react-router-dom";

const integrations = [
  {
    title: "Chat and voice",
    features: ["Website help chatbot", "Voice navigation and dictation", "Embeddable chat widgets"],
  },
  {
    title: "Messages and reminders",
    features: ["WhatsApp automation", "Telegram bots", "Optional SMS and browser push"],
  },
  {
    title: "Tools for care teams",
    features: ["AI scribe and automatic notes", "Clinical AI assistance", "AI lab and inventory tools"],
  },
  {
    title: "Connected health services",
    features: ["ABHA and ABDM", "DigiLocker and eSanjeevani", "Wearables and smart devices"],
  },
  {
    title: "Tools for employers and developers",
    features: ["AI candidate matching", "Developer API and widgets", "External reporting and analytics integrations"],
  },
];

export default function ComingSoon() {
  return (
    <main className="container max-w-5xl space-y-8 py-12 sm:py-16">
      <div>
        <h1 className="font-display text-4xl">Coming Soon</h1>
        <p className="mt-4 text-lg text-muted-foreground">Optional tools and integrations planned for Ayuzee.</p>
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {integrations.map(({ title, features }) => (
          <li key={title} className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-xl font-semibold">{title}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted-foreground">
              {features.map(feature => <li key={feature}>{feature}</li>)}
            </ul>
          </li>
        ))}
      </ul>
      <Link to="/" className="inline-flex min-h-12 items-center rounded-lg font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">Back to Ayuzee</Link>
    </main>
  );
}

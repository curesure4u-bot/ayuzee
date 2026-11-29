import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { SiteNav } from '@/components/site/SiteNav';
import { Footer } from '@/components/site/Footer';
import { DoctorCard } from '@/features/professionals/DoctorDirectory';
import { getDirectoryProfile } from '@/features/professionals/directoryService';
import { usePageSEO } from '@/hooks/usePageSEO';

export default function StagingDoctorDetail() {
  const { id = '' } = useParams();
  const profile = useQuery({
    queryKey: ['public-directory-profile', id],
    queryFn: ({ signal }) => getDirectoryProfile(id, signal),
    retry: false,
  });
  usePageSEO({
    title: profile.data?.name ?? 'Doctor profile',
    description: 'View the public information published for this professional.',
    canonicalPath: '/doctors',
    noIndex: true,
  });
  return <>
    <SiteNav />
    <main id="main-content" className="container max-w-3xl space-y-6 py-12">
      <Link to="/doctors" className="inline-flex min-h-12 items-center text-primary underline">Back to the directory</Link>
      <h1 className="text-3xl font-semibold">Doctor profile</h1>
      {profile.isPending && <p role="status">Loading the profile…</p>}
      {profile.isError && <div role="alert">
        <p>The profile could not be loaded.</p>
        <button type="button" className="min-h-12 underline" onClick={() => void profile.refetch()}>Try again</button>
      </div>}
      {profile.isSuccess && (profile.data
        ? <DoctorCard doctor={profile.data} profileLink={false} />
        : <p>This profile is no longer listed in the directory.</p>)}
    </main>
    <Footer appLevel />
  </>;
}

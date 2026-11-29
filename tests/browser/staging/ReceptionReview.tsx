import { ReceptionSchedule } from '@/features/hms/ReceptionSchedule';
import { createReceptionReviewSource, receptionBranches } from './receptionSource';

const reception = createReceptionReviewSource();

export default function ReceptionReview() {
  return <ReceptionSchedule branches={receptionBranches} source={reception} />;
}

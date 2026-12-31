const RED = 'bg-red-100 text-red-800';
const AMBER = 'bg-amber-100 text-amber-800';
const GREEN = 'bg-green-100 text-green-800';
const GREY = 'bg-slate-100 text-slate-700';

const COLOURS: Record<string, string> = {
  REJECT: RED,
  HIGH: RED,
  FAILED: RED,
  DECLINE_APPLICATION: RED,
  REFER: AMBER,
  MEDIUM: AMBER,
  PENDING_HUMAN_REVIEW: AMBER,
  APPROVE: GREEN,
  COMPLETED: GREEN,
  ONBOARD_CUSTOMER: GREEN,
  APPROVED: GREEN,
  REFERRED: AMBER,
  AWAITING_DECISION: AMBER,
  RETURN_FOR_CORRECTION: AMBER,
  REJECTED: RED,
  REVIEW_FAILED: RED,
};

export function Badge({ value }: { value: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COLOURS[value] ?? GREY}`}>
      {value.replaceAll('_', ' ')}
    </span>
  );
}

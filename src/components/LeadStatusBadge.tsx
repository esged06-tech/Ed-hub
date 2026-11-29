import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  PhoneCall,
  XCircle,
} from 'lucide-react';
import type { LeadStatus } from '../shared/types';

interface LeadStatusBadgeProps {
  status: LeadStatus;
  interactive?: boolean;
}

const STATUS_STYLES: Record<
  LeadStatus,
  { classes: string; Icon: typeof Clock }
> = {
  New: {
    classes: 'bg-slate-100 text-slate-800 border-slate-300',
    Icon: Clock,
  },
  Contacted: {
    classes: 'bg-teal-50 text-teal-800 border-teal-200',
    Icon: PhoneCall,
  },
  'Counseling Scheduled': {
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: CalendarClock,
  },
  Enrolled: {
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Icon: CheckCircle2,
  },
  'Not Interested': {
    classes: 'bg-red-50 text-red-800 border-red-200',
    Icon: XCircle,
  },
};

export default function LeadStatusBadge({
  status,
  interactive = false,
}: LeadStatusBadgeProps) {
  const { classes, Icon } = STATUS_STYLES[status] ?? STATUS_STYLES.New;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
      {interactive && (
        <ChevronDown className="w-3 h-3 opacity-65 shrink-0" aria-hidden="true" />
      )}
    </span>
  );
}

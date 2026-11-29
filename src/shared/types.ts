export type Brand = 'EduSetGo' | 'ESG EdTech';

export type LeadPriority = 'Hot' | 'Warm' | 'Cold';

export type LeadStatus =
  | 'New'
  | 'Contacted'
  | 'Counseling Scheduled'
  | 'Enrolled'
  | 'Not Interested';

export type UserRole = 'admin' | 'candidate';

export interface AuthUser {
  role: UserRole;
  userId: number;
  loginId: string;
  fullName: string;
  department?: string;
}

export interface AuthStatusResponse {
  adminConfigured: boolean;
  envOverrideActive: boolean;
}

export interface LeadRecord {
  id: number;
  leadCode: string;
  brand: Brand;
  studentName: string;
  phone: string;
  email: string;
  course: string;
  qualification: string;
  city: string;
  source: string;
  priority: LeadPriority;
  status: LeadStatus;
  candidateRemarks: string;
  adminRemarks: string;
  punchedById: number;
  punchedByLoginId: string;
  punchedByName: string;
  assignedToId: number;
  assignedToLoginId: string;
  assignedToName: string;
  assignedAt: string;
  createdAt: string;
  updatedAt: string;
  isMine: boolean;
}

export interface LeadStats {
  total: number;
  edusetgo: number;
  esgEdtech: number;
  enrolled: number;
  newToday: number;
  mine: number;
}

export interface CandidateSummary {
  id: number;
  loginId: string;
  fullName: string;
  department: string;
  phone: string;
  isActive: boolean;
  createdAt: string;
  totalLeads: number;
  edusetgoLeads: number;
  esgEdtechLeads: number;
  enrolledLeads: number;
  assignedLeads: number;
  lastLeadAt: string | null;
}

export type NotificationDeliveryStatus = 'Sent' | 'Failed' | 'SMTP Not Configured';

export interface NotificationLog {
  id: number;
  leadId: number;
  leadCode: string;
  brand: string;
  studentName: string;
  recipientEmail: string;
  subject: string;
  status: NotificationDeliveryStatus;
  detail: string;
  punchedByLoginId: string;
  createdAt: string;
}

export interface NotificationsOverviewResponse {
  recipientEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpConfigured: boolean;
  logs: NotificationLog[];
}

export const BRAND_OPTIONS: Brand[] = ['EduSetGo', 'ESG EdTech'];

export const PRIORITY_OPTIONS: LeadPriority[] = ['Hot', 'Warm', 'Cold'];

export const STATUS_OPTIONS: LeadStatus[] = [
  'New',
  'Contacted',
  'Counseling Scheduled',
  'Enrolled',
  'Not Interested',
];

export const SOURCE_OPTIONS: string[] = [
  'Direct Referral',
  'Campus Drive',
  'WhatsApp Outreach',
  'LinkedIn',
  'Instagram / Meta',
  'Cold Call',
  'Webinar / Seminar',
  'Partner Channel',
];

export const QUALIFICATION_OPTIONS: string[] = [
  'Class 10 / 12 Student',
  'Undergraduate (UG)',
  'Graduate / Final Year',
  'Postgraduate (PG)',
  'Working Professional',
  'Parent / Guardian',
];

export const COURSE_SUGGESTIONS: Record<Brand, string[]> = {
  EduSetGo: [
    'Career Counselling & Roadmap',
    'UG / PG College Admissions',
    'Study Abroad Advisory',
    'MBA / Management Entrance Prep',
    'Skill & Placement Readiness',
  ],
  'ESG EdTech': [
    'Full-Stack Web Development',
    'Data Science & Applied AI',
    'Cloud & DevOps Engineering',
    'Digital Marketing & Growth',
    'K-12 STEM Foundation',
    'Corporate Upskilling Cohort',
  ],
};

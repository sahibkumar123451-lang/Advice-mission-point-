export type GalleryCategory =
  | 'coaching'
  | 'classroom'
  | 'activities'
  | 'events'
  | 'videos'
  | 'pdfs';

export type MediaType = 'image' | 'video' | 'pdf';

export type DailyUpdateMediaType = 'none' | 'image' | 'video' | 'pdf';

export type LearningResourceKind = 'note' | 'pdf';

export interface CoachingInfo {
  name: string;
  tagline: string;
  welcomeHeadline: string;
  welcomeSubtitle: string;
  aboutHeading: string;
  aboutDescription: string;
  classesRangeText: string;
  features?: string[];
  address: string;
  googleMapsUrl: string;
  phone: string;
  email: string;
  officeHours: string;
  heroMediaUrl?: string;
  heroMediaType?: 'image' | 'video';
  heroCaptionTitle?: string;
  heroCaptionText?: string;
}

export interface SocialLinks {
  whatsapp: string;
  instagram: string;
  facebook: string;
  youtube: string;
}

export interface TeacherProfile {
  name: string;
  roleTitle: string;
  photoUrl: string;
  photoCaption?: string;
  introduction: string;
  qualifications: string;
  experience: string;
  skills: string[];
  classesTaught: string;
  subjectsTaught: string[];
}

export interface GalleryItem {
  id: string;
  title: string;
  caption: string;
  category: GalleryCategory;
  mediaType: MediaType;
  mediaUrl: string;
  thumbnailUrl?: string;
  classLevel?: string;
  subject?: string;
  chapter?: string;
  topic?: string;
  published: boolean;
  createdAt: string;
}

export interface LearningResource {
  id: string;
  title: string;
  topicArea: string;
  resourceKind?: LearningResourceKind;
  classLevel?: string;
  subject?: string;
  chapter?: string;
  topic?: string;
  summary: string;
  content: string;
  languageNote: string;
  keyFormulas: string[];
  pdfUrl?: string;
  pdfName?: string;
  published: boolean;
  updatedAt: string;
}

export interface EnquiryItem {
  id: string;
  studentName: string;
  phoneOrEmail: string;
  message: string;
  createdAt: string;
}

export interface FeedbackRatingItem {
  id: string;
  fullName: string;
  email?: string;
  emailHash?: string;
  rating: number;
  suggestions?: string[];
  feedback: string;
  approvedForPublic?: boolean;
  createdAt: string;
}

export type PublicFeedbackItem = Pick<
  FeedbackRatingItem,
  'id' | 'fullName' | 'rating' | 'suggestions' | 'feedback' | 'approvedForPublic' | 'createdAt'
>;

export interface DailyUpdateItem {
  id: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  mediaType: DailyUpdateMediaType;
  mediaUrl?: string;
  fileName?: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudentProfile {
  id: string;
  studentId: string;
  name: string;
  classLevel: string;
  mobile: string;
  email?: string;
  avatarId?: string;
  photoUrl?: string;
  isActive: boolean;
  securitySetupCompleted?: boolean;
  securityQuestions?: string[];
  blockedReason?: string;
  passwordVersion: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export type RecoveryRequestType = 'password_reset' | 'security_recovery';
export type RecoveryRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'completed'
  | 'resolved';

export interface PasswordResetRequest {
  id: string;
  studentId: string;
  studentDocId?: string;
  studentName?: string;
  mobile: string;
  email?: string;
  identifier?: string;
  requestType?: RecoveryRequestType;
  note?: string;
  adminNote?: string;
  status: RecoveryRequestStatus;
  requestedAt: string;
  updatedAt?: string;
  resolvedAt?: string;
}

export type AccountRecoveryRequest = PasswordResetRequest;

export interface AuthAuditLogEntry {
  id: string;
  timestamp: string;
  eventType: string;
  actorRole: 'student' | 'admin' | 'anonymous';
  actorId?: string;
  identifierMasked?: string;
  success: boolean;
  detail?: string;
}

export interface AdminDashboardStats {
  totalStudents: number;
  activeStudents: number;
  suspendedStudents: number;
  securitySetupCompletedCount: number;
  pendingRecoveryRequests: number;
  totalRecoveryRequests: number;
  recentRegistrationsCount: number;
  failedAuthAlertsCount: number;
}

export interface AppSeoConfig {
  seoTitle: string;
  metaDescription: string;
  keywords: string;
  canonicalUrl: string;
  faviconUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  robotsTxt: string;
  sitemapXml: string;
  typingAssetsUrl: string;
  typingAssetsInstallUrl: string;
  appVersion: string;
  appReleaseNotes: string;
}

export interface SiteData {
  coaching: CoachingInfo;
  socialLinks: SocialLinks;
  teacher: TeacherProfile;
  gallery: GalleryItem[];
  learningHub: LearningResource[];
  dailyUpdates: DailyUpdateItem[];
  enquiries?: EnquiryItem[];
  feedbacks?: FeedbackRatingItem[];
  publicFeedbacks?: PublicFeedbackItem[];
  students?: StudentProfile[];
  appConfig?: AppSeoConfig;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

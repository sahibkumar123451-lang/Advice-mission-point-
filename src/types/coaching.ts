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
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

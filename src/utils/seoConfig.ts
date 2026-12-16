import type { AppScreen } from './navigationHistory.ts';

export interface ScreenSeoMeta {
  title: string;
  description: string;
  robots: string;
}

const PUBLIC_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1';
const PRIVATE_ROBOTS = 'noindex, nofollow';

export function getSeoMetaForScreen(screen: AppScreen, isAdminOpen = false): ScreenSeoMeta {
  if (isAdminOpen) {
    return {
      title: 'Admin Central Control — Advice Coaching Classes',
      description: 'Private management control console for Advice Coaching Classes.',
      robots: PRIVATE_ROBOTS,
    };
  }

  switch (screen) {
    case 'home':
      return {
        title: 'Advice Coaching Classes — Surendra Sir | Ramauli, Darbhanga',
        description:
          'Advice Coaching Classes by Surendra Sir in Ramauli, Darbhanga, Bihar. Concept-driven coaching for Class 6 to Class 12, study notes, PDFs, and video classes.',
        robots: PUBLIC_ROBOTS,
      };
    case 'notes-home':
      return {
        title: 'Study Notes Hub — Advice Coaching Classes | Ramauli, Darbhanga',
        description:
          'Browse downloadable PDFs, photo notes, bilingual written notes, and offline self-created notes at Advice Coaching Classes.',
        robots: PUBLIC_ROBOTS,
      };
    case 'pdf-notes':
      return {
        title: 'PDF Study Material — Advice Coaching Classes | Surendra Sir',
        description:
          'Download chapter-wise study PDFs prepared by Surendra Sir for Class 6 to Class 12 at Advice Coaching Classes, Darbhanga.',
        robots: PUBLIC_ROBOTS,
      };
    case 'photo-notes':
      return {
        title: 'Classroom Photo Notes — Advice Coaching Classes | Ramauli',
        description:
          'Visual board notes, diagrams, and classroom study photos from Advice Coaching Classes, Ramauli, Darbhanga.',
        robots: PUBLIC_ROBOTS,
      };
    case 'written-notes':
      return {
        title: 'Written Study Notes — Advice Coaching Classes | Surendra Sir',
        description:
          'Structured chapter-wise written notes and formulas in Hindi and English by Surendra Sir, Advice Coaching Classes.',
        robots: PUBLIC_ROBOTS,
      };
    case 'videos':
      return {
        title: 'Video Classes — Advice Coaching Classes | Surendra Sir',
        description:
          'Watch classroom explanations and topic-wise educational videos from Advice Coaching Classes, Ramauli, Darbhanga.',
        robots: PUBLIC_ROBOTS,
      };
    case 'updates':
      return {
        title: 'Daily Updates & Notices — Advice Coaching Classes | Darbhanga',
        description:
          'Latest batch schedules, weekly test updates, and classroom announcements from Advice Coaching Classes, Ramauli.',
        robots: PUBLIC_ROBOTS,
      };
    case 'about':
      return {
        title: 'About Surendra Sir & Institute — Advice Coaching Classes',
        description:
          'Learn about Advice Coaching Classes in Ramauli, Darbhanga, led by Surendra Sir (M.A. P.S., ITI, CITS Electrician) with 8+ years of experience.',
        robots: PUBLIC_ROBOTS,
      };
    case 'terms':
      return {
        title: 'Terms & Conditions — Advice Coaching Classes',
        description:
          'Terms and conditions governing use of the Advice Coaching Classes web app and study materials.',
        robots: PUBLIC_ROBOTS,
      };
    case 'privacy':
      return {
        title: 'Privacy Policy — Advice Coaching Classes',
        description:
          'Privacy policy detailing local device storage and cloud-synced coaching data on Advice Coaching Classes.',
        robots: PUBLIC_ROBOTS,
      };
    case 'self-create-notes':
    case 'document-editor':
    case 'student-profile':
    case 'settings':
      return {
        title: `${screen === 'student-profile' ? 'Student Profile' : screen === 'settings' ? 'App Settings' : 'Personal Study Notes'} — Advice Coaching Classes`,
        description: 'Personal offline workspace inside the Advice Coaching Classes app.',
        robots: PRIVATE_ROBOTS,
      };
  }
}

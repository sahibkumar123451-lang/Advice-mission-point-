import type { AppSeoConfig, SiteData } from '../types/coaching.ts';

export const DEFAULT_APP_SEO_CONFIG: AppSeoConfig = {
  seoTitle: 'Advice Coaching Classes — Surendra Sir | Ramauli, Darbhanga',
  metaDescription:
    'Advice Coaching Classes by Surendra Sir in Ramauli, Darbhanga, Bihar. Concept-driven coaching for Class 6 to Class 12, Class 12 English notes, video classes, and offline study PDFs.',
  keywords:
    'Advice Coaching Classes, Surendra Sir, Coaching in Ramauli Darbhanga, Best Coaching in Darbhanga, Class 12 English Notes Darbhanga, Class 6 to 12 Coaching Ramauli Bihar',
  canonicalUrl: 'https://advice-coaching-classes.vercel.app/',
  faviconUrl: '/favicon-512x512.png',
  ogTitle: 'Advice Coaching Classes — Surendra Sir | Ramauli, Darbhanga',
  ogDescription:
    'TO STRUGGLE, TAKE SUCCESS. Academic coaching for Class 6 to Class 12 by Surendra Sir in Ramauli, Darbhanga with Class 12 English chapter-wise notes, PDFs, and videos.',
  ogImageUrl: 'https://advice-coaching-classes.vercel.app/logo.png',
  robotsTxt: `User-agent: *\nAllow: /\n\nSitemap: https://advice-coaching-classes.vercel.app/sitemap.xml\n`,
  sitemapXml: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://advice-coaching-classes.vercel.app/</loc>\n    <lastmod>2026-12-02</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`,
  typingAssetsUrl: '',
  typingAssetsInstallUrl: '',
  appVersion: '2.1.0',
  appReleaseNotes:
    'Student Login & Private Dashboard, Default Navy Blue / Dark / Light Appearance, Hindi & English Switching, Offline Note Isolation, and Updated Settings Hub.',
};

export const DEFAULT_SITE_DATA: SiteData = {
  coaching: {
    name: 'Advice Coaching Classes',
    tagline: 'TO STRUGGLE, TAKE SUCCESS.',
    welcomeHeadline: 'Advice Coaching Classes',
    welcomeSubtitle: '',
    aboutHeading: 'About Advice Coaching Classes',
    aboutDescription: '',
    classesRangeText: 'Class 6 to Class 12',
    features: [],
    address: 'Ramauli, Darbhanga',
    googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Ramauli+Darbhanga',
    phone: '',
    email: '',
    officeHours: '',
    heroMediaUrl: '',
    heroMediaType: 'image',
    heroCaptionTitle: '',
    heroCaptionText: '',
  },
  socialLinks: {
    whatsapp: '',
    instagram: '',
    facebook: '',
    youtube: '',
  },
  teacher: {
    name: 'Surendra Sir',
    roleTitle: 'Founder & Teacher',
    photoUrl: '',
    photoCaption: '',
    introduction: '',
    qualifications: 'M.A. (P.S.), ITI, CITS (Electrician)',
    experience: '8 years',
    skills: [],
    classesTaught: 'Class 6 to Class 12',
    subjectsTaught: [],
  },
  gallery: [],
  learningHub: [],
  dailyUpdates: [],
  enquiries: [],
  feedbacks: [],
  publicFeedbacks: [],
  appConfig: { ...DEFAULT_APP_SEO_CONFIG },
};

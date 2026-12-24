import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle,
  Compass,
  Facebook,
  GraduationCap,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Sparkles,
  Target,
  UserCheck,
  Youtube,
} from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import { normalizeExternalUrl, normalizeWhatsAppUrl } from '../../utils/coachingLogic';
import { ResilientImage } from '../ResilientImage';

interface AboutScreenProps {
  siteData: SiteData;
  t: TranslationBundle;
  onBack?: () => void;
}

type AboutSectionKey =
  | 'about_us'
  | 'our_vision'
  | 'teaching_approach'
  | 'why_choose_us'
  | 'meet_teacher'
  | 'meet_developer'
  | 'our_motto'
  | 'contact_location'
  | null;

export function AboutScreen({ siteData, onBack }: AboutScreenProps) {
  const [activeSection, setActiveSection] = useState<AboutSectionKey>(null);

  const teacherPhoto = siteData.teacher.photoUrl?.trim() || '';
  const mapsUrl = normalizeExternalUrl(
    siteData.coaching.googleMapsUrl ||
      'https://www.google.com/maps/search/?api=1&query=Ramauli+Darbhanga',
  );
  const phoneVal = siteData.coaching.phone?.trim() || '';

  const whatsappUrl = normalizeWhatsAppUrl(siteData.socialLinks.whatsapp || '');
  const instagramUrl = normalizeExternalUrl(siteData.socialLinks.instagram || '');
  const facebookUrl = normalizeExternalUrl(siteData.socialLinks.facebook || '');
  const youtubeUrl = normalizeExternalUrl(siteData.socialLinks.youtube || '');
  const emailUrl = siteData.coaching.email ? `mailto:${siteData.coaching.email}` : '';

  const cardsList = [
    {
      id: 'about_us' as AboutSectionKey,
      title: 'About Us',
      subtitle: 'Introduction & Overview',
      icon: BookOpen,
      color: 'from-blue-600/20 to-blue-900/20 text-sky-400',
    },
    {
      id: 'our_vision' as AboutSectionKey,
      title: 'Our Vision',
      subtitle: 'Core Mission & Goals',
      icon: Target,
      color: 'from-teal-600/20 to-teal-900/20 text-teal-400',
    },
    {
      id: 'teaching_approach' as AboutSectionKey,
      title: 'Teaching Approach',
      subtitle: 'How We Educate',
      icon: Compass,
      color: 'from-indigo-600/20 to-indigo-900/20 text-indigo-400',
    },
    {
      id: 'why_choose_us' as AboutSectionKey,
      title: 'Why Choose Us',
      subtitle: 'Key Strengths',
      icon: CheckCircle,
      color: 'from-emerald-600/20 to-emerald-900/20 text-emerald-400',
    },
    {
      id: 'meet_teacher' as AboutSectionKey,
      title: 'Meet Our Teacher',
      subtitle: 'Surendra Sir',
      icon: GraduationCap,
      color: 'from-amber-600/20 to-amber-900/20 text-amber-400',
    },
    {
      id: 'meet_developer' as AboutSectionKey,
      title: 'Website Developer',
      subtitle: 'Hariom Kumar (First Student)',
      icon: Award,
      color: 'from-cyan-600/20 to-cyan-900/20 text-cyan-400',
    },
    {
      id: 'our_motto' as AboutSectionKey,
      title: 'Our Motto',
      subtitle: 'TO Struggle, Take Success',
      icon: Sparkles,
      color: 'from-purple-600/20 to-purple-900/20 text-purple-400',
    },
    {
      id: 'contact_location' as AboutSectionKey,
      title: 'Contact & Location',
      subtitle: 'Address & Maps',
      icon: MapPin,
      color: 'from-rose-600/20 to-rose-900/20 text-rose-400',
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--acc-bg)] text-[var(--acc-text)] flex flex-col justify-between selection:bg-[#38BDF8]/30 pb-20">
      <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6">

        {/* ICON-ONLY BACK BUTTON HEADER (no "Back" text) */}
        <div className="flex items-center gap-3 pb-3 border-b border-[var(--acc-border)]">
          <button
            type="button"
            onClick={() => {
              if (activeSection !== null) {
                setActiveSection(null);
              } else {
                onBack?.();
              }
            }}
            aria-label="पीछे जाएं"
            className="w-10 h-10 rounded-full inline-flex items-center justify-center bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-[var(--acc-accent)] cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="font-display text-base sm:text-lg font-bold text-[var(--acc-text)] truncate">
            {activeSection === null ? 'About' : cardsList.find((c) => c.id === activeSection)?.title || 'About'}
          </span>
        </div>

        {/* 1. INITIAL SCREEN: CLICKABLE MENU CARDS */}
        {activeSection === null && (
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
            {cardsList.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id || 'card'}
                  type="button"
                  onClick={() => setActiveSection(card.id)}
                  className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] overflow-hidden text-left transition-transform active:scale-[0.99] cursor-pointer shadow-lg group"
                >
                  <div className="h-full bg-[var(--acc-card)] group-hover:bg-[var(--acc-secondary)] p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors">
                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${card.color} border border-[var(--acc-border)] flex items-center justify-center group-hover:scale-110 transition-transform`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="font-display text-base sm:text-lg font-bold text-[var(--acc-text)] group-hover:text-[var(--acc-accent)] transition-colors">
                        {card.title}
                      </h2>
                      <p className="text-xs text-[var(--acc-muted)] line-clamp-1">
                        {card.subtitle}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* CARD 1 – ABOUT US DETAIL */}
        {activeSection === 'about_us' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--acc-text)]">
                About Advice Coaching Classes
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[var(--acc-muted)]">
                Advice Coaching Classes एक शिक्षण संस्थान है, जिसका उद्देश्य विद्यार्थियों को सरल और प्रभावी तरीके से शिक्षा प्रदान करना है। हमारा प्रयास है कि विद्यार्थी विषयों को अच्छी तरह समझें और अपनी पढ़ाई में आत्मविश्वास के साथ आगे बढ़ें।
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-sky-400 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <h3 className="text-xs font-semibold text-[var(--acc-muted)] uppercase">Classes</h3>
                <p className="font-display text-base font-bold text-[var(--acc-text)]">6 to 12</p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-400 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <h3 className="text-xs font-semibold text-[var(--acc-muted)] uppercase">Main Focus</h3>
                <p className="font-display text-base font-bold text-[var(--acc-text)]">English</p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </div>
                <h3 className="text-xs font-semibold text-[var(--acc-muted)] uppercase">Location</h3>
                <p className="font-display text-base font-bold text-[var(--acc-text)]">Ramauli, Darbhanga, Bihar</p>
              </div>
            </div>
          </div>
        )}

        {/* CARD 2 – OUR VISION DETAIL */}
        {activeSection === 'our_vision' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--acc-text)]">
                Our Vision
              </h1>
              <div className="p-5 rounded-2xl bg-gradient-to-r from-sky-500/15 via-sky-500/5 to-transparent border border-sky-500/30">
                <p className="font-display text-lg sm:text-xl font-bold text-sky-300 italic">
                  &ldquo;शिक्षा से उज्ज्वल भविष्य&rdquo;
                </p>
              </div>
              <p className="text-sm sm:text-base leading-relaxed text-[var(--acc-muted)]">
                हमारा लक्ष्य विद्यार्थियों को अच्छी शिक्षा, सही मार्गदर्शन और आत्मविश्वास के साथ आगे बढ़ने का अवसर देना है।
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-400 flex items-center justify-center">
                  <Target className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-bold text-[var(--acc-text)]">Better Learning</h3>
                <p className="text-xs text-[var(--acc-muted)]">बेहतर तरीके से सीखना।</p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-sky-400 flex items-center justify-center">
                  <UserCheck className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-bold text-[var(--acc-text)]">Student Confidence</h3>
                <p className="text-xs text-[var(--acc-muted)]">विद्यार्थियों का आत्मविश्वास बढ़ाना।</p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-bold text-[var(--acc-text)]">Bright Future</h3>
                <p className="text-xs text-[var(--acc-muted)]">उज्ज्वल भविष्य की दिशा में आगे बढ़ना।</p>
              </div>
            </div>
          </div>
        )}

        {/* CARD 3 – TEACHING APPROACH DETAIL */}
        {activeSection === 'teaching_approach' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--acc-text)]">
                Our Teaching Approach
              </h1>
              <p className="text-sm text-sky-300 font-medium">हम कैसे पढ़ाते हैं?</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-3 shadow-md">
                <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-sky-400 flex items-center justify-center font-bold">
                  01
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--acc-text)]">Concept Clarity</h3>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  विषयों को सरल तरीके से समझाना।
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-3 shadow-md">
                <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-400 flex items-center justify-center font-bold">
                  02
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--acc-text)]">Easy Learning</h3>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  कठिन बातों को आसान भाषा में बताना।
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-3 shadow-md">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center font-bold">
                  03
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--acc-text)]">Regular Practice</h3>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  अभ्यास के माध्यम से समझ मजबूत करना।
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-3 shadow-md">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center font-bold">
                  04
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--acc-text)]">Exam Preparation</h3>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  परीक्षा की तैयारी में मार्गदर्शन देना।
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CARD 4 – WHY CHOOSE US DETAIL */}
        {activeSection === 'why_choose_us' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--acc-text)]">
                Why Choose Us?
              </h1>
              <p className="text-sm text-sky-300 font-medium">Advice Coaching Classes क्यों?</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <CheckCircle className="w-6 h-6 text-emerald-400" />
                <h3 className="font-display text-base font-bold text-[var(--acc-text)] pt-1">Teacher Guidance</h3>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  शिक्षक द्वारा सही मार्गदर्शन।
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <CheckCircle className="w-6 h-6 text-sky-400" />
                <h3 className="font-display text-base font-bold text-[var(--acc-text)] pt-1">Simple Learning</h3>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  सरल तरीके से पढ़ाई।
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <CheckCircle className="w-6 h-6 text-indigo-400" />
                <h3 className="font-display text-base font-bold text-[var(--acc-text)] pt-1">Concept Focus</h3>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  विषयों की अच्छी समझ पर ध्यान।
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 space-y-2 shadow-md">
                <CheckCircle className="w-6 h-6 text-amber-400" />
                <h3 className="font-display text-base font-bold text-[var(--acc-text)] pt-1">Practice Based Learning</h3>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  अभ्यास के माध्यम से सीखना।
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CARD 5 – MEET OUR TEACHER DETAIL */}
        {activeSection === 'meet_teacher' && (
          <div className="space-y-6 animate-fadeIn">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--acc-text)]">
              Meet Our Teacher
            </h1>

            <div className="rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center shadow-xl">
              <div className="md:col-span-4 flex justify-center">
                <div className="aspect-[4/5] w-full max-w-[220px] rounded-2xl overflow-hidden border border-[var(--acc-border)] bg-slate-900 shadow-md">
                  {teacherPhoto ? (
                    <ResilientImage
                      src={teacherPhoto}
                      alt="Surendra Sir"
                      className="w-full h-full object-cover"
                      fallbackLabel="Surendra Sir"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <GraduationCap className="w-12 h-12 text-sky-400" />
                    </div>
                  )}
                </div>
              </div>

              <div className="md:col-span-8 space-y-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    8 Years Experience
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--acc-text)]">
                    Surendra Sir
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="p-3.5 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)]">
                    <span className="text-[11px] text-[var(--acc-muted)] block uppercase">Qualifications</span>
                    <span className="font-semibold text-[var(--acc-text)] text-sm">M.A., ITI, CITS Electrician</span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)]">
                    <span className="text-[11px] text-[var(--acc-muted)] block uppercase">Main Subject</span>
                    <span className="font-semibold text-[var(--acc-text)] text-sm">English (Class 6 to 12)</span>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  Dedicated academic mentorship helping students build strong English grammar, literature comprehension, and exam confidence.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CARD – ABOUT DEVELOPER DETAIL */}
        {activeSection === 'meet_developer' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                <Award className="w-3.5 h-3.5" />
                <span>Website Developer &amp; First Student</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--acc-text)]">
                About Website Developer — Hariom Kumar
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[var(--acc-muted)]">
                यह आधिकारिक वेबसाइट व PWA एप्लिकेशन <strong className="text-white">हरिओम कुमार (Hariom Kumar)</strong> द्वारा डिज़ाइन और विकसित की गई है। वे सुरेंद्र सर के सबसे पहले छात्र (first student) हैं, जिन्होंने गुरु-शिष्य परंपरा और संस्थान के गौरव को आगे बढ़ाने के लिए इस संपूर्ण डिजिटल प्लेटफॉर्म का निर्माण किया है।
              </p>
            </div>

            {/* Quick Fact Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="p-4 rounded-2xl bg-[var(--acc-card)] border border-sky-500/25 space-y-1.5 shadow-md">
                <span className="text-[11px] font-bold text-sky-400 uppercase tracking-wide">Identity &amp; Relation</span>
                <h3 className="font-display text-base font-bold text-[var(--acc-text)]">First Student</h3>
                <p className="text-xs text-[var(--acc-muted)]">सुरेंद्र सर के सबसे पहले छात्र</p>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--acc-card)] border border-emerald-500/25 space-y-1.5 shadow-md">
                <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wide">Matric Result</span>
                <h3 className="font-display text-base font-bold text-[var(--acc-text)]">387 Marks</h3>
                <p className="text-xs text-[var(--acc-muted)]">कक्षा 10वीं बोर्ड परीक्षा (1st Div)</p>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--acc-card)] border border-amber-500/25 space-y-1.5 shadow-md">
                <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wide">Current Class</span>
                <h3 className="font-display text-base font-bold text-[var(--acc-text)]">11th Commerce</h3>
                <p className="text-xs text-[var(--acc-muted)]">बिहार बोर्ड (BSEB)</p>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--acc-card)] border border-purple-500/25 space-y-1.5 shadow-md">
                <span className="text-[11px] font-bold text-purple-400 uppercase tracking-wide">Next Milestone</span>
                <h3 className="font-display text-base font-bold text-[var(--acc-text)]">Board Feb 2028</h3>
                <p className="text-xs text-[var(--acc-muted)]">2027 में 12वीं, Feb 2028 परीक्षा</p>
              </div>
            </div>

            {/* Question-Answer Explanations */}
            <div className="rounded-3xl border border-cyan-500/30 bg-[var(--acc-card)] p-6 sm:p-8 space-y-6 shadow-xl">
              <div className="space-y-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--acc-text)] flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-cyan-400 shrink-0" />
                  <span>हरिओम कुमार कौन है और सुरेंद्र सर का कौन है?</span>
                </h2>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed pl-7">
                  हरिओम कुमार (Hariom Kumar) Advice Coaching Classes की वेबसाइट के आधिकारिक निर्माता और डेवलपर हैं। सुरेंद्र सर के साथ उनका संबंध गुरु और शिष्य का है—वे सुरेंद्र सर के सबसे पहले छात्र (first student) हैं।
                </p>
              </div>

              <div className="pt-4 border-t border-[var(--acc-border)] space-y-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--acc-text)] flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-teal-400 shrink-0" />
                  <span>हरिओम कुमार क्या पढ़ाई कर रहा है?</span>
                </h2>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed pl-7">
                  हरिओम कुमार वर्तमान में बिहार विद्यालय परीक्षा समिति (BSEB) से कक्षा 11वीं (Commerce stream) में पढ़ाई कर रहे हैं। उन्होंने अपनी मैट्रिक (10वीं) बोर्ड परीक्षा में 387 अंक (First Division) प्राप्त किए थे। वे वर्ष 2027 में कक्षा 12वीं में जाएंगे और फरवरी 2028 में अपनी 12वीं की बिहार बोर्ड परीक्षा देंगे।
                </p>
              </div>

              <div className="pt-4 border-t border-[var(--acc-border)] space-y-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--acc-text)] flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
                  <span>Advice Coaching Classes PWA की खूबियाँ</span>
                </h2>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed pl-7">
                  हरिओम कुमार ने इस वेबसाइट में 100% ऑफ़लाइन PWA क्षमता, डिजिटल नोटबुक व सेल्फ नोट्स एडिटर, मोबाइल कैमरा OCR (फोटो से टेक्स्ट स्कैन), एडमिन मैनेजमेंट सिस्टम, डार्क/नेवी/लाइट थीम, और हाई-स्पीड परफॉर्मेंस को एकीकृत किया है।
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CARD 6 – OUR MOTTO DETAIL */}
        {activeSection === 'our_motto' && (
          <div className="space-y-6 animate-fadeIn">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--acc-text)]">
              Our Motto
            </h1>

            <div className="rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-8 sm:p-12 text-center space-y-6 shadow-2xl relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(168,85,247,0.12),transparent_70%)] pointer-events-none" />

              <div className="w-16 h-16 rounded-2xl bg-purple-500/20 border border-purple-500/40 text-purple-400 flex items-center justify-center mx-auto shadow-inner">
                <Sparkles className="w-8 h-8" />
              </div>

              <div className="space-y-2 relative z-10">
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-[var(--acc-text)] tracking-tight italic">
                  &ldquo;TO Struggle, Take Success&rdquo;
                </h2>
                <p className="text-base sm:text-lg font-semibold text-[var(--acc-accent)]">
                  &ldquo;संघर्ष करो, सफलता प्राप्त करो।&rdquo;
                </p>
              </div>

              <p className="text-xs sm:text-sm text-[var(--acc-muted)] max-w-md mx-auto relative z-10 leading-relaxed">
                Kadi mehnat aur sahi disha hi safalta ki kunji hai. Lagataar prayas aur dradh sankalp ke sath apne lakshya ki ore badhein.
              </p>
            </div>
          </div>
        )}

        {/* CARD 7 – CONTACT & LOCATION DETAIL */}
        {activeSection === 'contact_location' && (
          <div className="space-y-6 animate-fadeIn">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--acc-text)]">
              Contact & Location
            </h1>

            <div className="rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 sm:p-8 space-y-6 shadow-xl">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center justify-center shrink-0">
                  <MapPin className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-bold text-[var(--acc-text)]">Advice Coaching Classes</h3>
                  <p className="text-sm text-[var(--acc-muted)]">Ramauli, Darbhanga, Bihar</p>
                </div>
              </div>

              {phoneVal && (
                <div className="pt-4 border-t border-[var(--acc-border)] flex items-center gap-3 text-sm">
                  <span className="text-[var(--acc-muted)] font-medium">Contact Number:</span>
                  <a href={`tel:${phoneVal}`} className="text-sky-400 font-bold hover:underline tabular-nums">
                    {phoneVal}
                  </a>
                </div>
              )}

              {/* Social Channels with Clickable Icons */}
              <div className="pt-4 border-t border-[var(--acc-border)] space-y-3">
                <p className="text-xs font-semibold text-blue-300 uppercase tracking-wider">
                  Official Channels & Socials
                </p>
                <div className="flex items-center gap-4 flex-wrap">
                  {emailUrl && (
                    <a
                      href={emailUrl}
                      aria-label="Email"
                      className="w-11 h-11 rounded-full bg-blue-600/20 hover:bg-blue-600/40 border border-blue-500/30 flex items-center justify-center text-blue-300 hover:text-[var(--acc-text)] transition-all cursor-pointer shadow-md hover:scale-110"
                    >
                      <Mail className="w-5 h-5" />
                    </a>
                  )}
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="WhatsApp"
                      className="w-11 h-11 rounded-full bg-teal-600/20 hover:bg-teal-600/40 border border-teal-500/30 flex items-center justify-center text-teal-300 hover:text-[var(--acc-text)] transition-all cursor-pointer shadow-md hover:scale-110"
                    >
                      <MessageCircle className="w-5 h-5" />
                    </a>
                  )}
                  {facebookUrl && (
                    <a
                      href={facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook"
                      className="w-11 h-11 rounded-full bg-blue-700/20 hover:bg-blue-700/40 border border-blue-600/30 flex items-center justify-center text-blue-400 hover:text-[var(--acc-text)] transition-all cursor-pointer shadow-md hover:scale-110"
                    >
                      <Facebook className="w-5 h-5" />
                    </a>
                  )}
                  {youtubeUrl && (
                    <a
                      href={youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="YouTube"
                      className="w-11 h-11 rounded-full bg-red-600/20 hover:bg-red-600/40 border border-red-500/30 flex items-center justify-center text-red-400 hover:text-[var(--acc-text)] transition-all cursor-pointer shadow-md hover:scale-110"
                    >
                      <Youtube className="w-5 h-5" />
                    </a>
                  )}
                  {instagramUrl && (
                    <a
                      href={instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram"
                      className="w-11 h-11 rounded-full bg-pink-600/20 hover:bg-pink-600/40 border border-pink-500/30 flex items-center justify-center text-pink-400 hover:text-[var(--acc-text)] transition-all cursor-pointer shadow-md hover:scale-110"
                    >
                      <Instagram className="w-5 h-5" />
                    </a>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--acc-border)]">
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center w-full h-12 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#09142A] text-sm font-bold shadow-lg transition-colors cursor-pointer"
                >
                  Open in Google Maps
                </a>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Footer: Created by Hariom Kumar */}
      <footer className="mt-12 border-t border-[var(--acc-border)] bg-[var(--acc-footer)] py-6 text-center space-y-2">
        <p className="font-display text-sm font-bold text-[var(--acc-text)] tracking-tight">
          Advice Coaching Classes
        </p>
        <p className="text-xs text-[var(--acc-muted)] font-medium">
          Created by <span className="text-[#38BDF8] font-bold">Hariom Kumar</span> — Website Developer (First Student of Surendra Sir · Class 11th Commerce, BSEB · 387 Marks in Matric)
        </p>
        <p className="text-[11px] text-slate-500">
          Ramauli, Darbhanga, Bihar ·{' '}
          <a
            href="https://advicecoachingclasses.vercel.app/"
            className="text-sky-400 hover:underline"
          >
            advicecoachingclasses.vercel.app
          </a>
        </p>
      </footer>
    </div>
  );
}

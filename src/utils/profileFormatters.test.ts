import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCleanCoachingAbout,
  getCleanTeacherBio,
  getCleanTeacherExperience,
  getCleanTeacherName,
  getCleanTeacherQualifications,
} from './profileFormatters';

test('profile formatters strip legacy placeholders and emoji walls while respecting clean admin edits', () => {
  assert.equal(getCleanTeacherName({ name: 'Mentor Name : Surendra Kumar' }), 'Surendra Sir');
  assert.equal(getCleanTeacherName({ name: 'Surendra Sir' }), 'Surendra Sir');

  assert.equal(
    getCleanTeacherExperience({ experience: '8+ Years of Classroom Teaching & Mentorship (Placeholder)' }),
    '8+ Years',
  );
  assert.equal(getCleanTeacherExperience({ experience: '9 Years' }), '9 Years');

  assert.equal(
    getCleanTeacherQualifications({ qualifications: 'MA (PS) , ITI , CITS (electrician)' }),
    'MA (PS), ITI, CITS (Electrician)',
  );

  const sanitizedBio = getCleanTeacherBio({ introduction: '🌟 WELCOME TO Advice Coaching Classes 🌟\n━━━━' });
  assert.equal(sanitizedBio.includes('🌟'), false);
  assert.equal(sanitizedBio.includes('Ramauli, Darbhanga'), true);

  assert.equal(getCleanTeacherBio({ introduction: 'Custom clean bio text' }), 'Custom clean bio text');
  assert.equal(
    getCleanCoachingAbout({ aboutDescription: '🌟 ABOUT US 🌟\n━━━━━━' }).includes('Advice Coaching Classes'),
    true,
  );
});

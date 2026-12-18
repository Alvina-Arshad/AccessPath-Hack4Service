import { describe, expect, it } from 'vitest';
import { analyzeJourney } from '../accessibilityEngine';
import { DEFAULT_PROFILE } from '../requirements';
import { buildJourneyFromExtraction, extractFromText, refreshGaps, SAMPLE_TEXTS, splitSentences } from '../textIntelligence';

describe('real-world text intelligence', () => {
  it('splits sentences and keeps exact source offsets', () => {
    const text = 'First line here.\nSecond sentence. Third one!\n\n4. A list item';
    const s = splitSentences(text);
    expect(s.map((x) => x.text)).toEqual(['First line here.', 'Second sentence.', 'Third one!', '4. A list item']);
    for (const x of s) expect(text.slice(x.start, x.end)).toBe(x.text);
  });

  it('extracts stated conditions from the sample examination notice', () => {
    const r = extractFromText(SAMPLE_TEXTS[0].text, DEFAULT_PROFILE);
    const has = (req: string, status: string) => r.findings.some((f) => f.requirementId === req && f.status === status);
    expect(r.activityType).toBe('examination');
    expect(has('step_free_access', 'unavailable')).toBe(true);
    expect(has('written_announcements', 'unavailable')).toBe(true);
    expect(has('screen_reader_documents', 'unavailable')).toBe(true);
    expect(r.numbers.find((n) => n.kind === 'wait')?.value).toBe(40);
    expect(r.numbers.find((n) => n.kind === 'walk')?.value).toBe(350);
    expect(r.contacts.some((c) => c.kind === 'email')).toBe(true);
    expect(r.contacts.some((c) => c.kind === 'deadline')).toBe(true);
  });

  it('flags missing information and generates questions instead of assuming accessibility', () => {
    const r = extractFromText('Your appointment is at 10:00 in Room 4.', DEFAULT_PROFILE);
    expect(r.missing.map((m) => m.requirementId)).toContain('step_free_access');
    expect(r.questions.length).toBeGreaterThan(0);
    const j = buildJourneyFromExtraction(r, { title: '', organization: '', profile: DEFAULT_PROFILE, addAskAbout: false, isSample: false });
    const a = analyzeJourney(j, DEFAULT_PROFILE);
    expect(a.status).toBe('verification');
    expect(a.counts.blocking).toBe(0);
  });

  it('handles negation', () => {
    const r = extractFromText('There is no lift and no seating in the hall.');
    expect(r.findings.find((f) => f.requirementId === 'step_free_access')?.status).toBe('unavailable');
    expect(r.findings.find((f) => f.requirementId === 'seating')?.status).toBe('unavailable');
  });

  it('treats an offered alternative as an accommodation, not as the standard pathway', () => {
    const r = extractFromText('The main entrance has stairs, but a step-free side entrance is available.');
    expect(r.findings.some((f) => f.requirementId === 'step_free_access' && f.kind === 'attribute' && f.status === 'unavailable')).toBe(true);
    expect(r.findings.some((f) => f.requirementId === 'step_free_access' && f.kind === 'accommodation')).toBe(true);
  });

  it('user corrections are respected: excluded findings disappear from the journey', () => {
    const r = extractFromText(SAMPLE_TEXTS[0].text, DEFAULT_PROFILE);
    const stairs = r.findings.find((f) => f.requirementId === 'step_free_access')!;
    stairs.include = false;
    refreshGaps(r, DEFAULT_PROFILE);
    expect(r.missing.map((m) => m.requirementId)).toContain('step_free_access');
    const j = buildJourneyFromExtraction(r, { title: 'T', organization: 'O', profile: DEFAULT_PROFILE, addAskAbout: false, isSample: true });
    expect(j.stages.flatMap((s) => s.attributes).some((a) => a.requirementId === 'step_free_access')).toBe(false);
  });

  it('conflicting statements become "unknown" rather than guessing', () => {
    const r = extractFromText('The building has a lift.\nThe lift is out of service.');
    const j = buildJourneyFromExtraction(r, { title: 'T', organization: 'O', profile: DEFAULT_PROFILE, addAskAbout: false, isSample: false });
    const attr = j.stages.flatMap((s) => s.attributes).find((a) => a.requirementId === 'step_free_access');
    expect(attr?.status).toBe('unknown');
    expect(attr?.note).toMatch(/Conflicting/);
  });

  it('every sample text builds a journey the engine can analyze', () => {
    for (const s of SAMPLE_TEXTS) {
      const r = extractFromText(s.text, DEFAULT_PROFILE);
      const j = buildJourneyFromExtraction(r, { title: '', organization: '', profile: DEFAULT_PROFILE, addAskAbout: true, isSample: true });
      expect(j.stages.length).toBeGreaterThanOrEqual(4);
      expect(() => analyzeJourney(j, DEFAULT_PROFILE)).not.toThrow();
    }
  });
});

describe('v2 extraction behaviour', () => {
  it('treats hedged availability as unknown, never confirmed', () => {
    const r = extractFromText('A quiet room may be available, subject to availability.');
    const f = r.findings.find((x) => x.requirementId === 'quiet_environment');
    expect(f?.status).toBe('unknown');
  });
  it('detects negation after the phrase', () => {
    const r = extractFromText('Accessible parking close to the entrance is not available.');
    expect(r.findings.find((x) => x.requirementId === 'reduced_walking')?.status).toBe('unavailable');
  });
  it('extracts several requirements from one sentence', () => {
    const r = extractFromText('There is no lift, names are called out over the speakers, and papers are only provided in printed form.');
    const ids = r.findings.map((f) => `${f.requirementId}:${f.status}`);
    expect(ids).toEqual(expect.arrayContaining(['step_free_access:unavailable', 'written_announcements:unavailable', 'screen_reader_documents:unavailable']));
  });
  it('never infers accessibility from silence', () => {
    const r = extractFromText('Your interview is with the hiring panel. Please bring photo ID.');
    expect(r.findings.filter((f) => f.status === 'confirmed' && f.requirementId === 'step_free_access')).toHaveLength(0);
  });
});

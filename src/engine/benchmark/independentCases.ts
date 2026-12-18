import type { ExtractionCase } from './cases';

/**
 * Independent final-evaluation set for text extraction (v2 rules).
 *
 * Written on 2026-12-18 BEFORE any v2 rule changes, by the same developer who
 * wrote the rules (so it is not fully blind). It is frozen: rules must not be
 * tuned against these cases. Its result is reported once, as measured.
 */
export const INDEPENDENT_EXTRACTION_CASES: ExtractionCase[] = [
  { id: 'I01', text: 'Please be aware that the building has no lift and the exam room is on the second floor.', expected: [{ req: 'step_free_access', status: 'unavailable' }] },
  { id: 'I02', text: 'Step-free access is available through the car park entrance at the back of the building.', expected: [{ req: 'step_free_access', status: 'alternative' }] },
  { id: 'I03', text: 'The front door is reached by climbing six steps.', expected: [{ req: 'step_free_access', status: 'unavailable' }] },
  { id: 'I04', text: 'An elevator serves all floors.', expected: [{ req: 'step_free_access', status: 'confirmed' }] },
  { id: 'I05', text: 'When it is your turn, a member of staff will shout your name in the waiting area.', expected: [{ req: 'written_announcements', status: 'unavailable' }] },
  { id: 'I06', text: 'Ticket numbers are displayed on monitors in the waiting hall.', expected: [{ req: 'written_announcements', status: 'confirmed' }] },
  { id: 'I07', text: 'The welcome talk will not be subtitled.', expected: [{ req: 'captioned_instructions', status: 'unavailable' }] },
  { id: 'I08', text: 'A sign language interpreter can be arranged if you tell us at least a week before.', expected: [{ req: 'captioned_instructions', status: 'alternative' }] },
  { id: 'I09', text: 'The waiting room tends to be loud and busy in the mornings.', expected: [{ req: 'quiet_environment', status: 'unavailable' }] },
  { id: 'I10', text: 'A low-stimulus room is available for anyone who needs a break.', expected: [{ req: 'quiet_environment', status: 'confirmed' }] },
  { id: 'I11', text: 'There is no seating in the registration area, so you may have to stand for up to 30 minutes.', expected: [{ req: 'seating', status: 'unavailable' }, { req: 'avoid_standing', status: 'unavailable' }] },
  { id: 'I12', text: 'Chairs are provided while you wait to be called.', expected: [{ req: 'seating', status: 'confirmed' }] },
  { id: 'I13', text: 'The reception counter is quite high and there is no lowered section.', expected: [{ req: 'accessible_desk', status: 'unavailable' }] },
  { id: 'I14', text: 'An accessible toilet is located next to the main hall.', expected: [{ req: 'accessible_restroom', status: 'confirmed' }] },
  { id: 'I15', text: 'There are no accessible toilets in the building.', expected: [{ req: 'accessible_restroom', status: 'unavailable' }] },
  { id: 'I16', text: 'The nearest bus stop is about a 15-minute walk away, and parking on site is not possible.', expected: [{ req: 'reduced_walking', status: 'unavailable' }] },
  { id: 'I17', text: 'If you have questions, you can only contact us by phone during office hours.', expected: [{ req: 'text_communication', status: 'unavailable' }] },
  { id: 'I18', text: 'Questions can also be sent to us by email at any time.', expected: [{ req: 'text_communication', status: 'confirmed' }] },
  { id: 'I19', text: 'The exact start time may change on the day depending on the number of candidates.', expected: [{ req: 'predictable_schedule', status: 'unavailable' }] },
  { id: 'I20', text: 'Your appointment is scheduled from 10:30 to 11:15.', expected: [{ req: 'predictable_schedule', status: 'confirmed' }] },
  { id: 'I21', text: 'Candidates who are entitled to additional time should contact the exams office.', expected: [{ req: 'processing_time', status: 'alternative' }] },
  { id: 'I22', text: 'No extra time will be granted for this assessment.', expected: [{ req: 'processing_time', status: 'unavailable' }] },
  { id: 'I23', text: 'Interview questions will not be shared beforehand.', expected: [{ req: 'advance_information', status: 'unavailable' }] },
  { id: 'I24', text: 'A campus map with the route to the exam hall will be emailed to you in advance.', expected: [{ req: 'visual_guidance', status: 'confirmed' }, { req: 'advance_information', status: 'confirmed' }] },
  { id: 'I25', text: 'The room can be difficult to find as signs are limited.', expected: [{ req: 'clear_navigation', status: 'unavailable' }] },
  { id: 'I26', text: 'Exam papers are only provided in printed form.', expected: [{ req: 'screen_reader_documents', status: 'unavailable' }] },
  { id: 'I27', text: 'Large print copies of the paper are available on request.', expected: [{ req: 'large_print', status: 'alternative' }] },
  { id: 'I28', text: 'A quiet room may be available, subject to availability on the day.', expected: [{ req: 'quiet_environment', status: 'unknown' }] },
  { id: 'I29', text: 'The hall has bright fluorescent lighting and the lights sometimes flicker.', expected: [{ req: 'predictable_lighting', status: 'unavailable' }] },
  { id: 'I30', text: 'Around 200 students sit the exam in the same hall at the same time.', expected: [{ req: 'reduced_crowds', status: 'unavailable' }] },
];

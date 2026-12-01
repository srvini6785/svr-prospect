import { describe, it, expect } from 'vitest';
import { scoreLead } from '../modules/lead-scoring/index';

describe('scoreLead', () => {
  it('not_found high score', () => {
    const r = scoreLead({ websiteStatus: 'not_found', mobileIssues: false, outdated: false, hasContact: true, hasBooking: false });
    expect(r.commercial).toBe(95);
  });
  it('functional low score', () => {
    const r = scoreLead({ websiteStatus: 'found_audited', mobileIssues: false, outdated: false, hasContact: true, hasBooking: true });
    expect(r.commercial).toBe(15);
  });
});

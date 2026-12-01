export type WebsiteStatus = 'unknown' | 'checking' | 'not_found' | 'social_only' | 'offline' | 'found_audited';

export interface ScoreInput {
  websiteStatus: WebsiteStatus;
  mobileIssues: boolean;
  outdated: boolean;
  hasContact: boolean;
  hasBooking: boolean;
}

export interface ScoreResult { commercial: number; confidence: number; reasons: string[]; }

const BASE: Record<WebsiteStatus, number> = {
  not_found: 95, offline: 90, social_only: 85, found_audited: 15, checking: 60, unknown: 60,
};

export function scoreLead(input: ScoreInput): ScoreResult {
  let s = BASE[input.websiteStatus];
  const reasons: string[] = [`status:${input.websiteStatus}`];
  if (input.mobileIssues) { s = Math.max(s, 75); reasons.push('mobile_issues'); }
  if (input.outdated) { s = Math.max(s, 60); reasons.push('outdated'); }
  if (input.hasContact) reasons.push('contact_present');
  if (input.hasBooking) reasons.push('booking_present');
  const confidence = input.websiteStatus === 'unknown' ? 30 : 80;
  return { commercial: Math.min(100, s), confidence, reasons };
}

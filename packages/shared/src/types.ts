/**
 * Domain types shared by the customer app, the business panel and (later) the backend.
 * They mirror the planned tables: businesses, loyalty_programs, stamp_events, campaigns, ...
 */

export type BrandColors = {
  /** card / screen background */
  background: string;
  /** a slightly lighter surface on the background */
  surface: string;
  /** main text and outlines (the cream of "TROLL") */
  text: string;
  /** muted text */
  textMuted: string;
  /** the stamp ink, buttons (the orange of "KEBAB") */
  accent: string;
  /** the reward, success (the troll's green) */
  reward: string;
};

export type Business = {
  id: string;
  name: string;
  tagline: string;
  colors: BrandColors;
};

export type LoyaltyProgram = {
  id: string;
  businessId: string;
  /** stamps for one reward */
  stampsRequired: number;
  /** e.g. "darmowy kebab" */
  rewardName: string;
};

export type StampEventType = 'stamp' | 'redeem' | 'void';

/** one row of the ledger - the stamps are never a bare counter */
export type StampEvent = {
  id: string;
  programId: string;
  customerId: string;
  type: StampEventType;
  createdAt: string;
  /**
   * 'till': the customer scanned the till's code; 'panel': the staff voided a stamp in the business panel;
   * 'demo': put on by the development top-up (__DEV__ only)
   */
  source: 'till' | 'panel' | 'demo';
};

export type Promotion = {
  id: string;
  businessId: string;
  title: string;
  body: string;
  /** a short label on the card, e.g. "x2" */
  badge?: string;
  validFrom: string;
  validTo: string;
};

export type InboxMessage = {
  id: string;
  businessId: string;
  title: string;
  body: string;
  sentAt: string;
  read: boolean;
};

export type Customer = {
  id: string;
  joinedAt: string;
  /** per business - here the one business of the MVP */
  marketingConsent: boolean;
  /** blocked by the business (abuse): no stamps, no rewards - the app says so */
  blocked?: boolean;
};

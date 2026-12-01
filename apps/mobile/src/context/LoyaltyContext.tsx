import React, {createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {AppState} from 'react-native';
import {
  cardProgress,
  parseTillQr,
  scanOutcome,
  type CardProgress,
  type LoyaltyProgram,
  type Promotion,
  type ScanOutcome,
} from '@loyalty/shared';

import {NO_PROMOTION_TEXT, TROLL_KEBAB} from '../data/mock';
import type {AssetCache, BrandImages} from '../services/assetCache';
import {appAssetCache, appLoyaltyService} from '../services/appService';
import type {LoyaltyService, LoyaltyState, LoyaltyView} from '../services/loyaltyService';

export type ScanCheck = ScanOutcome | {kind: 'not-till-code'} | {kind: 'other-business'} | {kind: 'blocked'};

/** the stamps for the reward: 10, fixed - not the program's number */
export const STAMPS_REQUIRED = 10;

/** no backend: the one till code that gives a stamp */
export const TILL_CODE = 'LT1:TILL:troll-kebab:l-1:5JQPX';

/** while the queue waits for the internet, it is sent again this often */
const RETRY_MS = 30_000;
/** a scan waits this long for the customer's status from the server - then goes on as known (no internet) */
const STATUS_WAIT_MS = 4000;

type Value = {
  program: LoyaltyProgram;
  state: LoyaltyState;
  progress: CardProgress;
  /** the ones valid today, the soonest to end first */
  promotions: Promotion[];
  /** under the stamps and on the reward screen: the running promotion's title (one at a time), or a word of thanks */
  promoTitle: string;
  /** the business's images on the phone (from the server); a place without one: the app's own */
  brandImages: BrandImages;
  /** a reward was just taken - the card shows the big stamp, then clears this */
  pendingStamp: boolean;
  clearPendingStamp: () => void;
  /** what a scanned QR would do - the customer's status asked from the server first; nothing is saved yet */
  checkScan: (data: string) => Promise<ScanCheck>;
  /** the till's code scanned: a stamp */
  addStamp: (code: string) => Promise<void>;
  /** the till's code scanned on a full card: the reward */
  redeem: (code: string) => Promise<void>;
  markRead: (id: string) => Promise<void>;
  setMarketingConsent: (value: boolean) => Promise<void>;
  reset: () => Promise<void>;
  /** the card from the server now (the pull down): the stamps, the customer's status */
  refresh: () => Promise<void>;
};

const LoyaltyContext = createContext<Value | null>(null);

const today = () => new Date().toISOString().slice(0, 10);

export function LoyaltyProvider({
  children,
  service = appLoyaltyService,
  images = appAssetCache,
}: {
  children: ReactNode;
  service?: LoyaltyService;
  /** the business's images kept on the phone */
  images?: AssetCache;
}) {
  const [view, setView] = useState<LoyaltyView | null>(null);
  const [pendingStamp, setPendingStamp] = useState(false);
  const [brandImages, setBrandImages] = useState<BrandImages | null>(null);
  const show = setView;

  // the images on the phone - read once, at the start
  useEffect(() => {
    images.current().then(setBrandImages, () => setBrandImages({}));
  }, [images]);

  // the server's images: checked in the background, downloaded only when changed - nothing waits for them
  const serverAssets = view?.assets ? JSON.stringify(view.assets) : null;
  useEffect(() => {
    if (serverAssets !== null) {
      images.refresh(JSON.parse(serverAssets)).then(setBrandImages, () => {});
    }
  }, [images, serverAssets]);

  /** the queue to the server, the card from it - in the background */
  const sync = useCallback(() => {
    service.sync().then(show, () => {});
  }, [service, show]);

  useEffect(() => {
    service
      .load()
      .then(v => {
        show(v);
        // no backend
        // sync();
      });
  }, [service, show]);

  // no backend
  // // back in the app: maybe the internet is back too
  // useEffect(() => {
  //   const subscription = AppState.addEventListener('change', state => {
  //     if (state === 'active') {
  //       sync();
  //     }
  //   });
  //   return () => subscription.remove();
  // }, [sync]);

  // no backend
  // // something waits for the internet: try again now and then
  // const waiting = (view?.pending ?? 0) > 0;
  // useEffect(() => {
  //   if (!waiting) {
  //     return;
  //   }
  //   const timer = setInterval(sync, RETRY_MS);
  //   return () => clearInterval(timer);
  // }, [waiting, sync]);

  const apply = useCallback(
    async (action: Promise<LoyaltyView>) => {
      show(await action);
      // no backend
      // sync();
    },
    [show],
  );

  const value = useMemo<Value | null>(() => {
    if (!view || !brandImages) {
      return null;
    }
    const program = {...view.program, stampsRequired: STAMPS_REQUIRED};
    // no backend: no customer's status - the one on the phone came from the server once
    const state = {...view.state, customer: {...view.state.customer, blocked: undefined}};
    // const {state} = view;
    const d = today();
    const promotions = view.promotions
      .filter(p => p.validFrom <= d && p.validTo >= d)
      .sort((a, b) => a.validTo.localeCompare(b.validTo));
    return {
      program,
      state,
      progress: cardProgress(program, state.events),
      promotions,
      promoTitle: promotions[0]?.title ?? NO_PROMOTION_TEXT,
      brandImages,
      pendingStamp,
      clearPendingStamp: () => setPendingStamp(false),
      checkScan: async data => {
        // no backend: only TILL_CODE - a stamp, on a full card the reward; nothing else is checked
        if (data !== TILL_CODE) {
          return {kind: 'not-till-code'};
        }
        return scanOutcome(program, view.state.events);
        // const till = parseTillQr(data);
        // if (!till) {
        //   return {kind: 'not-till-code'};
        // }
        // if (till.businessId !== TROLL_KEBAB.id) {
        //   return {kind: 'other-business'};
        // }
        // // blocked in the panel since the card was last synced? the server says - without the internet: as known
        // const fresh = await Promise.race([
        //   service.sync().catch(() => null),
        //   new Promise<null>(resolve => setTimeout(() => resolve(null), STATUS_WAIT_MS)),
        // ]);
        // if (fresh) {
        //   show(fresh);
        // }
        // const now = fresh ?? view;
        // // a till removed in the panel: its code works no more
        // if (now.tills && !now.tills.includes(till.locationId)) {
        //   return {kind: 'not-till-code'};
        // }
        // // an old code of a till (added again, or printed before): the server knows - without the internet: it decides later
        // const working = await Promise.race([
        //   service.checkCode(data),
        //   new Promise<null>(resolve => setTimeout(() => resolve(null), STATUS_WAIT_MS)),
        // ]);
        // if (working === false) {
        //   return {kind: 'not-till-code'};
        // }
        // if (now.state.customer.blocked) {
        //   return {kind: 'blocked'};
        // }
        // return scanOutcome({...now.program, stampsRequired: STAMPS_REQUIRED}, now.state.events);
      },
      addStamp: code => apply(service.scan(code)),
      redeem: async code => {
        show(await service.redeem(code));
        setPendingStamp(true);
        // no backend
        // sync();
      },
      markRead: id => apply(service.markRead(id)),
      setMarketingConsent: v => apply(service.setMarketingConsent(v)),
      reset: () => apply(service.reset()),
      refresh: async () => {
        show(await service.sync());
      },
    };
  }, [view, brandImages, service, apply, show, sync, pendingStamp]);

  // the first read of the phone's storage takes a moment - nothing to show before it
  if (!value) {
    return null;
  }
  return <LoyaltyContext.Provider value={value}>{children}</LoyaltyContext.Provider>;
}

export function useLoyalty() {
  const v = useContext(LoyaltyContext);
  if (!v) {
    throw new Error('useLoyalty outside LoyaltyProvider');
  }
  return v;
}

import React, {createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {AppState} from 'react-native';
import {
  buildTillQr,
  cardProgress,
  parseTillQr,
  scanOutcome,
  type CardProgress,
  type LoyaltyProgram,
  type Promotion,
  type ScanOutcome,
} from '@loyalty/shared';

import {DEV_FILL_TO} from '../config';
import {TILL, TROLL_KEBAB} from '../data/mock';
import type {AssetCache, BrandImages} from '../services/assetCache';
import {appAssetCache, appLoyaltyService} from '../services/appService';
import type {LoyaltyService, LoyaltyState, LoyaltyView} from '../services/loyaltyService';

export type ScanCheck = ScanOutcome | {kind: 'not-till-code'} | {kind: 'other-business'} | {kind: 'blocked'};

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
  devFillTo = DEV_FILL_TO,
}: {
  children: ReactNode;
  service?: LoyaltyService;
  /** the business's images kept on the phone */
  images?: AssetCache;
  /** development: the card is topped up to this many stamps (scans of the mock till code); null: off */
  devFillTo?: number | null;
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

  /** development: scans of the mock till code up to devFillTo stamps (a full card is left as it is) */
  const topUp = useCallback(
    async (v: LoyaltyView) => {
      let next = v;
      // a blocked customer gets no stamps - the server would refuse them
      while (devFillTo != null && !next.state.customer.blocked) {
        const progress = cardProgress(next.program, next.state.events);
        if (progress.full || progress.filled >= devFillTo) {
          break;
        }
        next = await service.scan(buildTillQr(TILL));
      }
      return next;
    },
    [service, devFillTo],
  );

  useEffect(() => {
    service
      .load()
      .then(topUp)
      .then(v => {
        show(v);
        sync();
      });
  }, [service, topUp, show, sync]);

  // back in the app: maybe the internet is back too
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        sync();
      }
    });
    return () => subscription.remove();
  }, [sync]);

  // something waits for the internet: try again now and then
  const waiting = (view?.pending ?? 0) > 0;
  useEffect(() => {
    if (!waiting) {
      return;
    }
    const timer = setInterval(sync, RETRY_MS);
    return () => clearInterval(timer);
  }, [waiting, sync]);

  const apply = useCallback(
    async (action: Promise<LoyaltyView>) => {
      show(await action);
      sync();
    },
    [show, sync],
  );

  const value = useMemo<Value | null>(() => {
    if (!view || !brandImages) {
      return null;
    }
    const {program, state} = view;
    const d = today();
    return {
      program,
      state,
      progress: cardProgress(program, state.events),
      promotions: view.promotions
        .filter(p => p.validFrom <= d && p.validTo >= d)
        .sort((a, b) => a.validTo.localeCompare(b.validTo)),
      brandImages,
      pendingStamp,
      clearPendingStamp: () => setPendingStamp(false),
      checkScan: async data => {
        const till = parseTillQr(data);
        if (!till) {
          return {kind: 'not-till-code'};
        }
        if (till.businessId !== TROLL_KEBAB.id) {
          return {kind: 'other-business'};
        }
        // blocked in the panel since the card was last synced? the server says - without the internet: as known
        const fresh = await Promise.race([
          service.sync().catch(() => null),
          new Promise<null>(resolve => setTimeout(() => resolve(null), STATUS_WAIT_MS)),
        ]);
        if (fresh) {
          show(fresh);
        }
        const now = fresh ?? view;
        if (now.state.customer.blocked) {
          return {kind: 'blocked'};
        }
        return scanOutcome(now.program, now.state.events);
      },
      addStamp: code => apply(service.scan(code)),
      redeem: async code => {
        // development: the card is never empty - filled up again right away (the stamp still lands on it first)
        show(await topUp(await service.redeem(code)));
        setPendingStamp(true);
        sync();
      },
      markRead: id => apply(service.markRead(id)),
      setMarketingConsent: v => apply(service.setMarketingConsent(v)),
      reset: () => apply(service.reset()),
      refresh: async () => {
        show(await service.sync());
      },
    };
  }, [view, brandImages, service, apply, show, sync, topUp, pendingStamp]);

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

import {createContext, useContext} from 'react';

import type {Api, Session} from './api.ts';

export type Panel = {api: Api; session: Session; refresh: () => Promise<void>};

export const PanelContext = createContext<Panel | null>(null);

export const usePanel = () => useContext(PanelContext)!;

import {TROLL_KEBAB} from './data/mock';

export const colors = {
  ...TROLL_KEBAB.colors,
  /** a warning that must be seen (a blocked card) - a red bright enough on the dark brown */
  danger: '#E8553F',
};

/** the logo's lettering: a condensed block for "TROLL KEBAB", a hand for "Siła smaku!" */
export const fonts = {
  display: 'BebasNeue_400Regular',
  hand: 'Kalam_700Bold',
};

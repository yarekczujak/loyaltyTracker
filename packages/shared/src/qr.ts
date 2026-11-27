/**
 * The one QR code at the till (inside, shown at the payment - not on the window): the customer scans it with the
 * app to get a stamp, or - on a full card - the reward. It names the business and the till's location only.
 *
 * MVP: static and unsigned - it is shown only at the payment, inside. With the backend the code can become
 * a rotating one on a tablet at the till (`LT1:TILL:<business>:<location>:<window>:<hmac>`).
 */
const PREFIX = 'LT1:TILL';

/**
 * `secret`: the till's random part (5 characters), new each time a till is added - the code of a removed till
 * works no more. The first printed code has none.
 */
export type TillCode = {businessId: string; locationId: string; secret?: string};

export function buildTillQr({businessId, locationId, secret}: TillCode) {
  return [PREFIX, businessId, locationId, ...(secret ? [secret] : [])].join(':');
}

/** null: not a till code of this system (a random QR, a URL, ...) */
export function parseTillQr(data: string): TillCode | null {
  const parts = data.trim().split(':');
  if ((parts.length !== 4 && parts.length !== 5) || `${parts[0]}:${parts[1]}` !== PREFIX || parts.slice(2).some(p => !p)) {
    return null;
  }
  const [, , businessId, locationId, secret] = parts;
  return secret ? {businessId, locationId, secret} : {businessId, locationId};
}

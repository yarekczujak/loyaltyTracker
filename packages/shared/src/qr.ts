/**
 * The one QR code at the till (inside, shown at the payment - not on the window): the customer scans it with the
 * app to get a stamp, or - on a full card - the reward. It names the business and the till's location only.
 *
 * MVP: static and unsigned - it is shown only at the payment, inside. With the backend the code can become
 * a rotating one on a tablet at the till (`LT1:TILL:<business>:<location>:<window>:<hmac>`).
 */
const PREFIX = 'LT1:TILL';

export type TillCode = {businessId: string; locationId: string};

export function buildTillQr({businessId, locationId}: TillCode) {
  return `${PREFIX}:${businessId}:${locationId}`;
}

/** null: not a till code of this system (a random QR, a URL, ...) */
export function parseTillQr(data: string): TillCode | null {
  const parts = data.trim().split(':');
  if (parts.length !== 4 || `${parts[0]}:${parts[1]}` !== PREFIX || !parts[2] || !parts[3]) {
    return null;
  }
  return {businessId: parts[2], locationId: parts[3]};
}

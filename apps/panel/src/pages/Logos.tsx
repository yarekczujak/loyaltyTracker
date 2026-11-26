import {useId, useState} from 'react';
import {useParams} from 'react-router';

import {errorMessage} from '../api.ts';
import {usePanel} from '../context.ts';
import {Card, FormNote, Loading, useLoad} from '../ui.tsx';

export const ASSET_PLACES = [
  {kind: 'logo', name: 'Logo na karcie', hint: 'na ekranie karty, pod pieczątkami; dotknięcie otwiera skaner'},
  {kind: 'scan', name: 'Logo pod skanerem', hint: 'pod ramką aparatu; najlepiej PNG z przezroczystym tłem'},
  {kind: 'stamp', name: 'Duży stempel nagrody', hint: 'spada na kartę po odebraniu nagrody; PNG z przezroczystym tłem'},
  {kind: 'stamp-small', name: 'Pieczątka na karcie', hint: 'w każdym polu z pieczątką; PNG z przezroczystym tłem'},
] as const;

export type Assets = {assets: Partial<Record<string, string>>; qrLogo: string};

/** the business's images, in the places the customer app shows them */
export function Logos() {
  const {api} = usePanel();
  const {businessId} = useParams();
  const base = `/panel/businesses/${businessId}`;
  const {data, error, reload} = useLoad(() => api.get<Assets>(`${base}/assets`), [api, base]);
  if (!data) {
    return <Loading error={error} />;
  }
  return (
    <div className="logos">
      {ASSET_PLACES.map(place => (
        <LogoSlot key={place.kind} base={base} place={place} url={data.assets[place.kind]} onChange={reload} />
      ))}
    </div>
  );
}

function LogoSlot({
  base,
  place,
  url,
  onChange,
}: {
  base: string;
  place: (typeof ASSET_PLACES)[number];
  url?: string;
  onChange: () => unknown;
}) {
  const {api} = usePanel();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<unknown>) => async () => {
    setError(null);
    try {
      await action();
      await onChange();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Card title={place.name}>
      <div className="logo-preview">
        {url ? <img src={api.url(url)} alt={place.name} /> : <span className="muted">brak - aplikacja pokazuje swoje</span>}
      </div>
      {/* takes the space left: the buttons at the bottom, the cards of a row equal */}
      <p className="muted hint">{place.hint}</p>
      <FormNote error={error} />
      <div className="row">
        <label htmlFor={id} className="button">
          {url ? 'Zmień' : 'Wgraj'}
        </label>
        <input
          id={id}
          type="file"
          accept="image/png,image/jpeg"
          className="visually-hidden"
          aria-label={`Wgraj: ${place.name}`}
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) {
              run(() => api.putFile(`${base}/assets/${place.kind}`, file))();
            }
          }}
        />
        {url && (
          <button type="button" className="ghost" aria-label={`Usuń: ${place.name}`} onClick={run(() => api.del(`${base}/assets/${place.kind}`))}>
            Usuń
          </button>
        )}
      </div>
    </Card>
  );
}

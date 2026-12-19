'use client';
import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { useAppLocale } from '@/features/i18n/provider';
import { coarse, type Place } from '@/domain/dispatch';

/** Reads this device's position once. Resolves null when it is unavailable. */
export function locate(): Promise<Place | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation)
      return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 },
    );
  });
}
/**
 * Stores where this device is now as an approximate place. Only a 0.01 degree
 * grid cell (about 1 km) is kept, so the exact address is not revealed.
 */
export function PlaceField({
  value,
  onChange,
}: {
  value: Place | null;
  onChange: (value: Place | null) => void;
}) {
  const { t: tr } = useAppLocale();
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  return (
    <div className="place-field">
      <p>
        <MapPin size={15} />
        {value
          ? `${tr('약 1km 단위로 저장됨')} · ${value.lat.toFixed(2)}, ${value.lon.toFixed(2)}`
          : tr('저장된 위치 없음')}
      </p>
      <div className="button-row wrap">
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setFailed(false);
            const here = await locate();
            setBusy(false);
            if (here)
              onChange({ lat: coarse(here.lat), lon: coarse(here.lon) });
            else setFailed(true);
          }}
        >
          {tr('현재 위치로 설정')}
        </button>
        {value && (
          <button type="button" className="btn" onClick={() => onChange(null)}>
            {tr('위치 지우기')}
          </button>
        )}
      </div>
      {failed && (
        <p role="alert">
          {tr('위치를 가져오지 못했습니다. 브라우저의 위치 권한을 확인하세요.')}
        </p>
      )}
    </div>
  );
}

// TODO(cleanup): the lib's own breakpoint store replaces this with the next umbra-ui batch.
'use client';
import { useEffect, useState } from 'react';

export const PHONE_QUERY = '(max-width: 640px)';

/** Телефонна ширина вікна: один брейкпоінт шимів (JsonColumns, ClampText). */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(PHONE_QUERY);
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return phone;
}

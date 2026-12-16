'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { DotMenu, IconButton, Select } from '@sabationok/umbra-ui';
import { SWITCH_MAX } from './Segmented';
import { contentOverflows, useFitSwitch } from './use-fit-switch';

export interface NavCrumb {
  /** Адреса сторінки (роут), яку відкриває крихта. */
  id: string;
  label: string;
}

export interface NavTab {
  key: string;
  title: string;
  selected: boolean;
}

/**
 * NavHeader: шапка сторінки — крихти (`--fs-sm`, поточна жирна) і рядок вкладок. Одна форма на кожній сторінці.
 * - `asTitle` (власна сторінка власника вкладок): замість крихт — його назва заголовком, шапка вища; на рівень глибше заголовок
 *   стискається в крихти (перехід у CSS, без руху за `prefers-reduced-motion`).
 * - Не вміщаються: середні крихти ховаються в меню «…», остання обрізається трикрапкою.
 * - Вузьке вікно (< 640px): «‹» на батька (вгору по ієрархії, не по історії) і назва поточної.
 * - Вкладки в один рядок; більше п’яти чи не вміщаються у ширину — той самий перелік списком (не гортання, не обрізання).
 */
export function NavHeader({ crumbs, tabs, asTitle = false, lastOpens = false, onNavigate, leading, trailing }: { crumbs: NavCrumb[]; tabs: NavTab[]; asTitle?: boolean; /** Відкрита вкладка власника: його назва в шапці веде на його власну сторінку. */ lastOpens?: boolean; onNavigate: (id: string) => void; leading?: ReactNode; trailing?: ReactNode }) {
  const navRef = useRef<HTMLElement>(null);
  const [folded, setFolded] = useState(false);
  const [width, setWidth] = useState(0);
  const key = crumbs.map((c) => `${c.id}:${c.label}`).join('/');
  const canFold = !asTitle && crumbs.length > 2;

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const observer = new ResizeObserver(() => setWidth(nav.clientWidth));
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);
  // Нова ширина або нові крихти: спершу малюємо повний ряд і міряємо, чи він вміщається.
  useLayoutEffect(() => setFolded(false), [key, width]);
  useLayoutEffect(() => {
    const nav = navRef.current;
    const last = nav?.querySelector<HTMLElement>('[aria-current]');
    if (!nav || !last || folded || !canFold) return;
    if (nav.scrollWidth > nav.clientWidth || last.scrollWidth > last.clientWidth) setFolded(true);
  }, [folded, key, width, canFold]);

  const tabKey = tabs.map((t) => t.title).join('|');
  const { ref: tabsRef, asSelect } = useFitSwitch<HTMLDivElement>(contentOverflows, tabKey);
  const last = crumbs.at(-1);
  const parent = crumbs.at(-2);
  const hidden = folded && canFold ? crumbs.slice(1, -1) : [];
  // На власній сторінці власника вкладок шлях згортається в один заголовок: назва `T` крупно, крихт немає.
  const shown = asTitle ? [last!] : folded && canFold ? [crumbs[0]!, last!] : crumbs;
  const link = (c: NavCrumb) => (
    <button type="button" onClick={() => onNavigate(c.id)}>
      {c.label}
    </button>
  );

  return (
    <>
      <header className="s-top nav-head" data-title={asTitle ? 'true' : undefined}>
        {leading}
        {parent ? <IconButton className="u-icon-btn nav-back" icon={ChevronLeft} label="На рівень вище" onClick={() => onNavigate(parent.id)} /> : null}
        <nav className="nav-crumbs" aria-label="Шлях" ref={navRef}>
          {shown.map((c, i) => {
            const current = c === last;
            return (
              <span key={c.id} className="nav-crumb" data-current={current ? 'true' : undefined} data-near={c === parent ? 'true' : undefined}>
                {current && !lastOpens ? (
                  <b key={c.id} className="u-reveal" aria-current="page">
                    {c.label}
                  </b>
                ) : current ? (
                  <button key={c.id} type="button" className="nav-owner" aria-current="location" onClick={() => onNavigate(c.id)}>
                    {c.label}
                  </button>
                ) : (
                  link(c)
                )}
                {i === 0 && hidden.length ? (
                  <>
                    <ChevronRight />
                    <span className="nav-fold">
                      <DotMenu label="Проміжні рівні" entries={hidden.map((h) => ({ id: h.id, label: h.label, onSelect: () => onNavigate(h.id) }))} />
                    </span>
                  </>
                ) : null}
                {!current ? <ChevronRight /> : null}
              </span>
            );
          })}
        </nav>
        {trailing ? <div className="s-trailing">{trailing}</div> : null}
      </header>
      {tabs.length ? (
        <div className="s-tabs nav-tabs" role={asSelect || tabs.length > SWITCH_MAX ? undefined : 'tablist'} ref={tabsRef}>
          {asSelect || tabs.length > SWITCH_MAX ? (
            <Select
              label={tabs.find((t) => t.selected)?.title ?? last?.label ?? ''}
              value={tabs.find((t) => t.selected)?.key ?? ''}
              options={tabs.map((t) => ({ value: t.key, label: t.title }))}
              onChange={onNavigate}
            />
          ) : (
            tabs.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={t.selected} onClick={() => onNavigate(t.key)}>
                {t.selected ? <span className="u-tab-bar" /> : null}
                {t.title}
              </button>
            ))
          )}
        </div>
      ) : null}
    </>
  );
}

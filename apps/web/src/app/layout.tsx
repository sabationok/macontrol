import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@sabationok/umbra-ui/style.css';
import '../shell/shell.css';
import '../shell/sidebar/rail-sidebar.css';
import '../ui-shim/donut.css';
import '../ui-shim/motion.css';
import '../ui-shim/sliding-indicator.css';
import '../ui-shim/sdui-blocks.css';
import '../ui-shim/modal.css';
import '../ui-shim/shims.css';
import '../ui-shim/master-detail.css';
import '../ui-shim/json-columns.css';
import '../ui-shim/nav-header.css';
import '../ui-shim/time-field.css';
import '../ui-shim/expanded-view.css';
import { DevBuildIndicator } from '../shell/dev-build-indicator';
import { GlassBlurBoot } from '../shell/glass-blur';
import { GLASS_BLUR_BOOT_SCRIPT } from '../shell/web-config';
import { IconsProvider } from '../shell/icons-provider';
import { ServiceWorker } from '../shell/service-worker';
import { HostBridge } from '../shell/host/host-bridge';
import { HOST_BOOT_SCRIPT } from '../shell/host/host-boot';
import { THEME_BOOT_SCRIPT } from '../shell/theme-boot';
import { GlobalHosts } from '../shell/global-hosts';

const LOCAL = process.env.NEXT_PUBLIC_BUILD_TARGET === 'local';

export const metadata: Metadata = {
  // Локальна збірка — справжній Web UI на Mac: без демо-тексту. Vercel — лише перегляд.
  title: LOCAL ? 'MaControl' : 'MaControl (Перегляд)',
  description: LOCAL ? 'Стан і керування Mac' : 'Web UI MaControl, лише перегляд.',
  // iOS: контент заходить під статус-бар, тож підкладка видна до самого верху (відступи — safe-area у shell.css).
  appleWebApp: { capable: true, title: 'MaControl', statusBarStyle: 'black-translucent' },
  icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', type: 'image/png' }], apple: '/apple-touch-icon.png' },
};
// Колір смуги браузера = низ підкладки; світла тема перемикає його (shell/appearance.tsx).
export const viewport: Viewport = { themeColor: '#060403', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk" data-theme="dark" suppressHydrationWarning>
      <head>
        {/* До першого малювання: збережена тема клієнта; `?theme=light|dark|system` перекриває, `?backdrop=off` — без підкладки. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* Розмиття скла з конфігу stage (кеш останньої відповіді сервера), теж до першого малювання. */}
        <script dangerouslySetInnerHTML={{ __html: GLASS_BLUR_BOOT_SCRIPT }} />
        {/* Telegram Mini App: `html[data-embed="telegram"]` і скрипт Telegram лише там, до першого малювання. */}
        <script dangerouslySetInnerHTML={{ __html: HOST_BOOT_SCRIPT }} />
      </head>
      <body>
        <IconsProvider>
          {children}
          <GlobalHosts />
        </IconsProvider>
        <DevBuildIndicator />
        <GlassBlurBoot />
        <ServiceWorker />
        <HostBridge />
      </body>
    </html>
  );
}

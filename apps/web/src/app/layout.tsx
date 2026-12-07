import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@sabationok/umbra-ui/style.css';
import '../shell/shell.css';
import { DevBuildIndicator } from '../shell/dev-build-indicator';
import { GlassBlurBoot } from '../shell/glass-blur';
import { GLASS_BLUR_BOOT_SCRIPT } from '../shell/web-config';
import { IconsProvider } from '../shell/icons-provider';
import { THEME_BOOT_SCRIPT } from '../shell/theme-boot';

const LOCAL = process.env.NEXT_PUBLIC_BUILD_TARGET === 'local';

export const metadata: Metadata = {
  // Локальна збірка — справжній Web UI на Mac: без демо-тексту. Vercel — лише перегляд.
  title: LOCAL ? 'MaControl' : 'MaControl (Перегляд)',
  description: LOCAL ? 'Стан і керування Mac' : 'Web UI MaControl, лише перегляд.',
  // iOS: контент заходить під статус-бар, тож підкладка видна до самого верху (відступи — safe-area у shell.css).
  appleWebApp: { capable: true, title: 'MaControl', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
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
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <IconsProvider>{children}</IconsProvider>
        <DevBuildIndicator />
        <GlassBlurBoot />
      </body>
    </html>
  );
}

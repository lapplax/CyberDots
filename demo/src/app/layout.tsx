import type { Metadata } from 'next';
import { ColorSchemeScript } from '@mantine/core';
import AdminThemeProvider from '@/components/admin/AdminThemeProvider';
import SiteDotTransitionShell from '@/components/SiteDotTransitionShell';
import { LingGoLocaleProvider } from '@/lib/linggo-i18n/context';
import { LANDING_COPY } from '@/lib/landing-copy';
import './globals.css';

export const metadata: Metadata = {
  title: LANDING_COPY.siteTitle,
  description: LANDING_COPY.siteDescription,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <ColorSchemeScript defaultColorScheme="light" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=new URLSearchParams(window.location.search).get('doc');if(d){document.documentElement.setAttribute('data-linggo-initial-doc',d);}var t=window.localStorage.getItem('cyberdots_admin_theme_v1');if(t==='blue'){document.documentElement.setAttribute('data-admin-theme','blue');document.documentElement.setAttribute('data-cyberdots-theme','blue');}if(!window.matchMedia||!window.matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.setAttribute('data-cyberdots-boot-hide','1');window.setTimeout(function(){document.documentElement.removeAttribute('data-cyberdots-boot-hide');},900);}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="cyberdots-admin-body antialiased" suppressHydrationWarning>
        <AdminThemeProvider>
          <LingGoLocaleProvider>
            <SiteDotTransitionShell>
              {children}
            </SiteDotTransitionShell>
          </LingGoLocaleProvider>
        </AdminThemeProvider>
      </body>
    </html>
  );
}

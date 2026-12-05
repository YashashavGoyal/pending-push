import type { Metadata } from 'next';
import './globals.css';
import { ThemeProvider } from '@/Components/ThemeProvider';
import { AuthProvider } from '@/lib/auth-context';
import { ToastProvider } from '@/Components/ToastProvider';
import Navbar from '@/Components/Navbar';
import Footer from '@/Components/Footer';

export const metadata: Metadata = {
  title: 'Pending Push — A Friendly Platform for Serious Engineering Craft',
  description: 'Long-form editorial essays, technical dev logs with diffs, interactive masterclasses, and anonymous post-mortems.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Lora:ital,wght@0,400;0,600;1,400&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <Navbar />
              {children}
              <Footer />
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

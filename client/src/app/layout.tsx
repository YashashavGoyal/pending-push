import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Lora, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/Components/ThemeProvider';
import { AuthProvider } from '@/lib/auth-context';
import { ToastProvider } from '@/Components/ToastProvider';
import Navbar from '@/Components/Navbar';
import Footer from '@/Components/Footer';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta-loaded',
  display: 'swap',
});

const lora = Lora({
  subsets: ['latin'],
  weight: ['400', '600'],
  style: ['normal', 'italic'],
  variable: '--font-lora-loaded',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono-loaded',
  display: 'swap',
});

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
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${lora.variable} ${jetbrainsMono.variable}`}
    >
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

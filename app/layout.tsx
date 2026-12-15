import React from 'react';

export const metadata = {
  title: 'Foodies — Verified Top Restaurants Worldwide',
  description: 'Curated local dining recommendations, ratings, and menu highlights.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <script src="https://cdn.tailwindcss.com"></script>
      </head>
      <body>{children}</body>
    </html>
  );
}

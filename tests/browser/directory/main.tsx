import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DoctorDirectory } from '../../../src/features/professionals/DoctorDirectory';
import { source } from './reviewSource';
import '../../../src/index.css';

createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}><BrowserRouter>
  <header className="border-b border-border"><nav aria-label="Review navigation" className="container flex min-h-20 flex-wrap items-center justify-between gap-4 py-3"><Link to="/doctors" className="font-display text-3xl font-semibold text-primary">Ayuzee<span className="ml-3 font-sans text-sm font-normal text-muted-foreground">Directory design review</span></Link><a href="#main-content" className="rounded-xl border border-border px-4 py-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Skip to content</a></nav></header>
  <Routes><Route path="/doctors" element={<DoctorDirectory source={source} review />} /><Route path="*" element={<main id="main-content" className="container py-16"><h1 className="text-3xl">This area is outside the directory review</h1><p className="mt-4 text-lg">No appointment or callback has been created.</p><Link className="mt-6 inline-block text-lg text-primary underline" to="/doctors">Return to the directory</Link></main>} /></Routes>
</BrowserRouter></QueryClientProvider>);

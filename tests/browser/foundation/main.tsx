import { BrowserRouter } from 'react-router-dom';
import { createRoot } from 'react-dom/client';
import { FoundationReview } from './FoundationReview';

createRoot(document.getElementById('root')!).render(
  <BrowserRouter><FoundationReview view="profile" showControls /></BrowserRouter>,
);

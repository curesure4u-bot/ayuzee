import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { CommerceReview } from './CommerceReview';

createRoot(document.getElementById('root')!).render(
  <BrowserRouter><CommerceReview /></BrowserRouter>,
);

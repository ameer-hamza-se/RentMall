import { Marketplace } from './features/marketplace/marketplace.jsx';
import { NotFound } from './components/not-found.jsx';

export default function App() {
  if (window.location.pathname !== '/') return <NotFound />;
  return <Marketplace />;
}

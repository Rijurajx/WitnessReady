import '@fontsource-variable/host-grotesk';
import '@fontsource-variable/doto';
import './styles/base.css';
import './styles/site.css';
import './styles/app.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);

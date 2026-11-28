import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/directory.css';
import './styles/portals.css';
import './styles/patient.css';
import './styles/doctor.css';
import './styles/lab.css';
import './styles/pharmacy.css';
import './styles/admin.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { rescueOAuthHash } from './lib/oauthHash';

// A Google sign-in result may arrive on any page; move it to the callback page before routing starts
rescueOAuthHash();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

import React from 'react';
import { UtensilsCrossed, ShoppingCart, ShieldAlert, Layers } from 'lucide-react';

export default function LandingPage({ onSelect, hasLicense, onClearLicense }) {
  return (
    <div className="landing-container">
      <div className="landing-header">
        <h1 className="landing-title">Select POS Workspace</h1>
        <p className="landing-subtitle">Choose a dedicated point-of-sale workspace to manage your business operations</p>
      </div>

      <div className="landing-grid">
        {/* Restaurant Card */}
        <div className="landing-card" onClick={() => onSelect('restro')}>
          <div className="landing-card-icon-wrapper restro-theme">
            <UtensilsCrossed size={36} />
          </div>
          <h2 className="landing-card-title">Restaurant POS</h2>
          <p className="landing-card-description">
            Complete table booking management, dining cart orders, live seating layout status, payment bills, and order history analytics.
          </p>
          <div className="landing-card-status active">Active</div>
          <button className="landing-card-btn restro-btn">Launch Workspace</button>
          {hasLicense && (
            <button 
              className="landing-card-btn" 
              onClick={(e) => {
                e.stopPropagation();
                onClearLicense();
              }}
              style={{
                marginTop: '8px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid #ef4444',
                color: '#ef4444'
              }}
            >
              Reset / Clear Key
            </button>
          )}
        </div>

        {/* Grocery Card */}
        <div className="landing-card" onClick={() => onSelect('grocery')}>
          <div className="landing-card-icon-wrapper grocery-theme">
            <ShoppingCart size={36} />
          </div>
          <h2 className="landing-card-title">Grocery POS</h2>
          <p className="landing-card-description">
            Barcoded inventory checkout, vegetables, fruits and grocery subcategories management, real-time stock deductions, and admin reporting.
          </p>
          <div className="landing-card-status active">Active</div>
          <button className="landing-card-btn grocery-btn">Launch Workspace</button>
        </div>

        {/* General Store Card (Placeholder) */}
        <div className="landing-card coming-soon">
          <div className="landing-card-icon-wrapper general-theme">
            <Layers size={36} />
          </div>
          <h2 className="landing-card-title">General Store POS</h2>
          <p className="landing-card-description">
            Manage general products inventory, retail sales billing, suppliers register, and simple invoice generation dashboard.
          </p>
          <div className="landing-card-status pending">Coming Soon</div>
          <button className="landing-card-btn disabled" disabled>Under Development</button>
        </div>
      </div>

      <div className="landing-footer">
        <p>Offline POS Management Suite • Powered by Local SQLite Engine</p>
      </div>
    </div>
  );
}

// ============================================================================
// NBTE TVET Innovation — 404 Not Found Page
// ============================================================================

import React from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

export default function NotFoundPage() {
  return (
    <div className="not-found-page">
      <Card className="not-found-card">
        <div className="card-body">
          <h1 className="not-found__code">404</h1>
          <h2>Page Not Found</h2>
          <p>The page you're looking for doesn't exist.</p>
          <Button variant="primary" onClick={() => window.location.href = '/'}>
            Return to Dashboard
          </Button>
        </div>
      </Card>
    </div>
  );
}

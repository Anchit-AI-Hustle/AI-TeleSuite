import { Suspense } from 'react';
import { RevenueCrmWorkspace } from '@/components/features/crm/revenue-crm-workspace';

export default function RevenueOperationsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading Revenue Operations...</div>}>
      <RevenueCrmWorkspace />
    </Suspense>
  );
}

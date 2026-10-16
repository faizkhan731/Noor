'use client';

import { Printer } from 'lucide-react';

import { Button } from '@/shared/ui/button';

/**
 * Hands the document to the browser's print pipeline, where "Save as PDF" lives.
 *
 * Hidden from the printed output itself (`print:hidden`) — a button rendered on
 * page one of a PDF is the sort of detail that makes a document look generated
 * rather than authored.
 */
export function PrintButton() {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()} className="print:hidden">
      <Printer aria-hidden="true" />
      Save as PDF
    </Button>
  );
}

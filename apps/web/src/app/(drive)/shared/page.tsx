'use client';

import { Share2 } from 'lucide-react';

export default function SharedPage() {
  return (
    <div>
      <div className="mb-6 flex items-center gap-2">
        <Share2 className="h-5 w-5 text-muted-foreground" />
        <h1 className="text-xl font-semibold">Shared with me</h1>
      </div>
      <div className="flex flex-col items-center py-32 text-center">
        <Share2 className="mb-4 h-16 w-16 text-muted-foreground/30" />
        <h2 className="text-xl font-semibold">No shared files</h2>
        <p className="mt-2 text-sm text-muted-foreground">Files shared with you will appear here.</p>
      </div>
    </div>
  );
}

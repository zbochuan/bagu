import React, { Suspense } from "react";
import { LibraryView } from "@/components/library/LibraryView";

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-6xl px-6 py-12 text-sm text-fg-muted">
          Loading Library...
        </div>
      }
    >
      <LibraryView />
    </Suspense>
  );
}

"use client";

import dynamic from "next/dynamic";

// The public landing page shares this route but never needs the dashboard bundle.
export default dynamic(() => import("./workspace"), {
  loading: () => <p role="status">Opening your workspace…</p>,
});

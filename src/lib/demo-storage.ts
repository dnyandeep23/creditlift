export function clearDemo() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key === "creditlift-active" || key.startsWith("creditlift-demo-"))
        localStorage.removeItem(key);
    }
  } catch {
    /* Storage may be disabled. Session authorization stays server-side. */
  }
}

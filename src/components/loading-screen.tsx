"use client";

function Skel({
  className = "",
  w,
  h,
}: {
  className?: string;
  w?: string;
  h?: string;
}) {
  return (
    <span
      className={`skel ${className}`}
      style={{
        ...(w ? { width: w } : {}),
        ...(h ? { height: h } : {}),
      }}
      aria-hidden="true"
    />
  );
}

export function PageSkeleton({ page = "overview" }: { page?: string }) {
  if (page === "profile") {
    return (
      <div className="skel-page" role="status" aria-label="Loading profile">
        <div className="panel skel-stack">
          <Skel w="180px" h="20px" />
          <div className="skel-grid-2">
            <Skel h="42px" />
            <Skel h="42px" />
            <Skel h="42px" />
            <Skel h="42px" />
          </div>
        </div>
        <div className="panel skel-stack">
          <Skel w="140px" h="18px" />
          <div className="card-studio">
            <Skel className="skel-card-rect" h="196px" />
            <div className="skel-grid-2">
              <Skel h="42px" />
              <Skel h="42px" />
              <Skel h="42px" />
              <Skel h="42px" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (page === "credit-health") {
    return (
      <div className="skel-page" role="status" aria-label="Loading credit health">
        <div className="panel skel-row-between">
          <Skel w="140px" h="36px" />
          <Skel w="120px" h="36px" />
          <Skel w="160px" h="36px" />
        </div>
        <div className="skel-grid-3">
          {[0, 1, 2].map((i) => (
            <div className="panel skel-stack" key={i}>
              <Skel w="55%" h="18px" />
              <Skel w="35%" h="28px" />
              <Skel w="90%" h="12px" />
              <Skel w="70%" h="12px" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (page === "improvement-plan") {
    return (
      <div className="skel-page" role="status" aria-label="Loading improvement plan">
        <div className="panel skel-row-between">
          <div className="skel-stack" style={{ flex: 1 }}>
            <Skel w="200px" h="18px" />
            <Skel w="280px" h="12px" />
          </div>
          <Skel w="130px" h="40px" />
        </div>
        <div className="content-grid">
          <div className="panel skel-stack">
            <Skel w="160px" h="18px" />
            {[0, 1, 2, 3].map((i) => (
              <Skel key={i} h="64px" />
            ))}
          </div>
          <div className="panel skel-stack">
            <Skel w="140px" h="18px" />
            <Skel h="180px" />
          </div>
        </div>
      </div>
    );
  }

  if (page === "simulator" || page === "loan-review") {
    return (
      <div className="skel-page" role="status" aria-label={`Loading ${page}`}>
        <div className="content-grid">
          <div className="panel skel-stack">
            <Skel w="180px" h="20px" />
            <Skel h="46px" />
            <Skel h="46px" />
            <Skel h="46px" />
            <Skel w="140px" h="40px" />
          </div>
          <div className="panel skel-stack">
            <Skel w="160px" h="20px" />
            <Skel h="200px" />
            <div className="skel-grid-2">
              <Skel h="56px" />
              <Skel h="56px" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (page === "progress") {
    return (
      <div className="skel-page" role="status" aria-label="Loading progress">
        <div className="panel skel-row-between">
          <Skel w="220px" h="20px" />
          <Skel w="140px" h="40px" />
        </div>
        <div className="panel skel-stack">
          <Skel w="180px" h="18px" />
          <Skel h="220px" />
        </div>
      </div>
    );
  }

  // Default: Overview skeleton
  return (
    <div className="skel-page" role="status" aria-label="Loading overview">
      <div className="skel-grid-3">
        <div className="panel skel-stack">
          <Skel w="120px" h="14px" />
          <Skel w="110px" h="48px" />
          <Skel w="80%" h="12px" />
        </div>
        <div className="panel skel-stack">
          <Skel w="130px" h="14px" />
          <Skel w="90px" h="36px" />
          <Skel w="75%" h="12px" />
        </div>
        <div className="panel skel-stack">
          <Skel w="140px" h="14px" />
          <Skel w="100px" h="36px" />
          <Skel w="70%" h="12px" />
        </div>
      </div>
      <div className="content-grid">
        <div className="panel skel-stack">
          <Skel w="150px" h="18px" />
          {[0, 1, 2].map((i) => (
            <Skel key={i} h="60px" />
          ))}
        </div>
        <div className="panel skel-stack">
          <Skel w="170px" h="18px" />
          <Skel h="180px" />
        </div>
      </div>
    </div>
  );
}

export default function LoadingScreen({
  page = "overview",
}: {
  page?: string;
}) {
  return (
    <div className="app-shell">
      <aside className="sidebar" aria-hidden="true">
        <div className="skel-stack">
          <Skel w="140px" h="30px" />
          <div style={{ marginTop: 28 }} className="skel-stack">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skel key={i} h="38px" />
            ))}
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar" aria-hidden="true">
          <Skel w="120px" h="16px" />
          <div style={{ display: "flex", gap: 12 }}>
            <Skel w="90px" h="34px" />
            <Skel w="84px" h="34px" />
          </div>
        </header>
        <main id="main-content">
          <div className="page-heading" aria-hidden="true">
            <Skel w="280px" h="32px" />
          </div>
          <PageSkeleton page={page} />
        </main>
      </div>
    </div>
  );
}

import type { ReactNode } from "react";

export function Dashboard({ panels }: { panels: [string, ReactNode][] }) {
  const today = new Date();

  const date = today.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="dashboard-layout">
      <section className="dashboard-intro">
        <div>
          <span className="dashboard-eyebrow">YOUR PERSONAL WORKSPACE</span>
          <h2>Make today count.</h2>
          <p>Your progress, habits and focus — all in one place.</p>
        </div>

        <div className="dashboard-date">
          <span>TODAY</span>
          <strong>{date}</strong>
        </div>
      </section>

      <div className="dash">
        {panels.map(([name, element]) => (
          <section key={name} className={`panel p-${name}`}>
            {element}
          </section>
        ))}
      </div>
    </div>
  );
}

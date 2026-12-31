import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

type Stats = {
  seconds: number;
  tasksDone: number;
  tasksTotal: number;
  habitsDone: number;
  habitsTotal: number;
};

const EMPTY: Stats = {
  seconds: 0,
  tasksDone: 0,
  tasksTotal: 0,
  habitsDone: 0,
  habitsTotal: 0,
};

export function Overview({ db }: { db: SupabaseClient }) {
  const [stats, setStats] = useState<Stats>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const today = now.toLocaleDateString("en-CA");

    const [focus, tasks, habits, logs] = await Promise.all([
      db.from("focus_sessions")
        .select("duration_s")
        .gte("completed_at", start.toISOString()),

      db.from("tasks").select("status"),

      db.from("habits").select("id"),

      db.from("habit_logs")
        .select("habit_id")
        .eq("day", today),
    ]);

    const err = focus.error || tasks.error || habits.error || logs.error;

    if (err) {
      setError(err.message);
      setLoading(false);
      return;
    }

    setStats({
      seconds: (focus.data ?? []).reduce(
        (sum, session) => sum + session.duration_s, 0
      ),
      tasksDone: (tasks.data ?? []).filter(
        task => task.status === "done"
      ).length,
      tasksTotal: tasks.data?.length ?? 0,
      habitsDone: logs.data?.length ?? 0,
      habitsTotal: habits.data?.length ?? 0,
    });

    setError("");
    setLoading(false);
  }, [db]);

  useEffect(() => {
    load();

    const channel = db.channel("dashboard-overview")
      .on("postgres_changes", {
        event: "*", schema: "public", table: "focus_sessions"
      }, load)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "tasks"
      }, load)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "habits"
      }, load)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "habit_logs"
      }, load)
      .subscribe();

    return () => {
      db.removeChannel(channel);
    };
  }, [db, load]);

  const hours = Math.floor(stats.seconds / 3600);
  const minutes = Math.floor((stats.seconds % 3600) / 60);

  const cards = [
    {
      icon: "◷",
      label: "FOCUS TODAY",
      value: `${hours}h ${minutes}m`,
      detail: "Total study time",
    },
    {
      icon: "✓",
      label: "TASKS COMPLETED",
      value: `${stats.tasksDone} / ${stats.tasksTotal}`,
      detail: "Tasks completed",
    },
    {
      icon: "✳",
      label: "HABITS TODAY",
      value: `${stats.habitsDone} / ${stats.habitsTotal}`,
      detail: "Habits checked",
    },
  ];

  return (
    <section className="overview">
      {cards.map(card => (
        <article className="overview-card" key={card.label}>
          <div className="overview-top">
            <span>{card.label}</span>
            <span className="overview-icon">{card.icon}</span>
          </div>

          <strong>{loading ? "—" : card.value}</strong>
          <small>{card.detail}</small>
        </article>
      ))}

      {error && <p role="alert">Stats unavailable: {error}</p>}
    </section>
  );
}

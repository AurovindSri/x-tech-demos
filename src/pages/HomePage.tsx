import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { categoriesInUse, topics } from "../lib/topics";

export function HomePage() {
  const categories = categoriesInUse();
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return topics.filter((topic) => {
      const inCategory = category === "All" || topic.category === category;
      if (!inCategory) return false;
      if (!q) return true;
      const hay = [topic.title, topic.summary, topic.category, ...topic.tags]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [category, query]);

  return (
    <main id="main">
      <section className="hero">
        <p className="eyebrow">A study lab for saved engineering posts</p>
        <h1>Read the idea. Then run it.</h1>
        <p className="lede">
          Eight public posts, each turned into a short lesson and a simulation you can poke.
          Filter by category, open a topic, and change the inputs until the behavior makes sense.
        </p>
      </section>

      <div className="toolbar" role="search">
        <label className="field" style={{ flex: "1 1 220px" }}>
          <span>Search topics</span>
          <input
            className="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="harness, Kafka, regex…"
          />
        </label>
      </div>

      <div className="toolbar" role="group" aria-label="Filter by category">
        {["All", ...categories].map((name) => (
          <button
            key={name}
            type="button"
            className="chip"
            aria-pressed={category === name}
            onClick={() => setCategory(name)}
          >
            {name}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="empty">No topics match that filter. Clear the search or pick another category.</p>
      ) : (
        <div className="grid">
          {visible.map((topic) => (
            <Link key={topic.slug} className="card" to={`/topics/${topic.slug}`}>
              <span className="pill">{topic.category}</span>
              <h2>{topic.title}</h2>
              <p>{topic.summary}</p>
              <span className="go">Open the lab →</span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}

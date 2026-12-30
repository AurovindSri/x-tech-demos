import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getTopic } from "../lib/topics";

const SECTIONS = [
  { id: "what", label: "What it is" },
  { id: "why", label: "Why it matters" },
  { id: "how", label: "How it works" },
  { id: "try", label: "Try it" },
  { id: "source", label: "Source" },
];

export function TopicPage() {
  const { slug } = useParams();
  const topic = slug ? getTopic(slug) : undefined;
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setStep(0);
    setPlaying(false);
    window.scrollTo(0, 0);
    if (topic) document.title = `${topic.title} · Tech Demo Lab`;
    return () => {
      document.title = "Tech Demo Lab";
    };
  }, [slug, topic]);

  useEffect(() => {
    if (!playing || !topic) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setPlaying(false);
      return;
    }
    const id = window.setInterval(() => {
      setStep((current) => (current + 1) % topic.howItWorks.steps.length);
    }, 2200);
    return () => window.clearInterval(id);
  }, [playing, topic]);

  if (!topic) {
    return (
      <main id="main" className="panel">
        <h1>Topic not found</h1>
        <p>That page is not in the lab.</p>
        <Link to="/">Back to all topics</Link>
      </main>
    );
  }

  const Diagram = topic.Diagram;
  const Demo = topic.Demo;
  const active = topic.howItWorks.steps[step];

  return (
    <main id="main">
      <header className="topic-head">
        <Link className="back" to="/">
          ← All topics
        </Link>
        <p className="eyebrow">{topic.category}</p>
        <h1>{topic.title}</h1>
        <p className="lede">{topic.summary}</p>
      </header>

      <nav className="section-nav" aria-label="On this page">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`}>
            {section.label}
          </a>
        ))}
      </nav>

      <section className="panel" id="what">
        <h2>What it is</h2>
        {topic.whatItIs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </section>

      <section className="panel" id="why">
        <h2>Why it matters and where it&apos;s used</h2>
        {topic.whyItMatters.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <ul className="uses">
          {topic.whyItMatters.uses.map((use) => (
            <li key={use}>{use}</li>
          ))}
        </ul>
      </section>

      <section className="panel" id="how">
        <h2>How it works</h2>
        <p>{topic.howItWorks.intro}</p>
        <div className="how-layout">
          <ol className="steps">
            {topic.howItWorks.steps.map((item, index) => (
              <li key={item.title}>
                <button
                  type="button"
                  className="step-btn"
                  aria-current={index === step ? "step" : undefined}
                  onClick={() => {
                    setPlaying(false);
                    setStep(index);
                  }}
                >
                  <strong>
                    {index + 1}. {item.title}
                  </strong>
                  <span>{item.body}</span>
                </button>
              </li>
            ))}
          </ol>
          <div>
            <div className="diagram" aria-hidden="true">
              <Diagram step={step} />
            </div>
            <p className="diagram-caption">
              Step {step + 1} of {topic.howItWorks.steps.length}: {active.title}. {active.body}
            </p>
            <div className="row" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setStep((current) => Math.max(0, current - 1))}
                disabled={step === 0}
              >
                Previous step
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  setStep((current) => Math.min(topic.howItWorks.steps.length - 1, current + 1))
                }
                disabled={step === topic.howItWorks.steps.length - 1}
              >
                Next step
              </button>
              <button
                type="button"
                className="btn btn-primary"
                aria-pressed={playing}
                onClick={() => setPlaying((value) => !value)}
              >
                {playing ? "Pause" : "Play steps"}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="panel" id="try">
        <h2>Try it</h2>
        <p className="note">Simulated in the browser. No API keys and no backend calls.</p>
        <Demo />
      </section>

      <section className="panel" id="source">
        <h2>Source</h2>
        <p>
          Original post by{" "}
          <a href={`https://x.com/${topic.source.authorUsername}`} rel="noreferrer" target="_blank">
            @{topic.source.authorUsername}
          </a>
          , published {formatDate(topic.source.createdAt)}.{" "}
          <a href={topic.source.postUrl} rel="noreferrer" target="_blank">
            Open the post on X
          </a>
          .
        </p>
        <blockquote className="source-text">{topic.source.fullText}</blockquote>
        {topic.source.linkedResources.length > 0 ? (
          <>
            <h3>Linked resources</h3>
            <ul>
              {topic.source.linkedResources.map((resource) => (
                <li key={resource.url}>
                  <a href={resource.url} rel="noreferrer" target="_blank">
                    {resource.label}
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>
    </main>
  );
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

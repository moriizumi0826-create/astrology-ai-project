import React from "react";

function Notes({ title, entries }) {
  if (!entries.length) return null;
  return (
    <details className="border-t border-white/15 py-4">
      <summary className="cursor-pointer text-sm font-bold text-gold focus-visible:outline-gold sm:text-base">
        {title}
      </summary>
      {entries.map((entry, index) => (
        <section key={index} className="mt-4">
          <h5 className="font-semibold text-starlight">{entry.title}</h5>
          <p className="mt-1 whitespace-pre-line">{entry.body}</p>
        </section>
      ))}
    </details>
  );
}

export function MonthlyReading({ article, overview }) {
  const backgrounds = (overview.long_term_backgrounds || []).map((item) => ({
    title: item.Title, body: item.Interpretation,
  }));
  if (overview.resonance) {
    backgrounds.push({
      title: `今、強まっている重なり　${overview.resonance.Title}`,
      body: overview.resonance.Interpretation,
    });
  }
  return (
    <article aria-label="今月の総評" tabIndex={0}
      className="mt-4 min-h-0 flex-1 overflow-y-auto break-words pr-2 text-sm leading-7 text-mist [scrollbar-color:#e9c349_rgba(255,255,255,0.08)] [scrollbar-width:thin] sm:mt-6 sm:pr-3 sm:text-base sm:leading-8">
      <h3 className="font-serif text-xl font-semibold leading-snug text-starlight sm:text-2xl">{article.title}</h3>
      {article.intro.map((line, i) => <p className="mt-3 text-[#efe7cf]" key={i}>{line}</p>)}
      <div className="mb-6">
        {article.sections.map(({ label, title, body }) => (
          <section key={label} className="mt-6">
            <h4 className="font-serif text-base font-semibold leading-relaxed text-starlight sm:text-lg">
              <span className="mr-3 inline-block font-sans text-xs font-bold tracking-wider text-gold">{label}</span>
              {title}
            </h4>
            <p className="mt-2">{body}</p>
          </section>
        ))}
      </div>
      <Notes title="あなたの長期背景" entries={backgrounds} />
      <Notes title="星の配置と読み方" entries={article.notes} />
    </article>
  );
}

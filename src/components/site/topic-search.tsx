"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import type { ContentItem, SectionContent, SiteLanguage } from "@/lib/types";
import { filterTopics, topicCategories, topicSearchCopy } from "@/lib/people-and-topics";

/**
 * Topic search (1.55): a small island that filters the topics of its own section in the browser. The page is rendered
 * with every topic visible; typing or choosing a category only hides entries, so nothing is requested per keystroke
 * and the list stays complete without JavaScript. In the CMS the field and the chips stand still and every topic stays
 * editable.
 */
export function TopicSearch({
  content,
  items,
  language,
  editable,
  topic,
  emptyAction,
}: {
  content: SectionContent;
  items: ContentItem[];
  language: SiteLanguage;
  editable: boolean;
  topic: (item: ContentItem, index: number) => ReactNode;
  emptyAction: ReactNode;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const copy = topicSearchCopy(content, language);
  const categories = useMemo(() => topicCategories(items), [items]);
  const matches = useMemo(
    () => (editable ? items : filterTopics(items, query, category)),
    [items, query, category, editable],
  );
  const visible = new Set(matches.map(item => item.id));
  const filtered = !editable && (query.trim() !== "" || category !== "");
  const reset = () => {
    setQuery("");
    setCategory("");
  };
  return (
    <div className="ws-topic-search" data-filtered={filtered || undefined}>
      <div className="ws-topic-search-bar" role="search">
        <label className="ws-topic-search-label" htmlFor={id + "-query"}>
          {copy.label}
        </label>
        <div className="ws-topic-search-field">
          <Search size={20} aria-hidden="true" />
          <input
            id={id + "-query"}
            type="search"
            value={query}
            placeholder={copy.placeholder}
            autoComplete="off"
            enterKeyHint="search"
            aria-controls={id + "-list"}
            readOnly={editable}
            tabIndex={editable ? -1 : undefined}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Escape" && query) {
                event.preventDefault();
                setQuery("");
              }
            }}
          />
          {query && !editable && (
            <button
              type="button"
              className="ws-topic-search-clear"
              aria-label={copy.resetLabel}
              onClick={() => setQuery("")}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {categories.length > 1 && (
        <div className="ws-topic-chips" role="group" aria-label={copy.label}>
          {["", ...categories].map(value => (
            <button
              type="button"
              key={value || "all"}
              aria-pressed={category === value}
              tabIndex={editable ? -1 : undefined}
              onClick={() => {
                if (!editable) setCategory(value);
              }}
            >
              {value || copy.allLabel}
            </button>
          ))}
        </div>
      )}
      <p className="ws-topic-count" role="status">
        {copy.results(matches.length)}
      </p>
      <ul id={id + "-list"} className="ws-topic-list">
        {items.map((item, index) => (
          <li key={item.id} data-item-id={item.id} hidden={!visible.has(item.id) || undefined}>
            {topic(item, index)}
          </li>
        ))}
      </ul>
      {matches.length === 0 && (
        <div className="ws-topic-empty">
          <h3>{copy.emptyHeading}</h3>
          <p>{copy.emptyText}</p>
          <div className="ws-topic-empty-actions">
            {emptyAction}
            <button type="button" className="ws-text-button" onClick={reset}>
              {copy.resetLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

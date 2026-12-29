import { Fragment, useState } from "react";
import { Calendar, ChevronDown, ChevronRight, Clock, ExternalLink, FileText, Mic, Rss, Users } from "lucide-react";

/** documents.metadata as the server stores it (doc-metadata.ts); every field optional for older rows. */
export interface DocMetadata {
  kind?: string; display_title?: string; file_name?: string | null; source_date?: string | null; source_date_kind?: string | null; edition_date?: string | null;
  timezone?: string | null; duration?: string | null; duration_source?: string | null; speakers?: Array<{ name: string; turns: number } | string>;
  front_matter?: Record<string, unknown> | null; source_url?: string | null; feed?: string | null; page_count?: number | null;
  chars?: number; words?: number; language?: string | null; converter?: string | null; imported_at?: string | null;
}
export interface StoryMetadata { headline?: string | null; source_url?: string | null; published?: string | null; feed?: string | null; author?: string | null }

const DATE_KIND: Record<string, string> = { published: "published", edition: "edition", feed_export: "feed export", meeting: "meeting", title: "from title", file_modified: "file modified", text: "date in text" };

/** "2026-11-06T14:01:00+11:00" -> "6 Nov 2026 14:01"; date-only stays a date; times keep the source's own clock. */
export function formatSourceDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso);
  if (!m) return iso;
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1];
  const time = m[4] && !(m[4] === "00" && m[5] === "00" && /Z$|\.000Z$/.test(iso)) ? ` ${m[4]}:${m[5]}` : "";
  return `${Number(m[3])} ${month} ${m[1]}${time}`;
}

export const sourceDateOf = (md?: DocMetadata | null, story?: StoryMetadata | null) => story?.published ?? md?.source_date ?? null;

function detailLines(md: DocMetadata | null | undefined, story?: StoryMetadata | null): Array<[string, string]> {
  const rows: Array<[string, unknown]> = [
    ["Story", story?.headline], ["Story URL", story?.source_url], ["Published", story?.published],
    ["Title", md?.display_title], ["File", md?.file_name], ["Source date", md?.source_date && `${md.source_date}${md.source_date_kind ? ` (${DATE_KIND[md.source_date_kind] ?? md.source_date_kind})` : ""}`],
    ["Timezone", md?.timezone], ["Edition", md?.edition_date], ["Duration", md?.duration && `${md.duration}${md.duration_source === "last_timestamp" ? " (last timestamp)" : ""}`],
    ["Speakers", md?.speakers?.map(s => typeof s === "string" ? s : `${s.name} (${s.turns})`).join(", ")], ["Feed", story?.feed ?? md?.feed], ["URL", md?.source_url],
    ["Pages", md?.page_count], ["Words", md?.words?.toLocaleString()], ["Characters", md?.chars?.toLocaleString()], ["Language", md?.language], ["Converter", md?.converter], ["Imported", md?.imported_at],
  ];
  return rows.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => [k, String(v)]);
}

interface SourceMetaProps {
  metadata?: DocMetadata | null; story?: StoryMetadata | null; expandable?: boolean; className?: string;
  /** false inside a button or link: no nested link and no expand toggle (hover still shows every field). */
  interactive?: boolean;
}

/** Compact chips for a source (date first), full detail on hover, and an optional expand with every field and the front matter. */
export default function SourceMeta({ metadata: md, story, expandable = false, className = "", interactive = true }: SourceMetaProps) {
  const [open, setOpen] = useState(false);
  if (!md && !story) return null;
  const lines = detailLines(md, story);
  const date = formatSourceDate(sourceDateOf(md, story));
  const speakers = md?.speakers?.length ?? 0;
  const url = story?.source_url ?? md?.source_url ?? null;
  const chip = "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] leading-none whitespace-nowrap";
  return (
    <div className={`text-[10px] ${className}`} onClick={interactive ? e => e.stopPropagation() : undefined}>
      <div className="flex flex-wrap items-center gap-1" title={lines.map(([k, v]) => `${k}: ${v}`).join("\n")}>
        {date && <span className={`${chip} border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold`}><Calendar size={10} />{date}{md?.timezone && md.timezone !== "local" ? ` ${md.timezone}` : ""}</span>}
        {md?.duration && <span className={`${chip} border-gray-200 text-gray-600`}><Clock size={10} />{md.duration.replace(/^00:/, "")}</span>}
        {speakers > 0 && <span className={`${chip} border-gray-200 text-gray-600`}><Users size={10} />{speakers} speaker{speakers > 1 ? "s" : ""}</span>}
        {(story?.feed ?? md?.feed) && <span className={`${chip} border-amber-200 bg-amber-50 text-amber-700 max-w-[14rem] truncate`}><Rss size={10} />{story?.feed ?? md?.feed}</span>}
        {md?.kind && md.kind !== "document" && <span className={`${chip} border-gray-200 text-gray-500`}>{md.kind === "transcript" ? <Mic size={10} /> : <FileText size={10} />}{md.kind.replace(/_/g, " ")}</span>}
        {md?.page_count ? <span className={`${chip} border-gray-200 text-gray-500`}>{md.page_count} p</span> : null}
        {md?.words ? <span className={`${chip} border-gray-200 text-gray-400`}>{md.words.toLocaleString()} words</span> : null}
        {url && interactive && <a href={url} target="_blank" rel="noreferrer" className={`${chip} border-gray-200 text-indigo-600 hover:bg-indigo-50`} title={url}><ExternalLink size={10} />link</a>}
        {md?.file_name && md.file_name !== md.display_title && <span className={`${chip} border-transparent text-gray-400 font-mono max-w-[16rem] truncate`} title={md.file_name}>{md.file_name}</span>}
        {expandable && interactive && (
          <button type="button" onClick={() => setOpen(o => !o)} className={`${chip} border-gray-200 text-gray-500 hover:bg-gray-50 cursor-pointer`}>
            {open ? <ChevronDown size={10} /> : <ChevronRight size={10} />}details
          </button>
        )}
      </div>
      {expandable && open && (
        <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px] bg-gray-50 border border-gray-100 rounded-lg p-2">
          {lines.map(([k, v]) => <Fragment key={k}><dt className="text-gray-500">{k}</dt><dd dir="auto" className="text-gray-800 break-all">{v}</dd></Fragment>)}
          {md?.front_matter && Object.entries(md.front_matter).map(([k, v]) => (
            <Fragment key={`fm:${k}`}><dt className="text-gray-400 font-mono">{k}</dt><dd className="text-gray-600 font-mono break-all">{typeof v === "string" ? v : JSON.stringify(v)}</dd></Fragment>
          ))}
        </dl>
      )}
    </div>
  );
}

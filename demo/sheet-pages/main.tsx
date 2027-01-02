/**
 * The sheet's pages, drawn as calendar's event sheet will use them (take
 * T6b): the event's header stays, Repeat turns in under it, and Custom one
 * page deeper. Run with `npm run demo` and open the printed address.
 */
import { StrictMode, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Bell, CalendarDays, Check, ChevronRight, MapPin, Repeat, StickyNote, Tag, User } from "lucide-react";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHandle,
  SheetPage,
  SheetPages,
  SheetTitle,
  useSheetPages,
} from "../../src/components/index.js";
import "../../css/tokens.css";
import "../../css/base.css";
import "../../css/sheet.css";
import "./demo.css";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHLY = "Monthly on the second Tuesday";
const PRESETS = {
  never: "Never",
  daily: "Every day",
  weekly: "Weekly on Tuesday",
  weekdays: "Every weekday",
  monthly: MONTHLY,
} as const;
type Preset = keyof typeof PRESETS;
type Unit = "d" | "w" | "m";
type Ends = "n" | "u" | "c";
type Custom = { n: number; u: Unit; days: number[]; e: Ends };
type Rule = { kind: Preset } | { kind: "custom"; custom: Custom };

const dayList = (days: readonly number[]) =>
  [...days]
    .sort()
    .map((day) => DAYS[day]!.slice(0, 3))
    .join(", ");

/** The rule in words, or null for a weekly rule with no day picked. */
function describe(rule: Custom): string | null {
  const unit = { d: ["days", "Every day"], w: ["weeks", "Weekly"], m: ["months", MONTHLY] }[rule.u];
  let words = rule.n === 1 ? unit[1]! : `Every ${rule.n} ${unit[0]}`;
  if (rule.u === "w") {
    if (rule.days.length === 0) return null;
    words += ` on ${dayList(rule.days)}`;
  }
  return words + (rule.e === "u" ? ", until May 4" : rule.e === "c" ? ", 10 times" : "");
}

/** The word under the Repeat tool: the preset, or a short weekly rule's days. */
function caption(rule: Rule): string {
  if (rule.kind !== "custom") return rule.kind[0]!.toUpperCase() + rule.kind.slice(1);
  const { custom } = rule;
  return custom.u === "w" && custom.n === 1 && custom.days.length < 4 ? dayList(custom.days) : "Custom";
}

function EventPage({ rule, saved, onRevert, onSave }: { rule: Rule; saved: Rule; onRevert: () => void; onSave: () => void }): ReactNode {
  const pages = useSheetPages();
  const dirty = JSON.stringify(rule) !== JSON.stringify(saved);
  const words = rule.kind === "custom" ? describe(rule.custom) : PRESETS[rule.kind];
  return (
    <SheetPage page="event">
      <SheetBody>
        <div className="tools">
          <button
            type="button"
            className="tool"
            data-tool="repeat"
            data-on={rule.kind !== "never" ? "" : undefined}
            aria-label={`Repeat: ${words}`}
            onClick={() => pages.push("repeat")}
          >
            <Repeat size={22} strokeWidth={1.75} />
            <small>{caption(rule)}</small>
          </button>
          <button type="button" className="tool">
            <Bell size={22} strokeWidth={1.75} />
            <small>None</small>
          </button>
          <button type="button" className="tool">
            <Tag size={22} strokeWidth={1.75} />
            <small>No tag</small>
          </button>
          <button type="button" className="tool">
            <CalendarDays size={22} strokeWidth={1.75} />
            <small>Not all day</small>
          </button>
        </div>
        <div className="card">
          <MapPin size={21} strokeWidth={1.75} />
          <span>Performing Arts Center 104</span>
        </div>
        <div className="card">
          <User size={21} strokeWidth={1.75} />
          <span style={{ color: "var(--dl-fg-faint)" }}>Add guests</span>
        </div>
        <div className="card">
          <StickyNote size={21} strokeWidth={1.75} />
          <span>Bring the Holst parts and a pencil</span>
        </div>
      </SheetBody>
      <div className="foot">
        <button type="button" className="btn btn-danger">
          Delete
        </button>
        <button type="button" className="btn btn-ghost" data-foot="left" onClick={dirty ? onRevert : undefined}>
          {dirty ? "Revert" : "Hide"}
        </button>
        <button type="button" className={`btn ${dirty ? "btn-primary" : "btn-ghost"}`} data-foot="right" onClick={dirty ? onSave : undefined}>
          {dirty ? "Save" : "Close"}
        </button>
      </div>
    </SheetPage>
  );
}

function RepeatPage({ rule, onPick, onCustom }: { rule: Rule; onPick: (rule: Rule) => void; onCustom: () => void }): ReactNode {
  const pages = useSheetPages();
  const custom = rule.kind === "custom" ? rule.custom : null;
  return (
    <SheetPage page="repeat" title="Repeat">
      <SheetBody>
        <div role="radiogroup" aria-label="Repeat">
          {(Object.keys(PRESETS) as Preset[]).map((kind) => (
            <button
              key={kind}
              type="button"
              role="radio"
              className="opt"
              data-rule={kind}
              aria-checked={rule.kind === kind}
              onClick={() => {
                onPick({ kind });
                pages.back();
              }}
            >
              <span>{PRESETS[kind]}</span>
              <Check size={20} strokeWidth={2} />
            </button>
          ))}
        </div>
        <div className="group">
          <button
            type="button"
            className="opt opt-more"
            data-rule="custom"
            aria-checked={custom !== null}
            onClick={() => {
              onCustom();
              pages.push("custom");
            }}
          >
            <span>
              <span>{custom ? describe(custom) : "Custom"}</span>
              <small>{custom ? "Change the days, how often, or when it ends" : "Pick days, how often, and when it ends"}</small>
            </span>
            <ChevronRight size={20} strokeWidth={1.75} />
          </button>
        </div>
      </SheetBody>
    </SheetPage>
  );
}

function CustomPage({ draft, onDraft, onDone }: { draft: Custom; onDraft: (next: Custom) => void; onDone: () => void }): ReactNode {
  const pages = useSheetPages();
  const words = describe(draft);
  const plural = draft.n === 1 ? "" : "s";
  return (
    <SheetPage page="custom" title="Custom repeat">
      <SheetBody>
        <div className="rule">
          <div className="rule-row">
            Every
            <input
              className="field"
              type="number"
              min={1}
              value={draft.n}
              aria-label="Repeat every"
              onChange={(event) => onDraft({ ...draft, n: Math.max(1, Number(event.target.value) || 1) })}
            />
            <select className="field" aria-label="Unit" value={draft.u} onChange={(event) => onDraft({ ...draft, u: event.target.value as Unit })}>
              <option value="d">day{plural}</option>
              <option value="w">week{plural}</option>
              <option value="m">month{plural}</option>
            </select>
          </div>
          {draft.u === "w" ? (
            <div className="days" role="group" aria-label="Days">
              {DAYS.map((name, day) => (
                <button
                  key={name}
                  type="button"
                  data-day={day}
                  aria-label={name}
                  aria-pressed={draft.days.includes(day)}
                  onClick={() =>
                    onDraft({
                      ...draft,
                      days: draft.days.includes(day) ? draft.days.filter((d) => d !== day) : [...draft.days, day],
                    })
                  }
                >
                  {name[0]}
                </button>
              ))}
            </div>
          ) : null}
          <div className="rule-row">
            Ends
            <select className="field" aria-label="Ends" value={draft.e} onChange={(event) => onDraft({ ...draft, e: event.target.value as Ends })}>
              <option value="n">Never</option>
              <option value="u">On May 4</option>
              <option value="c">After 10 times</option>
            </select>
          </div>
          <div className="outcome" aria-live="polite">
            {words ?? "Pick a day."}
          </div>
        </div>
      </SheetBody>
      <div className="foot">
        <button
          type="button"
          className="btn btn-primary"
          data-done=""
          disabled={words === null}
          onClick={() => {
            onDone();
            pages.popTo();
          }}
        >
          Done
        </button>
      </div>
    </SheetPage>
  );
}

function Demo(): ReactNode {
  const [open, setOpen] = useState(true);
  const [rule, setRule] = useState<Rule>({ kind: "never" });
  const [saved, setSaved] = useState<Rule>({ kind: "never" });
  const [draft, setDraft] = useState<Custom>({ n: 1, u: "w", days: [2], e: "n" });
  return (
    <main className="day">
      <button type="button" className="day-event" onClick={() => setOpen(true)}>
        Wind ensemble rehearsal
      </button>
      <Sheet open={open} onOpenChange={(next) => setOpen(next)}>
        <SheetContent handle={false}>
          <SheetHandle className="ev-grab" />
          <header className="ev-head">
            <span className="ev-cal">
              <i />
              School <span>Google</span>
            </span>
            <SheetTitle>Wind ensemble rehearsal</SheetTitle>
            <p className="ev-when">Tue, Jan 12, 7 → 9:30 PM</p>
          </header>
          <SheetPages root="event">
            <EventPage rule={rule} saved={saved} onRevert={() => setRule(saved)} onSave={() => setSaved(rule)} />
            <RepeatPage
              rule={rule}
              onPick={setRule}
              onCustom={() => setDraft(rule.kind === "custom" ? { ...rule.custom, days: [...rule.custom.days] } : { n: 1, u: "w", days: [2], e: "n" })}
            />
            <CustomPage draft={draft} onDraft={setDraft} onDone={() => setRule({ kind: "custom", custom: draft })} />
          </SheetPages>
        </SheetContent>
      </Sheet>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);

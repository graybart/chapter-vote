"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import {
  applyRosterImport,
  previewRosterImport,
  type ImportPreview,
  type ImportResult,
} from "@/lib/roster-actions";
import { Button } from "@/components/ui/button";

const LABEL = "Import active members from roster database";

const MISSING_REASON = {
  gone: "not active in the roster database",
  duplicate: "same GTID as someone else on this list",
  "no-gtid": "no GTID here, so they can't be matched",
} as const;

const CONFLICT_REASON = {
  "different-gtid":
    "already on this list with a different GTID. If it's the same person, correct it with Add member.",
  "same-name":
    "someone else has this name. Give one of them a different preferred name in the roster database.",
} as const;

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="m3-title">{title}</h3>
      {note && <p className="m3-body-sm text-on-surface-variant">{note}</p>}
      <ul className="max-h-52 divide-y overflow-y-auto rounded-md border px-3 text-sm">
        {children}
      </ul>
    </section>
  );
}

function Row({ name, detail }: { name: string; detail?: string }) {
  return (
    <li className="py-1.5">
      {name}
      {detail && (
        <span className="ml-2 text-xs text-on-surface-variant">{detail}</span>
      )}
    </li>
  );
}

function Preview({
  preview: p,
  remove,
  setRemove,
}: {
  preview: ImportPreview;
  remove: Set<string>;
  setRemove: (ids: Set<string>) => void;
}) {
  const allTicked = p.missing.length > 0 && remove.size === p.missing.length;
  return (
    <>
      {p.add.length + p.change.length === 0 && (
        <p className="m3-body">No one to add or update.</p>
      )}
      {p.add.length > 0 && (
        <Section title={`Add ${p.add.length}`}>
          {p.add.map((m) => (
            <Row key={m.name} name={m.name} detail={`GTID ${m.gtid}`} />
          ))}
        </Section>
      )}
      {p.change.length > 0 && (
        <Section title={`Update ${p.change.length}`}>
          {p.change.map((m) => (
            <Row key={m.id} name={m.name} detail={m.what} />
          ))}
        </Section>
      )}
      {p.missing.length > 0 && (
        <Section
          title={`Not matched to an active member (${p.missing.length})`}
          note="Tick anyone to make inactive. They're left out of new elections. Past votes and results stay, and so does their place on any election already set up."
        >
          <li className="py-1.5">
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={allTicked}
                onChange={() =>
                  setRemove(
                    new Set(allTicked ? [] : p.missing.map((m) => m.id)),
                  )
                }
              />
              Everyone listed
            </label>
          </li>
          {p.missing.map((m) => (
            <li key={m.id} className="py-1.5">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={remove.has(m.id)}
                  onChange={() => {
                    const next = new Set(remove);
                    if (!next.delete(m.id)) next.add(m.id);
                    setRemove(next);
                  }}
                />
                <span>
                  {m.name}
                  <span className="ml-2 text-xs text-on-surface-variant">
                    {MISSING_REASON[m.reason]}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </Section>
      )}
      {p.noGtid.length > 0 && (
        <Section
          title={`Left out: no GTID (${p.noGtid.length})`}
          note="Without a GTID anyone could vote under their name. Add it in the roster database, then import again."
        >
          {p.noGtid.map((name, i) => (
            <Row key={i} name={name} />
          ))}
        </Section>
      )}
      {p.conflicts.length > 0 && (
        <Section title={`Left out: needs a look (${p.conflicts.length})`}>
          {p.conflicts.map((c, i) => (
            <Row key={i} name={c.name} detail={CONFLICT_REASON[c.reason]} />
          ))}
        </Section>
      )}
      {p.held.length > 0 && (
        <Section
          title={`Waiting for an open election (${p.held.length})`}
          note="These people are voters in an election that's open now, so their details stay as they are. Import again after it closes."
        >
          {p.held.map((m) => (
            <Row key={m.id} name={m.name} detail={m.what} />
          ))}
        </Section>
      )}
      {p.unchanged > 0 && (
        <p className="m3-body-sm text-on-surface-variant">
          {p.unchanged} already up to date.
        </p>
      )}
    </>
  );
}

/** Fetches active members from the roster database, shows what would change, then saves it. */
export function ImportRoster() {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [remove, setRemove] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<ImportResult>) =>
    startTransition(async () => {
      let next: ImportResult;
      try {
        next = await action();
      } catch {
        next = {
          status: "error",
          message: "Something went wrong. Reload the page to check the list.",
        };
      }
      setRemove(new Set());
      setResult(next);
    });

  const preview = result?.status === "preview" ? result.preview : null;
  const nothingToSave =
    !!preview &&
    preview.add.length + preview.change.length + remove.size === 0;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setResult(null);
          run(previewRosterImport);
        }
      }}
    >
      <Dialog.Trigger
        render={
          <Button
            type="button"
            variant="tonal"
            className="h-auto min-h-10 max-w-full whitespace-normal py-2 text-left"
          >
            {LABEL}
          </Button>
        }
      />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px]" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[min(42rem,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-xl bg-surface-high p-6 text-on-surface shadow-e3 outline-none">
          <div className="flex flex-col gap-1.5">
            <Dialog.Title className="m3-headline">
              Import active members
            </Dialog.Title>
            <Dialog.Description className="m3-body text-on-surface-variant">
              Nothing is saved until you click Import. Voter lists of elections
              you’ve already created don’t change.
            </Dialog.Description>
          </div>

          {result?.message && (
            <p
              role="status"
              className="m3-body rounded-sm bg-secondary-container px-4 py-3 text-on-secondary-container"
            >
              {result.message}
            </p>
          )}
          {!result && <p className="m3-body">Getting the member list…</p>}
          {preview && (
            <Preview preview={preview} remove={remove} setRemove={setRemove} />
          )}

          <div className="flex items-center justify-end gap-2">
            <Dialog.Close
              render={
                <Button type="button" variant="text">
                  {preview || !result ? "Cancel" : "Done"}
                </Button>
              }
            />
            {preview && (
              <Button
                type="button"
                disabled={pending || nothingToSave}
                disabledReason={
                  pending ? "Importing…" : "There's nothing to save."
                }
                onClick={() =>
                  run(() => applyRosterImport(preview.key, [...remove]))
                }
              >
                {pending ? "Importing…" : "Import"}
              </Button>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

"use client";

import * as React from "react";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { cn, normalizeName } from "@/lib/utils";

/**
 * A text field that suggests names from the chapter roster while still
 * accepting anything typed.
 *
 * Deliberately an autocomplete and not a picker: a nominee doesn't have
 * to be on the roster — a contest can be "Yes / No" on a motion, or a
 * candidate can be someone who hasn't been added yet. So the suggestions
 * are a convenience, never a constraint, and the field posts whatever
 * text it holds when the form is submitted.
 *
 * The last row is always `Other: "<what you typed>"`, and it's the one
 * that's armed by default — nothing in the roster list is highlighted
 * until you arrow onto it, so pressing Enter submits your own text
 * rather than snapping to whichever name happened to sort first. That
 * row isn't a real list item for exactly that reason: it represents
 * "no suggestion chosen", which is what an empty highlight already
 * means, so it reflects the behaviour instead of competing with it.
 */
export function NameAutocomplete({
  name,
  names,
  placeholder,
  required,
  disabled,
  title,
  className,
}: {
  /** Form field name; the raw text is what gets posted. */
  name: string;
  /** Roster names to suggest. */
  names: string[];
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  const [value, setValue] = React.useState("");
  const [rosterHighlighted, setRosterHighlighted] = React.useState(false);
  const actionsRef = React.useRef<Autocomplete.Root.Actions | null>(null);

  const typed = value.trim();
  // Redundant once what you've typed IS a roster name — at that point the
  // matching row above says the same thing.
  const showOther =
    typed.length > 0 &&
    !names.some((n) => normalizeName(n) === normalizeName(typed));

  return (
    <Autocomplete.Root
      items={names}
      value={value}
      onValueChange={setValue}
      actionsRef={actionsRef}
      onItemHighlighted={(item) => setRosterHighlighted(item !== undefined)}
    >
      <Autocomplete.Input
        name={name}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        title={title}
        autoComplete="off"
        className={cn(
          "m3-body flex h-12 w-full rounded-xs bg-transparent px-4 py-2",
          "border border-outline text-on-surface",
          "placeholder:text-on-surface-variant/70",
          "transition-[border-color,box-shadow] duration-150",
          "outline-none focus:border-primary focus:shadow-[inset_0_0_0_1px_var(--m3-primary)]",
          "disabled:cursor-not-allowed disabled:border-on-surface/12 disabled:text-on-surface/38",
          className,
        )}
      />

      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={4} className="z-50">
          <Autocomplete.Popup
            className={cn(
              "max-h-[min(20rem,var(--available-height))] w-[var(--anchor-width)] overflow-y-auto",
              "rounded-sm bg-surface-high p-2 text-on-surface shadow-e2",
              "outline outline-1 outline-outline-variant",
            )}
          >
            <Autocomplete.List>
              {(item: string) => (
                <Autocomplete.Item
                  key={item}
                  value={item}
                  className={cn(
                    "m3-body cursor-default select-none rounded-xs px-3 py-2.5 outline-none",
                    "data-[highlighted]:bg-on-surface/8",
                  )}
                >
                  {item}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>

            {showOther && (
              <div
                // Not role="option": it sits outside the listbox and isn't
                // one of the suggestions — it's the "take my text as-is"
                // escape hatch, which Enter already does.
                // Keep focus in the input so the caret doesn't jump.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => actionsRef.current?.close()}
                className={cn(
                  "m3-body mt-1 cursor-default select-none rounded-xs border-t border-outline-variant",
                  "px-3 pb-2.5 pt-3 text-on-surface",
                  !rosterHighlighted && "bg-secondary-container text-on-secondary-container",
                )}
              >
                <span className="text-on-surface-variant">Other: </span>
                <span className="font-medium">{typed}</span>
              </div>
            )}
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}

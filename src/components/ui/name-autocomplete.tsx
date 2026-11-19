"use client";

import * as React from "react";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { cn } from "@/lib/utils";

/**
 * A text field that suggests names from the chapter roster while still
 * accepting anything typed.
 *
 * Deliberately an autocomplete and not a picker: a nominee doesn't have
 * to be on the roster — a contest can be "Yes / No" on a motion, or a
 * candidate can be someone who hasn't been added yet. So the suggestions
 * are a convenience, never a constraint, and the field posts whatever
 * text it holds when the form is submitted.
 */
export function NameAutocomplete({
  name,
  names,
  placeholder,
  required,
  disabled,
  title,
  className,
  emptyMessage = "No roster match — what you typed will be used as-is.",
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
  emptyMessage?: string;
}) {
  return (
    <Autocomplete.Root items={names}>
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
            <Autocomplete.Empty className="m3-body-sm px-3 py-2 text-on-surface-variant empty:p-0">
              {emptyMessage}
            </Autocomplete.Empty>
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
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}

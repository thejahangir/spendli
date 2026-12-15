"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Collapse } from "@/components/ui/collapse";

export interface SelectMenuOption<T extends string | number> {
  value: T;
  label: string;
  /** Small tag on the right, e.g. "This month" */
  hint?: string;
}

interface SelectMenuProps<T extends string | number> {
  value: T;
  options: Array<SelectMenuOption<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
  icon?: ReactNode;
  className?: string;
}

export function SelectMenu<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  icon,
  className,
}: SelectMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  useEffect(() => {
    if (!open) return;
    function closeOnOutside(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.children[activeIndex]?.scrollIntoView({
      block: "nearest",
    });
  }, [activeIndex, open]);

  function openMenu() {
    setActiveIndex(selectedIndex);
    setOpen(true);
  }

  function choose(index: number) {
    const option = options[index];
    if (option) onChange(option.value);
    setOpen(false);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    const last = options.length - 1;
    switch (e.key) {
      case "ArrowDown":
        setActiveIndex((i) => Math.min(last, i + 1));
        break;
      case "ArrowUp":
        setActiveIndex((i) => Math.max(0, i - 1));
        break;
      case "Home":
        setActiveIndex(0);
        break;
      case "End":
        setActiveIndex(last);
        break;
      case "Enter":
      case " ":
        choose(activeIndex);
        break;
      case "Escape":
        setOpen(false);
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        role="combobox"
        aria-label={`${ariaLabel}: ${options[selectedIndex]?.label ?? ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        onBlur={() => setOpen(false)}
        className={cn(
          "flex min-h-[48px] w-full items-center gap-2 rounded-xl border bg-[#FFFFFF] px-3.5 py-2 text-left text-sm font-medium text-[#000000] transition-colors hover:bg-[#F8F9FA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]",
          open ? "border-[#390099]" : "border-[#D1D5DB]"
        )}
      >
        {icon}
        <span className="min-w-0 flex-1 truncate">
          {options[selectedIndex]?.label}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[#390099] transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      <Collapse
        open={open}
        className="absolute left-0 top-full z-20 mt-2 w-full min-w-[270px] rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] shadow-[0_14px_34px_-8px_rgba(15,23,42,0.28)]"
      >
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          // Keep focus on the button so keyboard control and blur keep working
          onMouseDown={(e) => e.preventDefault()}
          className="max-h-72 overflow-y-auto overscroll-contain p-1.5"
        >
          {options.map((option, index) => {
            const selected = index === selectedIndex;
            return (
              <li
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={selected}
                onClick={() => choose(index)}
                onPointerMove={() => setActiveIndex(index)}
                className={cn(
                  "flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-medium",
                  selected
                    ? "bg-[#390099]/10 text-[#390099]"
                    : "text-[#000000]",
                  index === activeIndex && !selected && "bg-[#F4F6F8]",
                  index === activeIndex &&
                    selected &&
                    "ring-1 ring-inset ring-[#390099]/40"
                )}
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.hint && (
                  <span className="shrink-0 text-[11px] font-normal text-[#000000]/65">
                    {option.hint}
                  </span>
                )}
                <Check
                  className={cn(
                    "h-4 w-4 shrink-0",
                    selected ? "opacity-100" : "opacity-0"
                  )}
                />
              </li>
            );
          })}
        </ul>
      </Collapse>
    </div>
  );
}

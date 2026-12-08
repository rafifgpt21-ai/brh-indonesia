"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { IconCheck, IconChevronDown, IconClose, IconSearch } from "./Icons";

export interface TactileSelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
  keywords?: string;
}

export interface TactileSelectProps {
  options: TactileSelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  id?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  searchable?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
  size?: "sm" | "md";
  align?: "start" | "end";
}

interface FloatingPos {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: "bottom" | "top";
}

function computeFloatingPosition(
  rect: DOMRect,
  align: "start" | "end",
  minWidth = 224,
): FloatingPos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 8;
  const gap = 6;
  const width = Math.min(Math.max(rect.width, minWidth), vw - margin * 2);

  let left = align === "end" ? rect.right - width : rect.left;
  if (left + width > vw - margin) {
    left = Math.max(margin, rect.right - width);
  }
  if (left + width > vw - margin) {
    left = Math.max(margin, vw - width - margin);
  }
  if (left < margin) {
    left = margin;
  }

  const spaceBelow = vh - rect.bottom - margin - gap;
  const spaceAbove = rect.top - margin - gap;
  const openBelow = spaceBelow >= 216 || spaceBelow >= spaceAbove;

  if (openBelow) {
    return {
      left,
      width,
      top: rect.bottom + gap,
      maxHeight: Math.max(140, Math.min(340, spaceBelow)),
      placement: "bottom",
    };
  }

  return {
    left,
    width,
    bottom: vh - rect.top + gap,
    maxHeight: Math.max(140, Math.min(340, spaceAbove)),
    placement: "top",
  };
}

function findNextEnabledIndex(
  items: TactileSelectOption[],
  startIndex: number,
  direction: 1 | -1,
): number {
  if (items.length === 0) return -1;
  for (let step = 0; step < items.length; step++) {
    const idx = (startIndex + step * direction + items.length) % items.length;
    if (!items[idx]?.disabled) return idx;
  }
  return -1;
}

export function TactileSelect({
  options,
  value,
  defaultValue,
  onChange,
  name,
  id,
  placeholder = "Pilih...",
  searchPlaceholder = "Cari pilihan...",
  emptyText = "Tidak ada pilihan yang cocok.",
  searchable = true,
  disabled = false,
  ariaLabel,
  className,
  style,
  size = "md",
  align = "start",
}: TactileSelectProps) {
  const reactId = useId();
  const listboxId = `tc-select-list-${reactId}`;

  const isControlled = value !== undefined;
  const [uncontrolled, setUncontrolled] = useState<{
    seed: string | undefined;
    value: string;
  }>(() => ({
    seed: defaultValue,
    value: defaultValue ?? "",
  }));

  const currentValue = isControlled
    ? value
    : uncontrolled.seed === defaultValue
      ? uncontrolled.value
      : (defaultValue ?? "");

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [pos, setPos] = useState<FloatingPos | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === currentValue) ?? null,
    [options, currentValue],
  );

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    return options.filter((opt) => {
      const haystack = `${opt.label} ${opt.description ?? ""} ${opt.keywords ?? ""}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [options, query]);

  const safeActiveIndex = useMemo(() => {
    if (filteredOptions.length === 0) return -1;
    if (
      activeIndex >= 0 &&
      activeIndex < filteredOptions.length &&
      !filteredOptions[activeIndex]?.disabled
    ) {
      return activeIndex;
    }
    const selIdx = filteredOptions.findIndex(
      (opt) => opt.value === currentValue && !opt.disabled,
    );
    if (selIdx >= 0) return selIdx;
    return findNextEnabledIndex(filteredOptions, 0, 1);
  }, [filteredOptions, activeIndex, currentValue]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setQuery("");
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const openMenu = useCallback(
    (initialQuery = "") => {
      if (disabled) return;
      const triggerEl = triggerRef.current;
      if (triggerEl) {
        const rect = triggerEl.getBoundingClientRect();
        setPos(computeFloatingPosition(rect, align));
        const rdxRoot = triggerEl.closest(".rdx-root") as HTMLElement | null;
        setPortalTarget(rdxRoot ?? document.body);
      }
      setQuery(initialQuery);
      const selectedIdx = options.findIndex(
        (opt) => opt.value === currentValue && !opt.disabled,
      );
      setActiveIndex(
        selectedIdx >= 0 ? selectedIdx : findNextEnabledIndex(options, 0, 1),
      );
      setOpen(true);
    },
    [disabled, align, options, currentValue],
  );

  const commitValue = useCallback(
    (nextVal: string) => {
      if (!isControlled) {
        setUncontrolled({ seed: defaultValue, value: nextVal });
      }
      onChange?.(nextVal);
      closeMenu(true);
    },
    [isControlled, defaultValue, onChange, closeMenu],
  );

  // Focus search input on desktop fine pointers; scroll active option into view
  useEffect(() => {
    if (!open) return;
    const isFinePointer =
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: fine)").matches;
    if (searchable && isFinePointer) {
      const raf = window.requestAnimationFrame(() => {
        const input = searchInputRef.current;
        if (input) {
          input.focus({ preventScroll: true });
          const len = input.value.length;
          input.setSelectionRange(len, len);
        }
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [open, searchable]);

  // Keep active option visible in scrollable listbox
  useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    const listEl = listRef.current;
    if (!listEl) return;
    const activeEl = listEl.querySelector<HTMLElement>(
      `[data-option-index="${safeActiveIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [open, safeActiveIndex]);

  // Reposition on viewport resize or ancestor scroll
  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = (event?: Event) => {
      if (
        event?.type === "scroll" &&
        event.target instanceof Node &&
        panelRef.current?.contains(event.target)
      ) {
        return;
      }
      const triggerEl = triggerRef.current;
      if (!triggerEl) return;
      const rect = triggerEl.getBoundingClientRect();
      if (rect.bottom < -4 || rect.top > window.innerHeight + 4) {
        closeMenu(false);
        return;
      }
      setPos(computeFloatingPosition(rect, align));
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, align, closeMenu]);

  // Outside click and capture-phase keyboard navigation while open
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      closeMenu(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeMenu(true);
        return;
      }

      if (e.key === "Tab") {
        closeMenu(false);
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        if (filteredOptions.length === 0) return;
        const nextIdx =
          safeActiveIndex < 0
            ? findNextEnabledIndex(filteredOptions, 0, 1)
            : findNextEnabledIndex(filteredOptions, safeActiveIndex + 1, 1);
        setActiveIndex(nextIdx);
        return;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        if (filteredOptions.length === 0) return;
        const prevIdx =
          safeActiveIndex < 0
            ? findNextEnabledIndex(
                filteredOptions,
                filteredOptions.length - 1,
                -1,
              )
            : findNextEnabledIndex(filteredOptions, safeActiveIndex - 1, -1);
        setActiveIndex(prevIdx);
        return;
      }

      if (e.key === "Home") {
        if (document.activeElement === searchInputRef.current && query.length > 0) {
          return;
        }
        e.preventDefault();
        setActiveIndex(findNextEnabledIndex(filteredOptions, 0, 1));
        return;
      }

      if (e.key === "End") {
        if (document.activeElement === searchInputRef.current && query.length > 0) {
          return;
        }
        e.preventDefault();
        setActiveIndex(
          findNextEnabledIndex(filteredOptions, filteredOptions.length - 1, -1),
        );
        return;
      }

      if (e.key === "Enter") {
        if (
          document.activeElement instanceof HTMLElement &&
          document.activeElement.dataset.clearSearch === "true"
        ) {
          return;
        }
        const chosen = filteredOptions[safeActiveIndex];
        if (chosen && !chosen.disabled) {
          e.preventDefault();
          e.stopPropagation();
          commitValue(chosen.value);
        }
      }
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, filteredOptions, safeActiveIndex, query, closeMenu, commitValue]);

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled || open) return;
    if (
      e.key === "ArrowDown" ||
      e.key === "ArrowUp" ||
      e.key === "Enter" ||
      e.key === " "
    ) {
      e.preventDefault();
      openMenu("");
      return;
    }
    if (
      searchable &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      e.preventDefault();
      openMenu(e.key);
    }
  };

  const displayLabel = selectedOption ? selectedOption.label : placeholder;
  const isPlaceholder = !selectedOption;

  // Extract height / fontSize from style so they apply cleanly to the trigger without wrapper mismatch
  const triggerInlineStyle: CSSProperties | undefined =
    style?.height !== undefined || style?.fontSize !== undefined
      ? {
          ...(style.height !== undefined ? { height: style.height } : {}),
          ...(style.fontSize !== undefined ? { fontSize: style.fontSize } : {}),
        }
      : undefined;

  const wrapperInlineStyle: CSSProperties | undefined = style
    ? {
        ...style,
        height: undefined,
      }
    : undefined;

  const listMaxHeight = pos
    ? Math.max(96, pos.maxHeight - (searchable ? 52 : 12))
    : 240;

  return (
    <div
      className={`tc-select-wrap${size === "sm" ? " tc-select-sm" : ""}${className ? ` ${className}` : ""}`}
      style={wrapperInlineStyle}
    >
      {name && <input type="hidden" name={name} value={currentValue} />}

      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={
          open && safeActiveIndex >= 0
            ? `${listboxId}-opt-${safeActiveIndex}`
            : undefined
        }
        aria-label={ariaLabel}
        disabled={disabled}
        data-open={open ? "true" : undefined}
        data-placeholder={isPlaceholder ? "true" : undefined}
        className="tc-select-trigger"
        style={triggerInlineStyle}
        onClick={(e) => {
          e.preventDefault();
          if (open) {
            closeMenu(false);
          } else {
            openMenu("");
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="tc-select-value">{displayLabel}</span>
        <span className="tc-select-chevron" aria-hidden="true">
          <IconChevronDown size={14} />
        </span>
      </button>

      {open &&
        pos &&
        portalTarget &&
        createPortal(
          <div
            ref={panelRef}
            className="tc-popover tc-select-panel"
            data-placement={pos.placement}
            style={{
              left: pos.left,
              width: pos.width,
              ...(pos.top !== undefined ? { top: pos.top } : {}),
              ...(pos.bottom !== undefined ? { bottom: pos.bottom } : {}),
              maxHeight: pos.maxHeight,
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {searchable && (
              <div className="tc-select-search-row">
                <span className="tc-select-search-icon" aria-hidden="true">
                  <IconSearch size={14} />
                </span>
                <input
                  ref={searchInputRef}
                  type="text"
                  className="tc-select-search-input"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  autoComplete="off"
                  spellCheck={false}
                />
                {query && (
                  <button
                    type="button"
                    data-clear-search="true"
                    className="tc-select-search-clear"
                    aria-label="Hapus pencarian"
                    onClick={() => {
                      setQuery("");
                      setActiveIndex(0);
                      searchInputRef.current?.focus();
                    }}
                  >
                    <IconClose size={12} />
                  </button>
                )}
              </div>
            )}

            <div
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel || placeholder}
              className="tc-select-list"
              style={{ maxHeight: listMaxHeight }}
            >
              {filteredOptions.length === 0 ? (
                <div className="tc-select-empty">{emptyText}</div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const selected = opt.value === currentValue;
                  const active = idx === safeActiveIndex;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      id={`${listboxId}-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      disabled={opt.disabled}
                      data-option-index={idx}
                      data-selected={selected ? "true" : undefined}
                      data-active={active ? "true" : undefined}
                      className="tc-select-option"
                      onMouseEnter={() => {
                        if (!opt.disabled) setActiveIndex(idx);
                      }}
                      onClick={() => {
                        if (!opt.disabled) commitValue(opt.value);
                      }}
                    >
                      <span className="tc-select-option-body">
                        <span className="tc-select-option-label">
                          {opt.label}
                        </span>
                        {opt.description && (
                          <span className="tc-select-option-desc">
                            {opt.description}
                          </span>
                        )}
                      </span>
                      {selected && (
                        <span className="tc-select-check" aria-hidden="true">
                          <IconCheck size={14} />
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          portalTarget,
        )}
    </div>
  );
}

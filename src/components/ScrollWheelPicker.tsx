import React, { useCallback, useEffect, useRef } from 'react';

const ITEM_HEIGHT = 30;

interface ScrollWheelPickerProps {
  label: string;
  values: string[];
  value: string;
  onChange: (val: string) => void;
  compact?: boolean;
}

export const ScrollWheelPicker: React.FC<ScrollWheelPickerProps> = ({
  label,
  values,
  value,
  onChange,
  compact = false,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const wheelLockRef = useRef(false);
  const isDraggingRef = useRef(false);
  const dragStartYRef = useRef(0);
  const dragStartScrollRef = useRef(0);
  const currentValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const isProgrammaticSyncRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    currentValueRef.current = value;
  }, [value]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, []);

  // Sync scroll position instantaneously when options or external value change
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || isDraggingRef.current) return;
    const idx = Math.max(0, values.indexOf(value));
    const targetTop = idx * ITEM_HEIGHT;
    if (Math.abs(el.scrollTop - targetTop) > 1) {
      isProgrammaticSyncRef.current = true;
      const prevBehavior = el.style.scrollBehavior;
      el.style.scrollBehavior = 'auto';
      el.scrollTop = targetTop;
      el.style.scrollBehavior = prevBehavior;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = window.setTimeout(() => {
        isProgrammaticSyncRef.current = false;
        syncTimerRef.current = null;
      }, 60);
    }
  }, [values, value]);

  // Non-passive mouse wheel step scrolling
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (wheelLockRef.current) return;
      wheelLockRef.current = true;
      isProgrammaticSyncRef.current = false;
      const dir = e.deltaY > 0 ? 1 : -1;
      const currentIdx = Math.round(el.scrollTop / ITEM_HEIGHT);
      const nextIdx = Math.max(0, Math.min(values.length - 1, currentIdx + dir));
      el.scrollTo({
        top: nextIdx * ITEM_HEIGHT,
        behavior: 'smooth',
      });
      setTimeout(() => {
        wheelLockRef.current = false;
      }, 90);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [values.length]);

  // Global mousemove/mouseup for desktop drag-to-scroll
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current || !scrollerRef.current) return;
      const dy = e.pageY - dragStartYRef.current;
      scrollerRef.current.scrollTop = dragStartScrollRef.current - dy;
    };

    const handleMouseUp = () => {
      if (!isDraggingRef.current || !scrollerRef.current) return;
      isDraggingRef.current = false;
      const el = scrollerRef.current;
      el.style.scrollBehavior = 'smooth';
      const snapIdx = Math.max(
        0,
        Math.min(values.length - 1, Math.round(el.scrollTop / ITEM_HEIGHT)),
      );
      el.scrollTo({
        top: snapIdx * ITEM_HEIGHT,
        behavior: 'smooth',
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [values.length]);

  const handleScroll = useCallback(() => {
    if (isProgrammaticSyncRef.current) return;
    const el = scrollerRef.current;
    if (!el) return;
    const rawIdx = Math.round(el.scrollTop / ITEM_HEIGHT);
    const clampedIdx = Math.max(0, Math.min(values.length - 1, rawIdx));
    const nextVal = values[clampedIdx];
    if (nextVal !== undefined && nextVal !== currentValueRef.current) {
      currentValueRef.current = nextVal;
      onChangeRef.current(nextVal);
    }
  }, [values]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    dragStartYRef.current = e.pageY;
    dragStartScrollRef.current = el.scrollTop;
    el.style.scrollBehavior = 'auto';
  };

  const handleItemClick = (idx: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({
      top: idx * ITEM_HEIGHT,
      behavior: 'smooth',
    });
  };

  return (
    <div className={`${compact ? 'w-14 sm:w-16' : 'w-20'} text-center`}>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-0.5">
        {label}
      </div>
      <div className="wheel-container">
        <div className="wheel-highlight-bar" />
        <div className="wheel-fade-top" />
        <div className="wheel-fade-bottom" />
        <div
          ref={scrollerRef}
          className="wheel-scroller"
          onScroll={handleScroll}
          onMouseDown={handleMouseDown}
        >
          {values.map((val, idx) => (
            <button
              key={val}
              type="button"
              onClick={() => handleItemClick(idx)}
              className={`wheel-item w-full bg-transparent border-0 ${
                val === value ? 'active' : ''
              }`}
            >
              {val}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

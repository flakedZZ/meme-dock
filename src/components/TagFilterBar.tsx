import { Check, ChevronDown, ChevronLeft, ChevronRight, Search, Tags, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TagInfo } from "../types";

export function matchesTag(tag: TagInfo, rawKeyword: string): boolean {
  const kw = rawKeyword.trim().toLowerCase();
  if (!kw) return true;
  if (tag.name.toLowerCase().includes(kw)) return true;
  if (tag.pinyinFull && tag.pinyinFull.toLowerCase().includes(kw)) return true;
  if (tag.pinyinInitials && tag.pinyinInitials.toLowerCase().includes(kw)) return true;
  return false;
}

interface TagFilterBarProps {
  sort: "recent" | "frequent" | "newest";
  onSortChange: (sort: "recent" | "frequent" | "newest") => void;
  tags: TagInfo[];
  selectedTags: string[];
  onToggleTag: (tagName: string) => void;
  onClearTags: () => void;
  popoverOpen: boolean;
  onPopoverOpenChange: (open: boolean) => void;
}

export function TagFilterBar({
  sort,
  onSortChange,
  tags,
  selectedTags,
  onToggleTag,
  onClearTags,
  popoverOpen,
  onPopoverOpenChange,
}: TagFilterBarProps) {
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [tagSearch, setTagSearch] = useState("");

  const shellRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const popoverSearchRef = useRef<HTMLInputElement>(null);

  const selectedSet = useMemo(() => new Set(selectedTags), [selectedTags]);

  // Pin selected tags to the front while preserving count/name order within each group
  const orderedTags = useMemo(() => {
    const selected: TagInfo[] = [];
    const unselected: TagInfo[] = [];
    for (const t of tags) {
      if (selectedSet.has(t.name)) {
        selected.push(t);
      } else {
        unselected.push(t);
      }
    }
    return [...selected, ...unselected];
  }, [tags, selectedSet]);

  const filteredPopoverTags = useMemo(() => {
    if (!tagSearch.trim()) return orderedTags;
    return orderedTags.filter((t) => matchesTag(t, tagSearch));
  }, [orderedTags, tagSearch]);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => ro.disconnect();
  }, [orderedTags, updateScrollState]);

  // Focus search input when popover opens; reset search when it closes
  useEffect(() => {
    if (popoverOpen) {
      window.setTimeout(() => {
        popoverSearchRef.current?.focus();
      }, 20);
    } else {
      setTagSearch("");
    }
  }, [popoverOpen]);

  // Close popover on outside click
  useEffect(() => {
    if (!popoverOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (shellRef.current && !shellRef.current.contains(e.target as Node)) {
        onPopoverOpenChange(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [popoverOpen, onPopoverOpenChange]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }
  };

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <div className="tag-bar-shell" ref={shellRef}>
      <div className="tag-bar">
        {/* Fixed left: sort & clear */}
        <div className="tag-bar-left">
          <select
            className="sort-select"
            value={sort}
            onChange={(e) =>
              onSortChange(e.target.value as "recent" | "frequent" | "newest")
            }
          >
            <option value="recent">最近使用</option>
            <option value="frequent">最常使用</option>
            <option value="newest">最新导入</option>
          </select>

          {selectedTags.length > 0 && (
            <button
              type="button"
              className="tag-pill tag-clear-pill"
              title="清除所有已选标签"
              onClick={onClearTags}
            >
              清除 ({selectedTags.length}) ×
            </button>
          )}
        </div>

        {/* Middle: horizontally scrollable tag strip with wheel support & arrows */}
        <div className="tag-scroll-wrap">
          {canScrollLeft && (
            <button
              type="button"
              className="tag-scroll-arrow left"
              title="向左滚动标签"
              onClick={() => scrollByAmount(-160)}
            >
              <ChevronLeft size={13} />
            </button>
          )}

          <div
            ref={scrollRef}
            className="tag-scroll"
            onScroll={updateScrollState}
            onWheel={handleWheel}
          >
            {orderedTags.map((t) => {
              const isSelected = selectedSet.has(t.name);
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`tag-pill ${isSelected ? "selected" : ""}`}
                  onClick={() => onToggleTag(t.name)}
                >
                  #{t.name} ({t.count})
                </button>
              );
            })}
          </div>

          {canScrollRight && (
            <button
              type="button"
              className="tag-scroll-arrow right"
              title="向右滚动标签"
              onClick={() => scrollByAmount(160)}
            >
              <ChevronRight size={13} />
            </button>
          )}
        </div>

        {/* Fixed right: expand all tags popover */}
        {tags.length > 0 && (
          <div className="tag-bar-right">
            <button
              type="button"
              className={`tag-more-btn ${popoverOpen ? "active" : ""}`}
              title={`展开全部 ${tags.length} 个标签并搜索`}
              onClick={() => onPopoverOpenChange(!popoverOpen)}
            >
              <Tags size={12} />
              <span>全部</span>
              <ChevronDown
                size={11}
                className={`tag-more-chevron ${popoverOpen ? "open" : ""}`}
              />
            </button>
          </div>
        )}
      </div>

      {/* All-tags searchable popover */}
      {popoverOpen && (
        <div className="tag-popover" role="dialog" aria-label="全部标签">
          <div className="tag-popover-header">
            <div className="tag-popover-search">
              <Search size={12} color="var(--text-muted)" />
              <input
                ref={popoverSearchRef}
                className="tag-popover-input"
                placeholder="筛选标签（支持中文 / 拼音首字母）..."
                value={tagSearch}
                onChange={(e) => setTagSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    onPopoverOpenChange(false);
                  } else if (e.key === "Enter" && filteredPopoverTags.length > 0) {
                    e.preventDefault();
                    onToggleTag(filteredPopoverTags[0].name);
                    if (tagSearch.trim()) {
                      setTagSearch("");
                    }
                  }
                }}
              />
              {tagSearch && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 18, height: 18 }}
                  onClick={() => setTagSearch("")}
                >
                  <X size={11} />
                </button>
              )}
            </div>

            <span className="tag-popover-meta">
              {selectedTags.length > 0
                ? `已选 ${selectedTags.length} / 共 ${tags.length}`
                : `共 ${tags.length} 个`}
            </span>

            {selectedTags.length > 0 && (
              <button
                type="button"
                className="tag-popover-clear"
                onClick={onClearTags}
              >
                清空
              </button>
            )}

            <button
              type="button"
              className="icon-btn"
              style={{ width: 22, height: 22 }}
              title="关闭 (Esc)"
              onClick={() => onPopoverOpenChange(false)}
            >
              <X size={13} />
            </button>
          </div>

          <div className="tag-popover-list">
            {filteredPopoverTags.length > 0 ? (
              filteredPopoverTags.map((t) => {
                const isSelected = selectedSet.has(t.name);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`tag-pill tag-popover-pill ${
                      isSelected ? "selected" : ""
                    }`}
                    onClick={() => onToggleTag(t.name)}
                  >
                    {isSelected && <Check size={10} />}
                    <span>
                      #{t.name} ({t.count})
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="tag-popover-empty">没有匹配的标签</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

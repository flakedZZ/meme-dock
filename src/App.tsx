import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Edit3,
  FolderPlus,
  Pin,
  Search,
  Settings,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, fileUrl } from "./api";
import { EditMemeModal } from "./components/EditMemeModal";
import { ImportModal } from "./components/ImportModal";
import { SettingsModal } from "./components/SettingsModal";
import { matchesTag, TagFilterBar } from "./components/TagFilterBar";
import type { AppSettings, ImportResult, MemeItem, MemePage, TagInfo } from "./types";

const DEFAULT_SETTINGS: AppSettings = {
  toggleShortcut: "Alt+E",
  quickCaptureShortcut: "Alt+Shift+E",
  autoSend: false,
  qqDockEnabled: false,
  pageSize: 20,
  theme: "system",
  pasteDelayMs: 120,
};

export function App() {
  const [query, setQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sort, setSort] = useState<"recent" | "frequent" | "newest">("recent");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<MemePage>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 20,
    totalPages: 1,
  });
  const [tags, setTags] = useState<TagInfo[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [focusedIdx, setFocusedIdx] = useState(0);

  const [showImport, setShowImport] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"general" | "about" | null>(null);
  const [showTagPopover, setShowTagPopover] = useState(false);
  const [editingMeme, setEditingMeme] = useState<MemeItem | null>(null);
  const [pinned, setPinned] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState("");
  const [appVersion, setAppVersion] = useState("");
  const [hashDismissedToken, setHashDismissedToken] = useState<string | null>(null);
  const [hashSuggestIdx, setHashSuggestIdx] = useState(0);

  const searchRef = useRef<HTMLInputElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const hashListRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const wheelLockRef = useRef(0);

  const hashMatch = useMemo(() => /(?:^|\s)(#([^\s#]*))$/.exec(query), [query]);
  const hashToken = hashMatch ? hashMatch[1] : null;
  const hashKeyword = hashMatch ? hashMatch[2] : "";

  const hashSuggestions = useMemo(() => {
    if (!hashMatch) return [];
    const selectedSet = new Set(selectedTags);
    const unselected: TagInfo[] = [];
    const selected: TagInfo[] = [];
    for (const t of tags) {
      if (!matchesTag(t, hashKeyword)) continue;
      if (selectedSet.has(t.name)) {
        selected.push(t);
      } else {
        unselected.push(t);
      }
    }
    return [...unselected, ...selected].slice(0, 30);
  }, [hashMatch, hashKeyword, tags, selectedTags]);

  const hashSuggestOpen = Boolean(
    hashMatch && hashDismissedToken !== hashToken && tags.length > 0,
  );

  // Avoid flashing empty grid when user types a bare "#" to open tag autocomplete
  const effectiveQuery = useMemo(() => {
    if (!hashMatch) return query;
    if (hashKeyword === "") {
      return query.replace(/(?:^|\s)#$/, "").trim();
    }
    return query.replace(/(?:^|\s)#([^\s#]*)$/, " $1").trim();
  }, [query, hashMatch, hashKeyword]);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 2600);
  }, []);

  const applyTheme = useCallback((theme: string) => {
    if (theme === "dark" || theme === "light") {
      document.documentElement.setAttribute("data-theme", theme);
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  }, []);

  const refreshMemes = useCallback(async () => {
    try {
      const res = await api.queryMemes({
        query: effectiveQuery,
        tags: selectedTags,
        page,
        pageSize: settings.pageSize || 20,
        sort,
      });
      setData(res);
      setFocusedIdx(0);
    } catch (e) {
      flashToast(`加载失败: ${String(e)}`);
    }
  }, [effectiveQuery, selectedTags, page, settings.pageSize, sort, flashToast]);

  const refreshTags = useCallback(async () => {
    try {
      const list = await api.listTags();
      setTags(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    api.getSettings().then((s) => {
      setSettings(s);
      applyTheme(s.theme);
    });
    api
      .getPlatformStatus()
      .then((p) => setAppVersion(p.appVersion))
      .catch(() => {});
  }, [applyTheme]);

  useEffect(() => {
    refreshMemes();
  }, [refreshMemes]);

  useEffect(() => {
    refreshTags();
  }, [refreshTags]);

  // Suspend blur auto-hide when pinned or a modal is open
  useEffect(() => {
    api.setSuspendBlurHide(pinned || showImport || !!settingsTab || !!editingMeme);
  }, [pinned, showImport, settingsTab, editingMeme]);

  // Listen to backend events (focus search, global clipboard quick-capture)
  useEffect(() => {
    const unFocus = listen("focus-search", () => {
      window.setTimeout(() => {
        searchRef.current?.focus();
        searchRef.current?.select();
      }, 30);
    });
    const unClip = listen<ImportResult>("clipboard-imported", (e) => {
      const r = e.payload;
      if (r.imported > 0) {
        flashToast(`剪贴板快收成功：新增 ${r.imported} 张表情`);
        refreshMemes();
        refreshTags();
      } else if (r.duplicates > 0) {
        flashToast("剪贴板表情已存在于库中（已去重）");
      } else if (r.errors.length > 0) {
        flashToast(r.errors[0]);
      }
    });
    return () => {
      unFocus.then((f) => f());
      unClip.then((f) => f());
    };
  }, [flashToast, refreshMemes, refreshTags]);

  // Drag & drop files / folders directly onto the main window
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    getCurrentWebview()
      .onDragDropEvent(async (event) => {
        if (event.payload.type === "over") {
          setDragOver(true);
        } else if (event.payload.type === "leave") {
          setDragOver(false);
        } else if (event.payload.type === "drop") {
          setDragOver(false);
          const paths = event.payload.paths;
          if (paths.length > 0) {
            const res = await api.importPaths(paths, []);
            handleImportFinished(res);
          }
        }
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => {
      if (unlisten) unlisten();
    };
  });

  const handleImportFinished = (res: ImportResult) => {
    const parts: string[] = [];
    if (res.imported > 0) parts.push(`新增 ${res.imported} 张`);
    if (res.duplicates > 0) parts.push(`跳过重复 ${res.duplicates} 张`);
    if (res.skipped > 0) parts.push(`忽略非图片 ${res.skipped} 个`);
    flashToast(parts.length > 0 ? `导入完成：${parts.join("，")}` : "未导入新表情");
    setPage(1);
    refreshMemes();
    refreshTags();
  };

  const clearHoverPreview = useCallback(() => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    api.hidePreview();
  }, []);

  const handleCardEnter = (id: number) => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      api.showPreview(id);
    }, 200);
  };

  const handlePaste = useCallback(
    async (meme: MemeItem, keepOpen: boolean) => {
      clearHoverPreview();
      try {
        const res = await api.pasteMeme(meme.id, keepOpen || pinned);
        if (!res.pasted || keepOpen || pinned) {
          flashToast(res.message);
        }
        refreshMemes();
      } catch (e) {
        flashToast(`粘贴失败: ${String(e)}`);
      }
    },
    [clearHoverPreview, flashToast, pinned, refreshMemes],
  );

  const toggleTagFilter = useCallback((tagName: string) => {
    setPage(1);
    setSelectedTags((prev) =>
      prev.includes(tagName)
        ? prev.filter((t) => t !== tagName)
        : [...prev, tagName],
    );
  }, []);

  const selectHashTag = useCallback(
    (tagName: string) => {
      toggleTagFilter(tagName);
      setQuery((prev) => prev.replace(/(?:^|\s)#[^\s#]*$/, "").trimStart());
      setHashDismissedToken(null);
      setHashSuggestIdx(0);
      setPage(1);
      window.setTimeout(() => searchRef.current?.focus(), 0);
    },
    [toggleTagFilter],
  );

  // Reset active suggestion index when the # token changes
  useEffect(() => {
    setHashSuggestIdx(0);
  }, [hashToken]);

  // Clear preview whenever tag popover or # autocomplete opens
  useEffect(() => {
    if (showTagPopover || hashSuggestOpen) {
      clearHoverPreview();
    }
  }, [showTagPopover, hashSuggestOpen, clearHoverPreview]);

  // Scroll active # suggestion into view
  useEffect(() => {
    if (!hashSuggestOpen) return;
    const activeEl = hashListRef.current?.children[hashSuggestIdx] as
      | HTMLElement
      | undefined;
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [hashSuggestOpen, hashSuggestIdx]);

  // Dismiss # suggestion dropdown on outside click
  useEffect(() => {
    if (!hashSuggestOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(e.target as Node)
      ) {
        setHashDismissedToken(hashToken);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [hashSuggestOpen, hashToken]);

  // Keyboard navigation & pagination
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;

      if (showImport || settingsTab || editingMeme) {
        if (e.key === "Escape") {
          setShowImport(false);
          setSettingsTab(null);
          setEditingMeme(null);
        }
        return;
      }

      if (showTagPopover) {
        if (e.key === "Escape") {
          e.preventDefault();
          setShowTagPopover(false);
        }
        return;
      }

      if (hashSuggestOpen) {
        if (e.key === "Escape") {
          e.preventDefault();
          setHashDismissedToken(hashToken);
        }
        return;
      }

      if (e.key === "Escape") {
        clearHoverPreview();
        api.hideMainWindow();
        return;
      }

      const inSearch = document.activeElement === searchRef.current;
      if (e.key === "ArrowLeft" && (!inSearch || query === "")) {
        e.preventDefault();
        setPage((p) => Math.max(1, p - 1));
      } else if (e.key === "ArrowRight" && (!inSearch || query === "")) {
        e.preventDefault();
        setPage((p) => Math.min(data.totalPages, p + 1));
      } else if (e.key === "Enter" && data.items[focusedIdx]) {
        e.preventDefault();
        handlePaste(data.items[focusedIdx], e.shiftKey);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    showImport,
    settingsTab,
    showTagPopover,
    editingMeme,
    hashSuggestOpen,
    hashToken,
    query,
    data.items,
    data.totalPages,
    focusedIdx,
    clearHoverPreview,
    handlePaste,
  ]);

  const handleWheel = (e: React.WheelEvent) => {
    const now = Date.now();
    if (now - wheelLockRef.current < 180) return;
    if (Math.abs(e.deltaY) < 12) return;
    wheelLockRef.current = now;
    if (e.deltaY > 0 && page < data.totalPages) {
      setPage((p) => p + 1);
    } else if (e.deltaY < 0 && page > 1) {
      setPage((p) => p - 1);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!hashSuggestOpen) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (hashSuggestions.length > 0) {
        setHashSuggestIdx((i) => (i + 1) % hashSuggestions.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (hashSuggestions.length > 0) {
        setHashSuggestIdx(
          (i) => (i - 1 + hashSuggestions.length) % hashSuggestions.length,
        );
      }
    } else if (e.key === "Enter" || e.key === "Tab") {
      if (hashSuggestions[hashSuggestIdx]) {
        e.preventDefault();
        selectHashTag(hashSuggestions[hashSuggestIdx].name);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setHashDismissedToken(hashToken);
    }
  };

  const handleQuickClipboard = async () => {
    try {
      const res = await api.importFromClipboard([]);
      if (res.imported > 0 || res.duplicates > 0) {
        handleImportFinished(res);
      } else if (res.errors.length > 0) {
        flashToast(res.errors[0]);
      }
    } catch (e) {
      flashToast(`剪贴板导入失败: ${String(e)}`);
    }
  };

  return (
    <div className="app-shell">
      {/* Top draggable search bar */}
      <div className="topbar" data-tauri-drag-region>
        <div className="brand-drag" data-tauri-drag-region title="拖动窗口">
          <Sparkles size={14} />
          <span>MemeDock</span>
          {appVersion && (
            <button
              type="button"
              className="brand-version"
              title="关于 MemeDock"
              onClick={() => setSettingsTab("about")}
            >
              v{appVersion}
            </button>
          )}
        </div>

        <div className="search-wrap" ref={searchWrapRef}>
          <Search size={13} color="var(--text-muted)" />
          <input
            ref={searchRef}
            className="search-input"
            placeholder="搜索别名 / 拼音 / 输入 # 选标签..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHashDismissedToken(null);
              setPage(1);
            }}
            onKeyDown={handleSearchKeyDown}
          />
          {query && (
            <button
              className="icon-btn"
              style={{ width: 18, height: 18 }}
              onClick={() => {
                setQuery("");
                setHashDismissedToken(null);
                setPage(1);
              }}
            >
              <X size={12} />
            </button>
          )}

          {hashSuggestOpen && (
            <div className="hash-suggest" role="listbox" aria-label="标签补全">
              <div className="hash-suggest-header">
                <span>选择标签</span>
                <span className="hash-suggest-hint">↑↓ 切换 · Enter/Tab 选中 · Esc 关闭</span>
              </div>
              <div className="hash-suggest-list" ref={hashListRef}>
                {hashSuggestions.length > 0 ? (
                  hashSuggestions.map((t, idx) => {
                    const isSelected = selectedTags.includes(t.name);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="option"
                        aria-selected={idx === hashSuggestIdx}
                        className={`hash-suggest-item ${
                          idx === hashSuggestIdx ? "active" : ""
                        } ${isSelected ? "selected" : ""}`}
                        onMouseEnter={() => setHashSuggestIdx(idx)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectHashTag(t.name);
                        }}
                      >
                        <span className="hash-suggest-name">
                          #{t.name}
                          {isSelected && <Check size={11} className="hash-suggest-check" />}
                        </span>
                        <span className="hash-suggest-count">{t.count}</span>
                      </button>
                    );
                  })
                ) : (
                  <div className="hash-suggest-empty">没有匹配的标签</div>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          className="icon-btn"
          title={`剪贴板快收 (${settings.quickCaptureShortcut})`}
          onClick={handleQuickClipboard}
        >
          <ClipboardPaste size={15} />
        </button>
        <button
          className="icon-btn"
          title="导入表情包 (QQ扫描 / 文件 / 剪贴板)"
          onClick={() => setShowImport(true)}
        >
          <FolderPlus size={15} />
        </button>
        <button
          className={`icon-btn ${pinned ? "active" : ""}`}
          title={pinned ? "已固定窗口（点击取消）" : "固定窗口不自动隐藏"}
          onClick={() => setPinned((p) => !p)}
        >
          <Pin size={15} />
        </button>
        <button
          className="icon-btn"
          title="设置"
          onClick={() => setSettingsTab("general")}
        >
          <Settings size={15} />
        </button>
        <button
          className="icon-btn"
          title="隐藏到托盘 (Esc)"
          onClick={() => {
            clearHoverPreview();
            api.hideMainWindow();
          }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Sort & Multi-tag Filter Bar */}
      <TagFilterBar
        sort={sort}
        onSortChange={(nextSort) => {
          setSort(nextSort);
          setPage(1);
        }}
        tags={tags}
        selectedTags={selectedTags}
        onToggleTag={toggleTagFilter}
        onClearTags={() => {
          setSelectedTags([]);
          setPage(1);
        }}
        popoverOpen={showTagPopover}
        onPopoverOpenChange={setShowTagPopover}
      />

      {/* 5x4 Grid */}
      <div
        className="grid-area"
        onWheel={handleWheel}
        onMouseLeave={clearHoverPreview}
      >
        {data.items.length > 0 ? (
          <div className="meme-grid">
            {data.items.map((item, idx) => (
              <div
                key={item.id}
                className={`meme-card ${idx === focusedIdx ? "focused" : ""}`}
                onMouseEnter={() => {
                  setFocusedIdx(idx);
                  handleCardEnter(item.id);
                }}
                onMouseLeave={clearHoverPreview}
                onClick={(e) => handlePaste(item, e.shiftKey)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  clearHoverPreview();
                  setEditingMeme(item);
                }}
              >
                <img src={fileUrl(item.thumbPath)} alt={item.alias} />
                {item.isAnimated && <span className="gif-badge">GIF</span>}
                <button
                  className="card-edit-btn"
                  title="编辑别名和标签"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearHoverPreview();
                    setEditingMeme(item);
                  }}
                >
                  <Edit3 size={11} />
                </button>
                {item.alias && <div className="card-alias">{item.alias}</div>}
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Upload size={28} />
            <div>
              {query || selectedTags.length > 0
                ? "没有找到匹配的表情包"
                : "表情库还是空的，拖入图片或点击下方快速导入"}
            </div>
            <div className="empty-actions">
              <button
                className="btn btn-primary"
                onClick={() => setShowImport(true)}
              >
                <FolderPlus size={14} />
                扫描 QQ 表情 / 选择文件
              </button>
              <button
                className="btn btn-secondary"
                onClick={handleQuickClipboard}
              >
                <ClipboardPaste size={14} />
                从剪贴板导入
              </button>
            </div>
          </div>
        )}

        {dragOver && (
          <div className="drag-overlay">
            <Upload size={32} />
            <span>松开鼠标导入图片或文件夹</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="footer">
        <span>
          共 {data.total} 个 · 点击粘贴 · Shift+点击连续粘贴 · 右键编辑
        </span>
        <div className="pager">
          <button
            className="pager-btn"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={12} />
          </button>
          <span>
            {data.page} / {data.totalPages}
          </span>
          <button
            className="pager-btn"
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
          >
            <ChevronRight size={12} />
          </button>
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImported={handleImportFinished}
          quickCaptureShortcut={settings.quickCaptureShortcut}
        />
      )}

      {settingsTab && (
        <SettingsModal
          settings={settings}
          initialTab={settingsTab}
          onClose={() => setSettingsTab(null)}
          onSaved={(next) => {
            setSettings(next);
            applyTheme(next.theme);
            flashToast("设置已保存");
          }}
        />
      )}

      {editingMeme && (
        <EditMemeModal
          meme={editingMeme}
          onClose={() => setEditingMeme(null)}
          onUpdated={() => {
            flashToast("表情信息已更新");
            refreshMemes();
            refreshTags();
          }}
          onDeleted={() => {
            flashToast("表情已删除");
            refreshMemes();
            refreshTags();
          }}
        />
      )}
    </div>
  );
}

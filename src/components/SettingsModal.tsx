import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { open } from "@tauri-apps/plugin-shell";
import {
  ExternalLink,
  FolderOpen,
  Github,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { AppSettings, PlatformStatus } from "../types";

const REPO_URL = "https://github.com/flakedZZ/meme-dock";
const RELEASES_URL = `${REPO_URL}/releases`;
const ISSUES_URL = `${REPO_URL}/issues`;

interface Props {
  settings: AppSettings;
  initialTab?: "general" | "about";
  onClose: () => void;
  onSaved: (next: AppSettings) => void;
}

export function SettingsModal({
  settings,
  initialTab = "general",
  onClose,
  onSaved,
}: Props) {
  const [tab, setTab] = useState<"general" | "about">(initialTab);
  const [form, setForm] = useState<AppSettings>(settings);
  const [platform, setPlatform] = useState<PlatformStatus | null>(null);
  const [autostartOn, setAutostartOn] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState("");
  const [updateIsError, setUpdateIsError] = useState(false);

  const openExternal = async (url: string) => {
    try {
      await open(url);
    } catch (e) {
      setError(`打开链接失败: ${String(e)}`);
    }
  };

  useEffect(() => {
    api.getPlatformStatus().then(setPlatform);
    isEnabled()
      .then(setAutostartOn)
      .catch(() => {});
  }, []);

  const handleToggleAutostart = async (checked: boolean) => {
    try {
      if (checked) await enable();
      else await disable();
      setAutostartOn(checked);
    } catch (e) {
      setError(`开机自启设置失败: ${String(e)}`);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateMsg("正在检查更新...");
    setUpdateIsError(false);
    try {
      const res = await api.checkForUpdates();
      setUpdateMsg(res.message);
    } catch (e) {
      setUpdateMsg(String(e));
      setUpdateIsError(true);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      const saved = await api.saveSettings(form);
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{tab === "about" ? "关于 MemeDock" : "设置"}</span>
          <button className="icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${tab === "general" ? "active" : ""}`}
              onClick={() => setTab("general")}
            >
              常规设置
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === "about" ? "active" : ""}`}
              onClick={() => setTab("about")}
            >
              关于
            </button>
          </div>

          {tab === "general" ? (
            <>
              <div className="field">
                <label>全局召出快捷键（默认 Alt+E / Option+E）</label>
                <input
                  className="text-input"
                  value={form.toggleShortcut}
                  onChange={(e) =>
                    setForm({ ...form, toggleShortcut: e.target.value })
                  }
                />
              </div>

              <div className="field">
                <label>剪贴板快收全局快捷键（默认 Alt+Shift+E）</label>
                <input
                  className="text-input"
                  value={form.quickCaptureShortcut}
                  onChange={(e) =>
                    setForm({ ...form, quickCaptureShortcut: e.target.value })
                  }
                />
              </div>

              <div className="switch-row">
                <div>
                  <div>粘贴后自动回车发送</div>
                  <div className="switch-desc">
                    默认关闭（仅粘贴到 QQ 输入框）；开启后将自动按回车发送
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={form.autoSend}
                  onChange={(e) =>
                    setForm({ ...form, autoSend: e.target.checked })
                  }
                />
              </div>

              <div className="switch-row">
                <div>
                  <div>QQ 窗口边缘贴靠按钮</div>
                  <div className="switch-desc">
                    仅在 QQ 处于前台时低频追踪窗口右侧，显示快捷悬浮按钮
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={form.qqDockEnabled}
                  onChange={(e) =>
                    setForm({ ...form, qqDockEnabled: e.target.checked })
                  }
                />
              </div>

              <div className="switch-row">
                <div>
                  <div>开机自动启动</div>
                  <div className="switch-desc">后台托盘静默常驻，低内存占用</div>
                </div>
                <input
                  type="checkbox"
                  checked={autostartOn}
                  onChange={(e) => handleToggleAutostart(e.target.checked)}
                />
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <div className="field" style={{ flex: 1 }}>
                  <label>主题外观</label>
                  <select
                    className="text-input"
                    value={form.theme}
                    onChange={(e) =>
                      setForm({ ...form, theme: e.target.value })
                    }
                  >
                    <option value="system">跟随系统</option>
                    <option value="light">浅色模式</option>
                    <option value="dark">深色模式</option>
                  </select>
                </div>
                <div className="field" style={{ flex: 1 }}>
                  <label>粘贴延迟 (ms)</label>
                  <input
                    type="number"
                    className="text-input"
                    min={30}
                    max={1000}
                    value={form.pasteDelayMs}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        pasteDelayMs: Number(e.target.value) || 120,
                      })
                    }
                  />
                </div>
              </div>

              {platform?.os === "macos" && (
                <div
                  className="switch-row"
                  style={{
                    background: "var(--bg-subtle)",
                    padding: "8px 10px",
                    borderRadius: 8,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {platform.accessibilityGranted ? (
                      <ShieldCheck size={16} color="var(--success)" />
                    ) : (
                      <ShieldAlert size={16} color="var(--danger)" />
                    )}
                    <div>
                      <div>
                        macOS 辅助功能权限：
                        {platform.accessibilityGranted ? "已授权" : "未授权"}
                      </div>
                      <div className="switch-desc">
                        自动模拟 Cmd+V 粘贴到 QQ 需要授予辅助功能权限
                      </div>
                    </div>
                  </div>
                  {!platform.accessibilityGranted && (
                    <button
                      className="btn btn-primary"
                      onClick={() => api.openAccessibility()}
                    >
                      前往授权
                    </button>
                  )}
                </div>
              )}

              {platform && (
                <div className="switch-desc">数据目录：{platform.dataDir}</div>
              )}
            </>
          ) : (
            <div className="about-panel">
              <div className="about-hero">
                <div className="about-logo">
                  <Sparkles size={20} />
                </div>
                <div className="about-title-row">
                  <span className="about-name">MemeDock</span>
                  <span className="about-version-badge">
                    {platform ? `v${platform.appVersion}` : "..."}
                  </span>
                </div>
                <div className="about-desc">
                  轻量级跨平台 QQ 表情包管理工具 · Tauri v2 + Rust + React
                </div>
              </div>

              <div className="about-update-card">
                <div>
                  <div className="about-card-title">检查更新</div>
                  <div
                    className="switch-desc"
                    style={
                      updateIsError ? { color: "var(--danger)" } : undefined
                    }
                  >
                    {updateMsg || "启动时自动检查，也可手动检查新版本"}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={checkingUpdate}
                  onClick={handleCheckUpdate}
                >
                  <RefreshCw
                    size={13}
                    className={checkingUpdate ? "spin" : undefined}
                  />
                  {checkingUpdate ? "检查中..." : "检查更新"}
                </button>
              </div>

              <div className="about-links">
                <button
                  type="button"
                  className="about-link-row"
                  onClick={() => openExternal(REPO_URL)}
                >
                  <div className="about-link-left">
                    <Github size={15} />
                    <div>
                      <div>项目地址（GitHub）</div>
                      <div className="switch-desc">{REPO_URL}</div>
                    </div>
                  </div>
                  <ExternalLink size={13} color="var(--text-muted)" />
                </button>

                <button
                  type="button"
                  className="about-link-row"
                  onClick={() => openExternal(RELEASES_URL)}
                >
                  <div className="about-link-left">
                    <Tag size={15} />
                    <div>
                      <div>版本发布记录</div>
                      <div className="switch-desc">查看各版本更新日志与安装包</div>
                    </div>
                  </div>
                  <ExternalLink size={13} color="var(--text-muted)" />
                </button>

                <button
                  type="button"
                  className="about-link-row"
                  onClick={() => openExternal(ISSUES_URL)}
                >
                  <div className="about-link-left">
                    <MessageSquare size={15} />
                    <div>
                      <div>反馈建议 / Issues</div>
                      <div className="switch-desc">提交 Bug 或功能建议</div>
                    </div>
                  </div>
                  <ExternalLink size={13} color="var(--text-muted)" />
                </button>
              </div>

              {platform && (
                <div className="about-data-dir">
                  <FolderOpen size={13} />
                  <span title={platform.dataDir}>
                    数据目录：{platform.dataDir}
                  </span>
                </div>
              )}
            </div>
          )}

          {error && (
            <div style={{ color: "var(--danger)", fontSize: 12 }}>{error}</div>
          )}
        </div>

        <div className="modal-footer">
          {tab === "general" ? (
            <>
              <button className="btn btn-secondary" onClick={onClose}>
                取消
              </button>
              <button
                className="btn btn-primary"
                disabled={saving}
                onClick={handleSave}
              >
                保存设置
              </button>
            </>
          ) : (
            <button className="btn btn-secondary" onClick={onClose}>
              关闭
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

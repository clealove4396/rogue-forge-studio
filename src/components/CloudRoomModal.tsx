import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Cloud,
  CloudOff,
  Copy,
  Link2,
  Loader2,
  RefreshCw,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_CLOUD_API_BASE } from '../utils/cloudSync';
import { useI18n } from '../utils/i18n';
import { GlassButton, GlassPanel, IOS_SHEET } from './LiquidGlass';

export interface ActiveRoomSession {
  code: string;
  passcode: string;
  version: number;
  lastSeq?: number;
  updatedAt: number;
  autoSync: boolean;
  onlineCount?: number;
}

interface CloudRoomModalProps {
  open: boolean;
  session: ActiveRoomSession | null;
  syncing: boolean;
  syncError: string | null;
  onClose: () => void;
  onCreateRoom: (customCode: string, passcode: string) => Promise<void>;
  onJoinRoom: (code: string, passcode: string) => Promise<void>;
  onPullNow: () => Promise<void>;
  onPushNow: (force?: boolean) => Promise<void>;
  onToggleAutoSync: () => void;
  onLeaveRoom: () => void;
}

export const CloudRoomModal: React.FC<CloudRoomModalProps> = ({
  open,
  session,
  syncing,
  syncError,
  onClose,
  onCreateRoom,
  onJoinRoom,
  onPullNow,
  onPushNow,
  onToggleAutoSync,
  onLeaveRoom,
}) => {
  const { t } = useI18n();
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [customCode, setCustomCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [passcode, setPasscode] = useState('');
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const roomState: 'offline' | 'syncing' | 'conflict' | 'connected' = !session
    ? 'offline'
    : syncError
      ? 'conflict'
      : syncing
        ? 'syncing'
        : 'connected';

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(label);
      setTimeout(() => setCopiedMsg(null), 2000);
    } catch {
      // ignore
    }
  };

  const inviteUrl = session
    ? `${DEFAULT_CLOUD_API_BASE}/?room=${encodeURIComponent(session.code)}`
    : '';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-md"
          onClick={onClose}
        >
          <GlassPanel
            sheen={false}
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={IOS_SHEET}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[var(--cf-border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[var(--cf-accent-1)]" />
                <h3 className="text-sm font-bold">
                  {t('云端协作房间', 'Cloud Room Sync')}
                </h3>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-black/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {session ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-black/20 border border-[var(--cf-border)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs opacity-65">
                        {t('当前房间码', 'Room Code')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[var(--cf-accent-1)]/15 text-[var(--cf-accent-1)] font-medium">
                          <Users className="w-3 h-3" />
                          {t(
                            `${session.onlineCount ?? 1} 人在线`,
                            `${session.onlineCount ?? 1} online`
                          )}
                        </span>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                            roomState === 'conflict'
                              ? 'bg-rose-500/20 text-rose-400'
                              : roomState === 'syncing'
                                ? 'bg-amber-500/20 text-amber-400'
                                : 'bg-emerald-500/20 text-emerald-400'
                          }`}
                        >
                          {roomState === 'conflict'
                            ? t('同步冲突', 'Conflict')
                            : roomState === 'syncing'
                              ? t('同步中...', 'Syncing...')
                              : t(`已连接 · v${session.version}`, `Connected · v${session.version}`)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-2xl font-mono font-bold tracking-widest">
                        {session.code}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <GlassButton
                          size="xs"
                          onClick={() =>
                            copyText(session.code, t('房间码已复制', 'Code copied'))
                          }
                        >
                          <Copy className="w-3 h-3" />
                          {t('复制码', 'Copy')}
                        </GlassButton>
                        <GlassButton
                          size="xs"
                          variant="primary"
                          onClick={() =>
                            copyText(inviteUrl, t('邀请链接已复制', 'Invite link copied'))
                          }
                        >
                          <Link2 className="w-3 h-3" />
                          {t('邀请链接', 'Invite Link')}
                        </GlassButton>
                      </div>
                    </div>
                    {copiedMsg && (
                      <div className="text-[11px] text-emerald-400">{copiedMsg}</div>
                    )}
                    <div className="text-[11px] opacity-55">
                      {t(
                        `已启用在线编辑增量同步（op-log #${session.lastSeq ?? 0}）· 删除/编辑毫秒级队列合批同步`,
                        `Live incremental op-log sync enabled (#${session.lastSeq ?? 0}) · Instant edits & deletes`
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs px-1">
                    <span>
                      {t('自动双向同步与心跳', 'Auto two-way sync & presence')}
                    </span>
                    <button
                      onClick={onToggleAutoSync}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                        session.autoSync
                          ? 'liquid-active-chip'
                          : 'bg-black/15 border border-[var(--cf-border)] opacity-70'
                      }`}
                    >
                      {session.autoSync ? t('已开启', 'On') : t('已关闭', 'Off')}
                    </button>
                  </div>

                  {syncError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-400 space-y-1.5">
                      <div>{syncError}</div>
                      {syncError.includes('新版本') && (
                        <div className="flex gap-2">
                          <GlassButton size="xs" onClick={onPullNow}>
                            {t('拉取队友版本', 'Pull Latest')}
                          </GlassButton>
                          <GlassButton
                            size="xs"
                            variant="danger"
                            onClick={() => onPushNow(true)}
                          >
                            {t('强制覆盖云端', 'Force Push')}
                          </GlassButton>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <GlassButton
                        size="xs"
                        disabled={syncing}
                        onClick={onPullNow}
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
                        />
                        {t('拉取最新', 'Pull')}
                      </GlassButton>
                      <GlassButton
                        size="xs"
                        variant="primary"
                        disabled={syncing}
                        onClick={() => onPushNow(false)}
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        {t('立即上传', 'Push')}
                      </GlassButton>
                    </div>
                    <GlassButton size="xs" variant="danger" onClick={onLeaveRoom}>
                      <CloudOff className="w-3.5 h-3.5" />
                      {t('退出房间', 'Leave')}
                    </GlassButton>
                  </div>
                </div>
              ) : (
                <>
                  <div className="inline-flex p-1 rounded-full bg-black/20 border border-[var(--cf-border)] w-full">
                    <button
                      onClick={() => setTab('create')}
                      className={`flex-1 py-1.5 text-xs rounded-full cursor-pointer font-medium transition-colors ${
                        tab === 'create' ? 'liquid-active-chip' : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      创建房间
                    </button>
                    <button
                      onClick={() => setTab('join')}
                      className={`flex-1 py-1.5 text-xs rounded-full cursor-pointer font-medium transition-colors ${
                        tab === 'join' ? 'liquid-active-chip' : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      输入房间码加入
                    </button>
                  </div>

                  {tab === 'create' ? (
                    <div className="space-y-3">
                      <p className="text-xs opacity-70 leading-relaxed">
                        将当前本地项目上传到免费 Cloudflare 云端房间，把房间码发给队友即可一起编辑（本地离线保存照常生效）。
                      </p>
                      <div className="space-y-1">
                        <label className="text-[11px] opacity-65">
                          自定义房间码（留空自动生成 6 位码）
                        </label>
                        <input
                          value={customCode}
                          onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                          placeholder="例如：TEAM01（可选）"
                          className="liquid-input w-full px-3 py-2 text-xs font-mono rounded-xl uppercase"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] opacity-65">
                          访问密码（可选，留空任何人凭码可入）
                        </label>
                        <input
                          type="password"
                          value={passcode}
                          onChange={(e) => setPasscode(e.target.value)}
                          placeholder="可选密码"
                          className="liquid-input w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </div>
                      {syncError && (
                        <div className="text-xs text-rose-400">{syncError}</div>
                      )}
                      <GlassButton
                        variant="primary"
                        size="md"
                        className="w-full"
                        disabled={syncing}
                        onClick={() => onCreateRoom(customCode, passcode)}
                      >
                        {syncing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UploadCloud className="w-4 h-4" />
                        )}
                        {syncing ? '正在创建...' : '创建云端房间'}
                      </GlassButton>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs opacity-70 leading-relaxed">
                        输入队友分享的房间码，拉取云端项目并开启实时协作同步。
                      </p>
                      <div className="space-y-1">
                        <label className="text-[11px] opacity-65">房间码</label>
                        <input
                          value={joinCode}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                          placeholder="输入 6 位房间码..."
                          className="liquid-input w-full px-3 py-2 text-sm font-mono tracking-wider rounded-xl uppercase"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] opacity-65">
                          房间密码（若房主设置了密码）
                        </label>
                        <input
                          type="password"
                          value={passcode}
                          onChange={(e) => setPasscode(e.target.value)}
                          placeholder="无密码可留空"
                          className="liquid-input w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </div>
                      {syncError && (
                        <div className="text-xs text-rose-400">{syncError}</div>
                      )}
                      <GlassButton
                        variant="primary"
                        size="md"
                        className="w-full"
                        disabled={syncing || !joinCode.trim()}
                        onClick={() => onJoinRoom(joinCode, passcode)}
                      >
                        {syncing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Cloud className="w-4 h-4" />
                        )}
                        {syncing ? '正在拉取...' : '加入房间并同步'}
                      </GlassButton>
                    </div>
                  )}
                </>
              )}
            </div>
          </GlassPanel>
        </motion.div>
      )}
    </AnimatePresence>
  );
};


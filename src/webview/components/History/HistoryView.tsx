import React, { useEffect, useState } from 'react';
import type { RunRecord } from '../../../shared/types';
import type { SendMessage } from '../../hooks/useExtensionData';
import { Button, EmptyState, IconButton, StatusIcon, formatDuration, timeAgo } from '../ui';

interface HistoryViewProps {
    runs: Record<string, RunRecord>;
    history: RunRecord[];
    sendMessage: SendMessage;
}

/** Running items with Stop, then recent runs with status, duration and re-run. */
export const HistoryView: React.FC<HistoryViewProps> = ({ runs, history, sendMessage }) => {
    const [now, setNow] = useState(Date.now());
    const running = Object.values(runs).filter(r => r.status === 'running');
    useEffect(() => { const t = setInterval(() => setNow(Date.now()), running.length ? 1000 : 30_000); return () => clearInterval(t); }, [running.length]);

    const rerun = (r: RunRecord) => r.kind === 'flow' ? sendMessage('runFlow', { id: r.id }) : sendMessage('runCommand', { id: r.id });

    if (!running.length && !history.length) {
        return <div className="tf-view"><div className="tf-scroll"><EmptyState icon="history" title="No runs yet">Commands and flows you run appear here with their status and duration.</EmptyState></div></div>;
    }

    return (
        <div className="tf-view">
            <div className="tf-toolbar tf-toolbar--history">
                <span className="tf-toolbar__title">{history.length} recent run{history.length === 1 ? '' : 's'}</span>
                <Button variant="ghost" icon="clear-all" onClick={() => sendMessage('clearHistory')} disabled={!history.length}>Clear</Button>
            </div>
            <div className="tf-scroll">
                {running.length > 0 && (
                    <div className="tf-history-group">
                        <div className="tf-subgroup__title">Running</div>
                        {running.map(r => (
                            <div key={r.key} className="tf-row tf-row--history is-running">
                                <div className="tf-row__main">
                                    <StatusIcon status="running" />
                                    <div className="tf-row__body">
                                        <div className="tf-row__title"><span className="tf-row__name">{r.title}</span></div>
                                        <div className="tf-row__desc">{r.kind === 'flow' ? 'Flow' : 'Command'} · {formatDuration(now - r.startedAt)}</div>
                                    </div>
                                    <div className="tf-row__actions"><IconButton icon="debug-stop" label="Stop" variant="danger" onClick={() => sendMessage('cancelRun', { key: r.key })} /></div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
                {history.length > 0 && (
                    <div className="tf-history-group" role="list">
                        <div className="tf-subgroup__title">Recent</div>
                        {history.map((r, i) => (
                            <div key={`${r.key}-${r.startedAt}-${i}`} role="listitem" tabIndex={0} className="tf-row tf-row--history"
                                onKeyDown={e => { if (e.key === 'Enter') rerun(r); }}>
                                <div className="tf-row__main">
                                    <StatusIcon status={r.status} exitCode={r.exitCode} />
                                    <div className="tf-row__body">
                                        <div className="tf-row__title"><span className="tf-row__name">{r.title}</span>{r.kind === 'flow' && <span className="tf-tag">flow</span>}</div>
                                        <div className="tf-row__desc">
                                            {timeAgo(r.startedAt, now)}{r.durationMs !== undefined && ` · ${formatDuration(r.durationMs)}`}
                                            {r.status === 'failed' && r.exitCode !== undefined && <span className="tf-text-error"> · exit {r.exitCode}</span>}
                                            {r.status === 'cancelled' && ' · cancelled'}
                                        </div>
                                    </div>
                                    <div className="tf-row__actions"><IconButton icon="debug-rerun" label="Run again" variant="run" onClick={() => rerun(r)} /></div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

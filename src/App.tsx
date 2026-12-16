import { useCallback, useEffect, useRef, useState } from 'react';
import type { Agent, Snapshot } from '../shared/protocol';
import { statusColors } from '../shared/protocol';
import { createOffice } from './office';
import { demoSnapshot } from './demo';
import type { OfficeProjection } from './officeCamera';

const empty: Snapshot = { type: 'snapshot', agents: [], now: Date.now(), startedAt: 0 };
function workspaceKey(agent: Agent) {
  return JSON.stringify([agent.harness, agent.workspaceId]);
}
function elapsed(at: number) {
  const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000));
  return seconds < 60 ? `${seconds}s ago` : seconds < 3600 ? `${Math.floor(seconds / 60)}m ago` : `${Math.floor(seconds / 3600)}h ago`;
}
function Status({ agent }: { agent: Agent }) {
  return <span className="status" style={{ color: statusColors[agent.status] }}><i style={{ background: statusColors[agent.status] }} />{agent.status}</span>;
}
export default function App() {
  const [mode, setMode] = useState<'live' | 'demo'>('live');
  const [live, setLive] = useState<Snapshot>(empty);
  const [demo, setDemo] = useState(() => demoSnapshot(0));
  const [connection, setConnection] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [selected, setSelected] = useState<string>();
  const [project, setProject] = useState('all');
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [setup, setSetup] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [projection, setProjection] = useState<OfficeProjection>('perspective');
  const [animations, setAnimations] = useState(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [renderError, setRenderError] = useState<string>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const office = useRef<ReturnType<typeof createOffice>>(undefined);
  const pick = useCallback((id: string) => { setSelected(id); setImmersive(false); }, []);
  const snapshot = mode === 'live' ? live : demo;
  const allAgents = snapshot.agents;
  const projects = [...new Map(allAgents.map(agent => [workspaceKey(agent), agent])).entries()];
  const filtered = allAgents.filter(agent => (project === 'all' || workspaceKey(agent) === project)
    && (!attentionOnly || agent.status === 'attention' || agent.status === 'error'));
  const agent = allAgents.find(item => item.id === selected);
  const attentionCount = allAgents.filter(item => item.status === 'attention' || item.status === 'error').length;
  const working = allAgents.filter(item => item.status === 'working').length;
  const liveOffline = mode === 'live' && connection !== 'connected';

  useEffect(() => {
    let disposed = false;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout>;
    let retryMs = 1000;
    function connect() {
      if (disposed) return;
      setConnection('connecting');
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      socket.onopen = () => { retryMs = 1000; setConnection('connected'); };
      socket.onmessage = event => {
        try {
          const data: Snapshot = JSON.parse(event.data);
          if (data.type !== 'snapshot' || !Array.isArray(data.agents)) throw new Error('Invalid bridge snapshot');
          setLive(data);
        } catch { setConnection('disconnected'); socket?.close(1002, 'Invalid snapshot'); }
      };
      socket.onclose = () => {
        if (disposed) return;
        setConnection('disconnected');
        retry = setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, 15_000);
      };
      socket.onerror = () => socket?.close();
    }
    connect();
    return () => { disposed = true; clearTimeout(retry); socket?.close(); };
  }, []);
  useEffect(() => {
    if (mode !== 'demo') return;
    let tick = 0;
    setDemo(demoSnapshot(tick));
    const interval = setInterval(() => setDemo(demoSnapshot(++tick)), 5000);
    return () => clearInterval(interval);
  }, [mode]);
  useEffect(() => {
    if (!canvas.current) return;
    try { office.current = createOffice(canvas.current, pick); }
    catch { setRenderError('WebGL could not start. Enable hardware acceleration or try another browser. The agent list still works.'); }
    return () => office.current?.dispose();
  }, [pick]);
  useEffect(() => { office.current?.update(filtered); }, [filtered]);
  useEffect(() => { office.current?.select(selected); }, [selected]);
  useEffect(() => { office.current?.setAnimations(animations); }, [animations]);
  useEffect(() => { office.current?.setProjection(projection); }, [projection]);
  function switchMode(next: 'live' | 'demo') {
    setMode(next); setSelected(undefined); setProject('all'); setAttentionOnly(false);
  }
  return <div className="app">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">O</span><div><h1>Agent <b>Office</b></h1><span>BABYLON.JS / LOCAL FIRST</span></div></div>
      <div className="mode-switch" aria-label="Data source">
        <button aria-pressed={mode === 'live'} className={mode === 'live' ? 'active' : ''} onClick={() => switchMode('live')}>Live agents</button>
        <button aria-pressed={mode === 'demo'} className={mode === 'demo' ? 'active' : ''} onClick={() => switchMode('demo')}>Demo office</button>
      </div>
      <div className="top-actions"><span className={`connection ${connection === 'connected' ? 'connected' : ''}`}>{mode === 'demo' ? 'Simulated data' : `Bridge ${connection}`}</span><button className="secondary" onClick={() => { setSetup(!setup); setImmersive(false); }}>Integration guide</button></div>
    </header>
    {mode === 'demo' && <div className="demo-banner">DEMO MODE - SIMULATED AGENTS & ACTIVITY. No CLI sessions or model calls.</div>}
    {liveOffline && <div className="offline-banner">Bridge {connection}. Agent data is a last-known snapshot, not current status. Reconnecting automatically.</div>}
    <div className={`workspace ${setup || agent ? 'details-open' : ''} ${immersive ? 'immersive' : ''}`}>
      <aside className="roster">
        <div className="section-heading"><span>THE TEAM</span><span className="count">{allAgents.length}</span></div>
        <div className="stats"><div><strong>{working}</strong><span>working</span></div><button onClick={() => setAttentionOnly(!attentionOnly)} className={attentionOnly ? 'selected' : ''} aria-pressed={attentionOnly}><strong>{attentionCount}</strong><span>attention / errors</span></button></div>
        <label className="filter">Project / workspace<select value={project} onChange={event => setProject(event.target.value)}><option value="all">All projects</option>{projects.map(([key, item]) => <option key={key} value={key}>{item.project} / {item.harness}{projects.some(([otherKey, other]) => otherKey !== key && other.project === item.project && other.harness === item.harness) ? ` / ${item.workspaceId}` : ''}</option>)}</select></label>
        <div className="agent-list">
          {filtered.map(item => <button key={item.id} className={`agent-card ${selected === item.id ? 'selected' : ''}`} onClick={() => { setSelected(item.id); office.current?.focus(item.id); }}>
            <div className="avatar-icon" style={{ color: statusColors[item.status] }}>{item.agentId ? 'S' : 'A'}</div>
            <div className="agent-card-info"><strong>{item.name}</strong><span>{item.project} / {item.harness}</span><Status agent={item} /></div>
            <span className="short-id">{item.sessionId.slice(0, 5)}</span>
          </button>)}
          {filtered.length === 0 && <div className="empty-list">{allAgents.length ? 'No agents match this filter.' : 'No agent events yet.'}</div>}
        </div>
        <div className="roster-note"><strong>Observe, don&apos;t interrupt.</strong><p>Desks reflect adapter observations, not process polling. Answer questions and approve work in the source harness.</p></div>
      </aside>
      <main className="viewport">
        <canvas ref={canvas} aria-label="Interactive Babylon.js 3D office. Select agents using the accessible team list." tabIndex={0} />
        <div className="scene-title"><span>{mode === 'demo' ? 'SIMULATED WORKSPACE' : 'MULTI-HARNESS WORKSPACE'}</span><h2>The studio.</h2></div>
        <div className="scene-controls"><button className="secondary" onClick={() => setImmersive(!immersive)} aria-pressed={immersive}>{immersive ? 'Show panels' : 'Expand office'}</button><button className="secondary" onClick={() => setProjection(projection === 'perspective' ? 'isometric' : 'perspective')} aria-label={`Projection: ${projection}. Switch to ${projection === 'perspective' ? 'isometric' : 'perspective'}`}>{projection === 'perspective' ? 'Perspective' : 'Isometric'}</button><button className="secondary" onClick={() => office.current?.reset()}>Reset view</button><button className="secondary" onClick={() => setAnimations(!animations)} aria-pressed={animations}>{animations ? 'Motion on' : 'Motion off'}</button></div>
        {renderError && <div className="welcome error-panel" role="alert">{renderError}</div>}
        {!renderError && mode === 'live' && allAgents.length === 0 && !setup && <div className="welcome">
          <span className="eyebrow">YOUR DESK IS READY</span><h3>Bring your agents in.</h3><p>Connect Copilot CLI hooks or a normalized event adapter. Any project, no Git repository required. Nothing runs from this office.</p>
          <div className="welcome-actions"><button className="primary" onClick={() => setSetup(true)}>Set up monitoring</button><button className="secondary" onClick={() => switchMode('demo')}>Explore the demo</button></div>
        </div>}
        <div className="scene-footer"><span>Drag to rotate 360° / scroll to zoom</span><span>Select an agent, then Focus desk for a close-up</span></div>
      </main>
      <aside className="details">
        <div className="section-heading"><span>{setup ? 'INTEGRATION' : 'AGENT DETAILS'}</span>{setup && <button className="text-button" onClick={() => setSetup(false)}>Close</button>}</div>
        {setup ? <div className="setup">
          <h2>Real agents.<br />Local events.</h2><p>In the app directory:</p>
          <pre>npm.cmd install{'\n'}npm.cmd run build{'\n'}npm.cmd start</pre>
          <h3>GitHub Copilot CLI</h3><pre>npm.cmd run hooks:install -- --scope user</pre>
          <p>This adds one personal hook file without changing other hooks. Restart Copilot CLI, then submit your own prompt to trigger events.</p>
          <h3>Only one repository</h3><pre>npm.cmd run hooks:install -- --scope project --project &quot;C:\path\to\repo&quot;</pre>
          <p>Use a trusted Git repository. Requires a CLI version supporting <code>exec</code> command hooks and camelCase session IDs.</p>
          <h3>Other harnesses / non-code projects</h3><pre>Get-Content -Raw .\event.json | npm.cmd run events:send</pre>
          <p>Translate documented harness events into the version 1 contract in README.md. Supply stable harness, workspace and session IDs. No automatic discovery or built-in adapters for other harnesses are claimed.</p>
          <div className="notice"><strong>Private by default</strong><p>The Copilot adapter strips content before sending to loopback. Custom adapters must whitelist metadata too. Never send prompts, files, outputs, credentials or sensitive labels.</p></div>
          <p>Full instructions and removal commands are in README.md. Managed policies or sandbox restrictions can prevent hook execution.</p>
        </div> : agent ? <div className="agent-detail">
          <div className="detail-avatar" style={{ color: statusColors[agent.status] }}>{agent.agentId ? 'S' : 'A'}</div>
          <h2>{agent.name}</h2><Status agent={agent} />
          <p className="detail-project">{agent.project}</p>
          {liveOffline && <div className="notice warning">Connection lost. All values below are last known.</div>}
          {agent.stale && <div className="notice warning">No adapter observation for over 5 minutes. Last observed: {agent.observedStatus}. Silence is not failure.</div>}
          {agent.attention && <div className="notice warning">{agent.attention}{agent.stale && ' (last known)'}</div>}
          <dl><dt>Harness</dt><dd>{agent.harness}</dd><dt>Workspace ID</dt><dd>{agent.workspaceId}</dd><dt>Session</dt><dd>{agent.sessionId}</dd>{agent.agentId && <><dt>Subagent</dt><dd>{agent.agentId}</dd></>}{agent.parentAgentId && <><dt>Parent agent</dt><dd>{agent.parentAgentId}</dd></>}<dt>Last observation</dt><dd>{elapsed(agent.lastSeen)}</dd><dt>Last tool</dt><dd>{agent.tool ?? 'Not exposed / none observed'}</dd><dt>Task title & progress</dt><dd>Not collected by this protocol</dd></dl>
          <button className="secondary full-width" onClick={() => office.current?.focus(agent.id)}>Focus desk</button>
          <h3 className="activity-heading">Recent observations <span>{agent.activity.length}</span></h3>
          <ol className="timeline">{agent.activity.map(item => <li key={item.id}><time dateTime={new Date(item.at).toISOString()}>{new Date(item.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time><p>{item.summary}</p></li>)}</ol>
        </div> : <div className="detail-empty"><span className="empty-orbit">◎</span><h2>Meet your team.</h2><p>Select an avatar or a team member to see status, tools and recent observations.</p><div className="notice"><strong>Honest signals</strong><p>A response ending means idle, not task success. An attention signal means check the source harness, not a pending approval guaranteed to remain open.</p></div></div>}
      </aside>
    </div>
    <footer className="app-footer"><span><i />LOCAL ONLY</span><span>READ-ONLY MONITORING</span><span>ZERO MODEL CALLS</span><span className="footer-right">Normalized events + Babylon.js</span></footer>
  </div>;
}

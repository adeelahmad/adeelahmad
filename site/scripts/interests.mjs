// Turn GitHub stars into interests: how many repositories I starred each year, sorted into themes.
// Only totals and the names of a few well-known public repositories are kept; nothing else from the stars is saved.

// Theme order is the row order on the page. Each theme matches GitHub topics exactly, and words in a repo's name or description.
export const THEMES = [
  ['Agents and coding assistants', ['agent', 'agents', 'ai-agent', 'ai-agents', 'agentic', 'agentic-ai', 'autonomous-agents', 'agent-framework', 'mcp', 'model-context-protocol', 'claude-code', 'codex', 'cursor', 'autogpt', 'langchain', 'langgraph', 'function-calling', 'agent-skills', 'claude-skills', 'copilot', 'code-generation', 'multi-agent', 'tool-use', 'computer-use']],
  ['Language models', ['llm', 'llms', 'large-language-models', 'language-model', 'gpt', 'gpt-3', 'gpt-4', 'gpt4', 'chatgpt', 'openai', 'claude', 'anthropic', 'gemini', 'llama', 'llama3', 'llamacpp', 'ollama', 'mlx', 'rag', 'retrieval-augmented-generation', 'embeddings', 'prompt', 'prompt-engineering', 'fine-tuning', 'lora', 'rlhf', 'llm-inference', 'inference', 'transformer', 'transformers', 'huggingface', 'bert', 'chatbot', 'generative-ai', 'genai', 'llmops', 'vision-language', 'multimodal', 'foundation-models']],
  ['Machine learning and data', ['machine-learning', 'deep-learning', 'ml', 'pytorch', 'tensorflow', 'neural-network', 'computer-vision', 'object-detection', 'data-science', 'dataset', 'datasets', 'time-series', 'reinforcement-learning', 'nlp', 'natural-language-processing', 'classification', 'mlops', 'data-analysis', 'data-visualization', 'jupyter', 'pandas']],
  ['Speech, audio and video', ['speech', 'speech-to-text', 'speech-recognition', 'text-to-speech', 'tts', 'asr', 'whisper', 'audio', 'audio-processing', 'speaker-diarization', 'speech-synthesis', 'video', 'video-processing', 'ffmpeg', 'webcam', 'v4l2', 'webrtc', 'youtube', 'streaming', 'media', 'emby', 'plex', 'jellyfin', 'subtitles']],
  ['Search, notes and documents', ['search', 'search-engine', 'semantic-search', 'vector-search', 'vector-database', 'information-retrieval', 'knowledge-graph', 'knowledge-base', 'notes', 'note-taking', 'obsidian', 'markdown', 'pdf', 'ocr', 'documentation', 'solr', 'elasticsearch', 'crawler', 'scraper', 'web-scraping', 'metadata']],
  ['Security and privacy', ['security', 'cybersecurity', 'security-tools', 'osint', 'pentesting', 'penetration-testing', 'hacking', 'reverse-engineering', 'mitm', 'bugbounty', 'cryptography', 'privacy', 'ios-security', 'exploit', 'vulnerability', 'malware', 'forensics', 'red-team', 'ctf']],
  ['Networks and proxies', ['network', 'networking', 'proxy', 'reverse-proxy', 'http-proxy', 'vpn', 'tunnel', 'dns', 'firewall', 'mikrotik', 'openwrt', 'wireguard', 'caddy', 'api-gateway', 'socks5', 'tailscale', 'router']],
  ['Cloud and infrastructure', ['aws', 'aws-lambda', 'serverless', 'cdk', 'bedrock', 's3', 'cloud', 'cloud-native', 'kubernetes', 'k8s', 'docker', 'docker-compose', 'containers', 'devops', 'terraform', 'monitoring', 'observability', 'distributed-systems', 'orchestration', 'microservices', 'azure', 'gcp']],
  ['Servers, storage and virtual machines', ['kvm', 'qemu', 'hypervisor', 'cloud-hypervisor', 'virtualization', 'proxmox', 'homelab', 'self-hosted', 'zfs', 'storage', 'filesystem', 'backup', 'sandbox', 'emulator', 'firecracker', 'nas', 'rclone', 'juicefs', 'linux']],
  ['Apple and devices', ['macos', 'osx', 'mac', 'ios', 'ipados', 'swift', 'swiftui', 'apple', 'apple-silicon', 'android', 'raspberry-pi', 'esp32', 'arduino', 'iot', 'pikvm', 'hardware', 'embedded']],
  ['Developer tools', ['cli', 'command-line', 'terminal', 'shell', 'bash', 'zsh', 'git', 'github', 'testing', 'parser', 'ast', 'code-analysis', 'developer-tools', 'devtools', 'editor', 'neovim', 'vim', 'vscode', 'debugger', 'compiler', 'wasm', 'webassembly', 'tui']],
  ['Web and apps', ['react', 'nextjs', 'vue', 'svelte', 'frontend', 'css', 'tailwindcss', 'electron', 'tauri', 'chrome-extension', 'browser', 'browser-extension', 'fastapi', 'api', 'graphql', 'openapi', 'rails', 'django', 'flask', 'nodejs', 'ui', 'dashboard', 'gui', 'pwa']],
  ['Databases', ['database', 'databases', 'postgresql', 'postgres', 'sqlite', 'sql', 'mysql', 'redis', 'graph-database', 'data-engineering', 'etl', 'duckdb', 'clickhouse', 'kafka']]
];

// A word in a name or description counts for a theme when it is one of these. Topics use the lists above.
const WORDS = new Map();
THEMES.forEach(([, words], i) => words.forEach(w => { if (!WORDS.has(w)) WORDS.set(w, new Set()); WORDS.get(w).add(i); }));

export function themesOf(repo) {
  const found = new Set();
  for (const t of repo.topics || []) for (const i of WORDS.get(t) || []) found.add(i);
  const text = ((repo.name || '').split('/').pop() + ' ' + (repo.description || '')).toLowerCase();
  for (const w of text.split(/[^a-z0-9+#.-]+/).map(w => w.replace(/^[.-]+|[.-]+$/g, ''))) for (const i of WORDS.get(w) || []) found.add(i);
  return [...found].sort((a, b) => a - b);
}

// stars: [{name, url, starredAt, stars, language, topics, description}]. Returns the saved model for data/interests.json.
export function summarize(stars, asOf, examplesPerYear = 4) {
  const years = new Map();
  const seen = new Set();
  for (const s of stars) {
    if (!s || !s.name || seen.has(s.name) || !/^\d{4}-/.test(s.starredAt || '')) continue;
    seen.add(s.name);
    const y = new Date(s.starredAt).getUTCFullYear();
    if (!years.has(y)) years.set(y, { year: y, total: 0, themes: THEMES.map(() => 0), languages: {}, picks: [] });
    const Y = years.get(y);
    Y.total++;
    const th = themesOf(s);
    th.forEach(i => Y.themes[i]++);
    if (s.language) Y.languages[s.language] = (Y.languages[s.language] || 0) + 1;
    // Examples: widely used public repositories only, so a small or private one is never named.
    if (th.length && (s.stars || 0) >= 500 && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(s.url || '')) Y.picks.push({ name: s.name, url: s.url, stars: s.stars, theme: th[0] });
  }
  const out = [...years.values()].sort((a, b) => a.year - b.year).map(Y => {
    const picks = [], usedThemes = new Set();
    // One example per theme, from the year's biggest themes first.
    const order = Y.themes.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    for (const t of order) {
      if (picks.length >= examplesPerYear) break;
      const p = Y.picks.filter(p => p.theme === t).sort((a, b) => b.stars - a.stars)[0];
      if (p && !usedThemes.has(t)) { usedThemes.add(t); picks.push({ name: p.name, url: p.url, theme: THEMES[t][0] }); }
    }
    const languages = Object.entries(Y.languages).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([name, n]) => ({ name, n }));
    return { year: Y.year, total: Y.total, themes: Y.themes, languages, examples: picks };
  });
  return { asOf, themes: THEMES.map(t => t[0]), total: seen.size, years: out };
}

// Years with fewer than minPerColumn stars are grouped with their neighbours, so the heatmap isn't mostly empty.
export function columns(model, minPerColumn = 100) {
  const cols = [];
  let acc = null;
  const add = (c, Y) => { c.to = Y.year; c.total += Y.total; Y.themes.forEach((n, i) => { c.themes[i] += n; }); return c; };
  const fresh = Y => ({ from: Y.year, to: Y.year, total: 0, themes: model.themes.map(() => 0) });
  for (const Y of model.years) {
    if (Y.total >= minPerColumn) { if (acc) cols.push(acc); acc = null; cols.push(add(fresh(Y), Y)); }
    else acc = add(acc || fresh(Y), Y);
  }
  if (acc) { if (cols.length && acc.total < minPerColumn) add(cols[cols.length - 1], { year: acc.to, total: acc.total, themes: acc.themes }); else cols.push(acc); }
  return cols.map(c => Object.assign(c, { label: c.from === c.to ? String(c.from) : c.from + '\u2013' + String(c.to).slice(2) }));
}

// One star from GitHub's GraphQL starredRepositories edge: {starredAt?, cursor?, node:{nameWithOwner,url,description,primaryLanguage,stargazers|stargazerCount,repositoryTopics}}.
// Older exports have no starredAt; the edge cursor carries the same time.
export function fromEdge(edge) {
  const n = edge.node || {};
  let at = edge.starredAt;
  if (!at && edge.cursor) { const m = /\d{4}-\d\d-\d\dT[\d:]+(?:Z|[+-]\d\d:\d\d)/.exec(Buffer.from(edge.cursor, 'base64').toString('latin1')); if (m) at = new Date(m[0]).toISOString(); }
  return {
    name: n.nameWithOwner, url: n.url, starredAt: at, description: n.description || '',
    stars: n.stargazerCount ?? n.stargazers?.totalCount ?? 0,
    language: n.primaryLanguage?.name || '',
    topics: (n.repositoryTopics?.edges || n.repositoryTopics?.nodes || []).map(t => (t.node || t).topic?.name).filter(Boolean)
  };
}

// 0 (none) to 5 (the year this theme took its biggest share of my stars). Each row is scaled to its own peak,
// so a small theme still shows when it rose and fell.
export function levels(cols, themeCount) {
  const share = cols.map(c => c.themes.slice(0, themeCount).map(n => c.total ? n / c.total : 0));
  const peak = share[0] ? share[0].map((_, t) => Math.max(...share.map(r => r[t]))) : [];
  return share.map(row => row.map((s, t) => s === 0 ? 0 : Math.min(5, Math.max(1, Math.ceil(s / peak[t] * 5)))));
}

// Finer topics for the interests page: each starred repository goes in the ONE topic it matches best,
// from its GitHub topics, name and description. Topics are grouped into subjects for the filter buttons.
export const FAMILIES = ['AI agents', 'Models', 'Data', 'Audio and video', 'Networks and security', 'Systems', 'Software', 'Learning and apps'];

// [topic, subject index, words]. A GitHub topic that equals a word counts twice; a word in the name or description once.
export const TOPICS = [
  ['Coding agents', 0, ['claude-code', 'codex', 'cursor', 'copilot', 'coding-agent', 'coding-assistant', 'code-generation', 'aider', 'opencode', 'spec-driven', 'vibe-coding']],
  ['Skills and MCP', 0, ['mcp', 'mcp-server', 'model-context-protocol', 'agent-skills', 'claude-skills', 'skills', 'fastmcp']],
  ['Agent frameworks', 0, ['agent', 'agents', 'ai-agent', 'ai-agents', 'agentic', 'agentic-ai', 'autonomous-agents', 'agent-framework', 'multi-agent', 'langchain', 'langgraph', 'crewai', 'autogen', 'autogpt', 'browser-use', 'workflow-automation']],
  ['Chat assistants', 0, ['chatgpt', 'chatbot', 'chat', 'assistant', 'chat-ui', 'open-webui', 'gpt-4', 'gpt4', 'gpt-3', 'openai-api']],
  ['Language models', 1, ['llm', 'llms', 'large-language-models', 'language-model', 'gpt', 'transformer', 'transformers', 'llama', 'llama3', 'mistral', 'deepseek', 'qwen', 'pretraining', 'foundation-models', 'nanogpt']],
  ['Fine-tuning', 1, ['fine-tuning', 'finetuning', 'lora', 'qlora', 'peft', 'rlhf', 'dpo', 'sft', 'grpo', 'reinforcement-learning', 'distillation', 'alignment']],
  ['Local models', 1, ['ollama', 'llamacpp', 'llama-cpp', 'gguf', 'ggml', 'mlx', 'apple-silicon', 'quantization', 'local-llm', 'inference', 'llm-inference', 'vllm', 'onnx']],
  ['Machine learning', 1, ['machine-learning', 'deep-learning', 'ml', 'pytorch', 'tensorflow', 'jax', 'neural-network', 'neural-networks', 'mlops', 'automl', 'jupyter', 'data-science']],
  ['Vision and images', 1, ['computer-vision', 'object-detection', 'yolo', 'image', 'images', 'segmentation', 'stable-diffusion', 'diffusion', 'image-generation', 'clip', 'vision-language', 'multimodal']],
  ['Text and NLP', 1, ['nlp', 'natural-language-processing', 'tokenizer', 'spacy', 'text-classification', 'sentiment-analysis', 'ner', 'translation']],
  ['Databases', 2, ['database', 'databases', 'postgresql', 'postgres', 'sqlite', 'sql', 'mysql', 'redis', 'key-value', 'duckdb', 'clickhouse', 'graph-database', 'vector-database', 'orm']],
  ['Data engineering', 2, ['data-engineering', 'etl', 'kafka', 'pipeline', 'pandas', 'dataframe', 'spark', 'airflow', 'streaming', 'data-pipeline', 'analytics', 'visualization', 'data-visualization']],
  ['Search engines', 2, ['search', 'search-engine', 'full-text-search', 'semantic-search', 'vector-search', 'information-retrieval', 'elasticsearch', 'meilisearch', 'solr', 'crawler', 'scraper', 'web-scraping']],
  ['Knowledge graphs', 2, ['knowledge-graph', 'knowledge-base', 'graphrag', 'rag', 'retrieval-augmented-generation', 'embeddings', 'memory', 'notes', 'note-taking', 'obsidian', 'logseq', 'pkm', 'zettelkasten', 'second-brain']],
  ['Documents and OCR', 2, ['pdf', 'ocr', 'document', 'documents', 'markdown', 'docx', 'document-parsing', 'paperless']],
  ['Speech and voice', 3, ['speech', 'speech-to-text', 'speech-recognition', 'text-to-speech', 'tts', 'asr', 'whisper', 'voice', 'speaker-diarization', 'transcription', 'speech-synthesis']],
  ['Audio and music', 3, ['audio', 'music', 'audio-processing', 'sound', 'midi', 'podcast']],
  ['Video and cameras', 3, ['video', 'ffmpeg', 'webcam', 'camera', 'cameras', 'v4l2', 'webrtc', 'youtube', 'streaming-video', 'nvr', 'emby', 'plex', 'jellyfin', 'media-server', 'subtitles', 'animation']],
  ['Proxies and tunnels', 4, ['proxy', 'reverse-proxy', 'http-proxy', 'socks5', 'vpn', 'tunnel', 'wireguard', 'tailscale', 'mitm', 'mitmproxy', 'api-gateway', 'caddy', 'nginx', 'traefik']],
  ['Network protocols', 4, ['network', 'networking', 'dns', 'dhcp', 'firewall', 'mikrotik', 'openwrt', 'router', 'routeros', 'packet', 'pcap', 'tcp', 'udp', 'bgp', 'network-monitoring', 'zeek', 'ebpf']],
  ['Security testing', 4, ['security', 'cybersecurity', 'security-tools', 'pentesting', 'penetration-testing', 'hacking', 'osint', 'bugbounty', 'red-team', 'exploit', 'vulnerability', 'scanner', 'ctf', 'recon']],
  ['Privacy and defence', 4, ['privacy', 'secrets', 'authentication', 'auth', 'oauth', 'sso', 'identity', 'encryption', 'cryptography', 'password-manager', 'compliance', 'siem']],
  ['Reverse engineering', 4, ['reverse-engineering', 'decompiler', 'disassembler', 'ghidra', 'frida', 'binary-analysis', 'forensics', 'malware', 'ios-security']],
  ['Cloud and serverless', 5, ['aws', 'aws-lambda', 'serverless', 'cdk', 'bedrock', 's3', 'cloud', 'cloud-native', 'terraform', 'azure', 'gcp', 'boto3', 'infrastructure-as-code']],
  ['Containers', 5, ['docker', 'docker-compose', 'containers', 'container', 'kubernetes', 'k8s', 'helm', 'podman', 'devops', 'ci-cd', 'gitops']],
  ['VMs and operating systems', 5, ['kvm', 'qemu', 'hypervisor', 'cloud-hypervisor', 'virtualization', 'virtual-machine', 'firecracker', 'microvm', 'proxmox', 'linux', 'kernel', 'operating-system', 'os', 'sandbox', 'emulator', 'unikernel']],
  ['Storage and backup', 5, ['storage', 'filesystem', 'zfs', 'backup', 'rclone', 'restic', 'borg', 'object-storage', 'distributed-storage', 'nas', 'sync', 'fuse', 'juicefs']],
  ['Self-hosting', 5, ['self-hosted', 'selfhosted', 'homelab', 'home-assistant', 'home-automation', 'dashboard', 'monitoring', 'observability', 'uptime']],
  ['Apple platforms', 5, ['macos', 'osx', 'mac', 'ios', 'ipados', 'swift', 'swiftui', 'apple', 'xcode', 'menubar', 'objective-c']],
  ['Android and hardware', 5, ['android', 'raspberry-pi', 'esp32', 'arduino', 'iot', 'hardware', 'embedded', 'firmware', 'fpga', 'risc-v', 'riscv', 'gpu', 'pikvm', 'usb']],
  ['Command line', 6, ['cli', 'command-line', 'terminal', 'shell', 'bash', 'zsh', 'tui', 'tmux', 'dotfiles', 'neovim', 'vim', 'git']],
  ['Developer tools', 6, ['developer-tools', 'devtools', 'testing', 'debugger', 'linter', 'formatter', 'code-analysis', 'static-analysis', 'profiler', 'build-tool', 'package-manager', 'workflow', 'vscode', 'editor', 'ide']],
  ['Code libraries', 6, ['rust', 'golang', 'go', 'python', 'typescript', 'javascript', 'compiler', 'parser', 'ast', 'wasm', 'webassembly', 'library', 'sdk', 'programming-language', 'tree-sitter', 'llvm']],
  ['Web backends', 6, ['api', 'rest-api', 'graphql', 'openapi', 'fastapi', 'flask', 'django', 'rails', 'ruby-on-rails', 'php', 'symfony', 'laravel', 'nodejs', 'express', 'backend', 'web-framework', 'http', 'server', 'microservices']],
  ['Frontend and design', 6, ['react', 'nextjs', 'vue', 'svelte', 'frontend', 'css', 'tailwindcss', 'ui', 'ui-components', 'design', 'design-system', 'electron', 'tauri', 'canvas', 'whiteboard', 'drawing', 'chrome-extension', 'browser-extension', 'pwa', 'threejs', 'webgl']],
  ['Lists and learning', 7, ['awesome', 'awesome-list', 'list', 'tutorial', 'tutorials', 'learning', 'education', 'course', 'book', 'books', 'interview', 'cheatsheet', 'roadmap', 'guide', 'resources', 'system-design']],
  ['Productivity apps', 7, ['productivity', 'todo', 'calendar', 'email', 'budget', 'finance', 'resume', 'time-tracking', 'kanban', 'project-management', 'crm']],
  ['Games and science', 7, ['game', 'games', 'game-engine', 'science', 'math', 'physics', 'simulation', 'chess', 'astronomy', 'biology', 'social-network', 'fediverse', 'mastodon']]
];

const WORDS = new Map();
TOPICS.forEach(([, , words], i) => words.forEach(w => { if (!WORDS.has(w)) WORDS.set(w, []); WORDS.get(w).push(i); }));
// Language names alone say little about the topic, so they only count from GitHub topics.
const LANGS = new Set(['rust', 'golang', 'go', 'python', 'typescript', 'javascript', 'php', 'swift', 'objective-c', 'ruby']);
const WEAK = new Set(['rust', 'golang', 'go', 'python', 'typescript', 'javascript', 'php', 'swift', 'linux', 'api', 'server', 'http', 'library', 'sdk', 'ui', 'design', 'image', 'images', 'list', 'guide', 'book', 'resources', 'memory', 'search', 'chat', 'assistant', 'workflow', 'sync', 'os', 'cloud', 'data', 'streaming', 'markdown', 'document', 'documents', 'game', 'science', 'email']);

// Best topic for a repo, or -1. Ties go to the earlier topic in the list.
export function topicOf(repo) {
  const score = TOPICS.map(() => 0);
  // A programming language's name says what it is written in more than what it is about, so it counts once.
  for (const t of repo.topics || []) for (const i of WORDS.get(t) || []) score[i] += LANGS.has(t) ? 1 : 2;
  const text = ((repo.name || '').split('/').pop().replace(/[-_]/g, ' ') + ' ' + (repo.description || '')).toLowerCase();
  const words = new Set(text.split(/[^a-z0-9+#.-]+/).map(w => w.replace(/^[.-]+|[.-]+$/g, '')).filter(Boolean));
  // Two-word phrases written with a space ("claude code", "fine tuning") count as the hyphenated topic.
  const list = [...words];
  text.replace(/([a-z0-9]+)[\s-]([a-z0-9]+)/g, (_, a, b) => { list.push(a + '-' + b); return _; });
  for (const w of new Set(list)) if (!WEAK.has(w)) for (const i of WORDS.get(w) || []) score[i] += 1;
  let best = -1;
  score.forEach((s, i) => { if (s > 0 && (best < 0 || s > score[best])) best = i; });
  return best;
}

// The saved model for data/interest-topics.json, from stars [{name,url,starredAt,stars,language,topics,description}].
// Saved: per day and topic, how many repos were starred (no names); for each topic and chapter, a few public
// repositories with 500+ stars as examples. Chapters are worked out from the counts, so every sentence is a number.
const EPOCH = Date.UTC(2010, 0, 1);
export const dayOf = iso => Math.floor((Date.parse(iso) - EPOCH) / 864e5);
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const N = n => n.toLocaleString('en');
const isExample = s => (s.stars || 0) >= 500 && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(s.url || '') && /^[\w.-]+\/[\w.-]+$/.test(s.name || '');

export function summarizeTopics(stars, asOf) {
  const seen = new Set(), rows = [];
  for (const s of stars) {
    if (!s || !s.name || seen.has(s.name) || !/^\d{4}-/.test(s.starredAt || '')) continue;
    seen.add(s.name);
    const o = dayOf(s.starredAt);
    if (o < 0) continue;
    rows.push({ s, o, y: new Date(s.starredAt).getUTCFullYear(), c: topicOf(s) });
  }
  const kept = rows.filter(r => r.c >= 0);
  // Rows sorted by average date, so older interests sit at the top.
  const avg = TOPICS.map((_, c) => { const d = kept.filter(r => r.c === c); return d.length ? d.reduce((a, r) => a + r.o, 0) / d.length : Infinity; });
  const order = TOPICS.map((_, c) => c).filter(c => avg[c] < Infinity).sort((a, b) => avg[a] - avg[b]);
  const pos = new Map(order.map((c, i) => [c, i]));
  const byDay = new Map();
  for (const r of kept) { const k = r.o * 64 + pos.get(r.c); byDay.set(k, (byDay.get(k) || 0) + 1); }
  const days = [...byDay.entries()].sort((a, b) => a[0] - b[0]).flatMap(([k, n]) => [Math.floor(k / 64), k % 64, n]);
  const top = (list, n, distinct) => { const out = [], used = new Set(); for (const r of list.filter(r => isExample(r.s)).sort((a, b) => b.s.stars - a.s.stars)) { if (out.length >= n) break; if (distinct && used.has(r.c)) continue; used.add(r.c); out.push(r.s.name); } return out; };
  const cats = order.map(c => ({ n: TOPICS[c][0], f: TOPICS[c][1], r: top(kept.filter(r => r.c === c), 3) }));
  const eras = chapters(kept, pos, top);
  const last = asOf;
  const yrs = [...new Set(kept.map(r => r.y))].sort();
  const count = y => kept.filter(r => r.y === y).length;
  const peak = yrs.reduce((a, y) => count(y) > count(a) ? y : a, yrs[0]);
  const lead = (y, n) => topTopics(kept.filter(r => r.y === y), n).map(([c]) => lower(TOPICS[c][0]));
  const now = yrs[yrs.length - 1];
  const headline = peak === now ? `In ${now} it’s ${lead(now, 2).join(", then ")}.` : `In ${peak} it was ${andList(lead(peak, 1))}. In ${now} it’s ${lead(now, 2).join(", then ")}.`;
  return { last, total: rows.length, sorted: kept.length, headline, fams: FAMILIES, cats, days, eras };
}

function topTopics(list, n) {
  const m = new Map(); for (const r of list) m.set(r.c, (m.get(r.c) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, n);
}

// Chapters: a year with 100+ stars is its own chapter; quieter neighbouring years are grouped, and a run of years
// with no stars at all is one chapter that says so.
export function chapters(kept, pos, top) {
  const years = new Map(); for (const r of kept) { if (!years.has(r.y)) years.set(r.y, []); years.get(r.y).push(r); }
  const ys = [...years.keys()].sort((a, b) => a - b);
  if (!ys.length) return [];
  const spans = [];
  for (let y = ys[0]; y <= ys[ys.length - 1]; y++) {
    const n = (years.get(y) || []).length, kind = n === 0 ? 'none' : n >= 100 ? 'big' : 'small', p = spans[spans.length - 1];
    if (p && kind !== 'big' && p.kind === kind) p.to = y; else spans.push({ from: y, to: y, kind });
  }
  let prev = null;
  return spans.map(sp => {
    const list = []; for (let y = sp.from; y <= sp.to; y++) list.push(...(years.get(y) || []));
    const y = sp.from === sp.to ? String(sp.from) : sp.from + '–' + String(sp.to).slice(2);
    if (!list.length) return { y, h: 'No stars', t: 'Nothing starred in these years.', r: [], n: 0 };
    const tt = topTopics(list, 3), names = tt.map(([c]) => TOPICS[c][0]);
    const h = names[0];
    const parts = [andList(tt.map(([c, n]) => lower(TOPICS[c][0]) + ' (' + n + ')')).replace(/^./, m => m.toUpperCase()) + ' led.'];
    if (prev && sp.kind === 'big' && prev.n) {
      const k = list.length / prev.n;
      if (k >= 2) parts.push(`${k >= 3 ? 'About ' + Math.round(k) + ' times' : 'Twice'} as many as ${prev.y}.`);
      else if (k < 0.4) parts.push(`Under half the ${N(prev.n)} of ${prev.y}.`);
      else if (k <= 0.6) parts.push(`About half the ${N(prev.n)} of ${prev.y}.`);
    }
    const langs = new Map(); for (const r of list) if (r.s.language) langs.set(r.s.language, (langs.get(r.s.language) || 0) + 1);
    const [lang, ln] = [...langs.entries()].sort((a, b) => b[1] - a[1])[0] || [];
    if (lang && list.length >= 20) parts.push(`${Math.round(ln / list.length * 100)}% written in ${lang}.`);
    const out = { y, h, t: parts.join(' '), r: top(list, 4, true), n: list.length };
    prev = out;
    return out;
  });
}

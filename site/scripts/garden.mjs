// The garden: one Markdown file per topic under site/garden/<category>/<topic>.md, like a personal wiki.
// Editing a file is how the garden grows; the site build turns the files into pages.
//
// A topic file looks like this:
//   # Fine-tuning
//   A few lines about the topic, in my own words (optional).
//   ## Links
//   - [Title](https://example.com/post) 2024-02 Optional note
import fs from 'node:fs';
import path from 'node:path';
import { THEMES, themesOf } from './interests.mjs';

const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Sub-topics inside each interest theme. The first rule whose pattern matches a link's title or address wins;
// anything else stays on the theme's own page (index.md).
export const TREE = {
  'Agents and coding assistants': [['MCP', /\bmcp\b|model context protocol/], ['Coding assistants', /claude code|\bcodex\b|cursor|copilot|coding (?:agent|assistant)|code generation|vibe cod/], ['Agent frameworks', /langchain|langgraph|crewai|autogen|llamaindex|semantic kernel|framework|sdk/], ['Multi-agent systems', /multi-?agent|swarm|orchestrat/]],
  'Language models': [['Fine-tuning', /fine-?tun|\blora\b|qlora|peft|rlhf|\bdpo\b|\bsft\b|distill|train(?:ing)? (?:a|your|llm)/], ['RAG and embeddings', /\brag\b|retrieval|embedding|vector|rerank|chunk/], ['Prompting', /prompt/], ['Running models locally', /local|ollama|llama\.?cpp|gguf|ggml|\bmlx\b|quantiz|on (?:a )?mac|apple silicon|\bcpu\b|vllm|inference|serving/], ['Evaluation', /\beval|benchmark|judge|leaderboard/], ['Models and papers', /gpt-?\d|llama|claude|gemini|mistral|mixtral|deepseek|qwen|phi-?\d|transformer|attention|paper/]],
  'Machine learning and data': [['Computer vision', /vision|image|object detection|yolo|segment|video/], ['Deep learning', /pytorch|tensorflow|keras|neural|deep learning|jax/], ['Data science', /pandas|numpy|data science|statistic|analytics|notebook|jupyter|visuali/], ['NLP', /\bnlp\b|natural language|sentiment|spacy|text classif|named entity/]],
  'Speech, audio and video': [['Speech', /speech|\btts\b|\basr\b|whisper|voice|transcri|diariz/], ['Video', /video|ffmpeg|stream|webcam|camera|youtube|emby|plex|jellyfin/], ['Audio', /audio|music|sound/]],
  'Search, notes and documents': [['Search engines', /search|elastic|solr|meilisearch|typesense|inverted index/], ['Knowledge graphs', /knowledge graph|graph ?rag|ontology|rdf|neo4j/], ['Notes and second brain', /note|obsidian|zettelkasten|second brain|pkm|markdown|logseq|wiki/], ['Documents and OCR', /\bpdf\b|\bocr\b|\bdocuments?\b|scan|paperless/]],
  'Security and privacy': [['Exploits and CTFs', /exploit|\bcve\b|overflow|vulnerab|\bctf\b|pwn|escape|injection|poison/], ['Reverse engineering', /reverse|frida|decompil|disassembl|ghidra/], ['OSINT', /osint|recon/], ['Privacy', /privacy|tracking|encrypt/]],
  'Networks and proxies': [['Proxies and gateways', /proxy|gateway|caddy|nginx|traefik|haproxy|zoraxy/], ['VPN and tunnels', /vpn|wireguard|tailscale|tunnel|zerotier|headscale/], ['DNS', /\bdns\b|dhcp|pi-?hole|adguard/], ['Routers', /mikrotik|routeros|openwrt|router|switch|vlan/]],
  'Cloud and infrastructure': [['AWS', /\baws\b|amazon|lambda|bedrock|\bs3\b|\bcdk\b|cloudformation|dynamodb|step functions/], ['Kubernetes', /kubernetes|\bk8s\b|helm|k3s|kubectl/], ['Docker and containers', /docker|container|podman|compose|orbstack/], ['Observability', /monitor|observab|logging|grafana|prometheus|tracing|opentelemetry/], ['Infrastructure as code', /terraform|pulumi|ansible|infrastructure as code|\biac\b/]],
  'Servers, storage and virtual machines': [['Proxmox', /proxmox|\bpve\b/], ['Virtual machines', /\bkvm\b|qemu|\bvm\b|virtual|hypervisor|firecracker|vfio|passthrough/], ['Storage', /\bzfs\b|\bnas\b|storage|filesystem|raid|unraid|truenas|synology|qnap|juicefs|minio|\bs3\b/], ['Backup', /backup|restic|borg|snapshot|rclone/], ['Self-hosting', /self-?host|homelab|home lab|home server/]],
  'Apple and devices': [['macOS', /macos|\bmac\b|macbook|os x|osx|homebrew/], ['iOS', /\bios\b|iphone|ipad|swift|xcode/], ['Boards and hardware', /raspberry|esp32|arduino|pikvm|hardware|usb|serial|e-?paper/], ['Android', /android/]],
  'Developer tools': [['Git', /\bgit\b|github|gitlab/], ['Terminal and shell', /terminal|shell|bash|zsh|\bcli\b|command[- ]line|tmux|tui/], ['Editors', /editor|vim|neovim|vs ?code|emacs|ide\b/], ['Testing and debugging', /test|debug|mock|profil/]],
  'Web and apps': [['Frontend', /react|next\.?js|vue|svelte|angular|css|tailwind|frontend|ui\b|component/], ['APIs and backends', /\bapi\b|graphql|rest|fastapi|flask|django|express|nest|backend|openapi/], ['Browser extensions', /extension|chrome|browser/], ['Desktop apps', /electron|tauri|desktop|pywebview/]],
  'Databases': [['PostgreSQL', /postgres|pgvector|supabase/], ['SQLite', /sqlite|sqlcipher|duckdb/], ['Data pipelines', /etl|kafka|flink|spark|pipeline|stream|airflow/], ['Graph databases', /graph/]]
};

export const categorySlug = name => slugify(name);
export const topicSlug = name => slugify(name);

// Where a link belongs: its first interest theme, then the first sub-topic that matches.
export function place(title, url) {
  const text = (title + ' ' + decodeURIComponent(new URL(url).pathname).replace(/[\/_-]+/g, ' ')).toLowerCase();
  const th = themesOf({ name: '', description: text, topics: [] });
  if (!th.length) return null;
  const cat = THEMES[th[0]][0];
  const sub = (TREE[cat] || []).find(([, rx]) => rx.test(text));
  return { category: cat, topic: sub ? sub[0] : null };
}

const LINK = /^\s*[-*]\s+\[([^\]]+)\]\((https:\/\/[^)\s]+)\)\s*(.*)$/;
export function parseTopic(text) {
  const lines = text.split('\n');
  const title = ((lines.find(l => /^#\s+/.test(l)) || '').replace(/^#\s+/, '')).trim();
  const intro = [], links = [];
  let section = '';
  for (const line of lines) {
    if (/^#\s+/.test(line)) { section = 'intro'; continue; }
    const h = /^##\s+(.+)$/.exec(line);
    if (h) { section = h[1].trim().toLowerCase(); continue; }
    const m = LINK.exec(line);
    if (m && section !== 'intro') {
      const date = (/^(\d{4}-\d{2})(?:-\d{2})?\b/.exec(m[3]) || [])[1] || '';
      links.push({ title: m[1].trim(), url: m[2], month: date, note: m[3].replace(/^\d{4}-\d{2}(?:-\d{2})?\b/, '').replace(/^[\s\u2014:-]+/, '').trim() });
    } else if (section === 'intro' && line.trim() && !/^<!--.*-->$/.test(line.trim())) intro.push(line.trim());
  }
  return { title, intro: intro.join(' '), links };
}

const mdTitle = t => t.replace(/[\[\]]/g, '');
export function serializeTopic({ title, intro, links }) {
  const sorted = [...links].sort((a, b) => (b.month || '').localeCompare(a.month || '') || a.title.localeCompare(b.title));
  return `# ${title}\n\n${intro || '<!-- A few lines about this topic, in your own words. -->'}\n\n## Links\n\n${sorted.map(l => `- [${mdTitle(l.title)}](${l.url})${l.month ? ' ' + l.month : ''}${l.note ? ' ' + l.note : ''}`).join('\n')}\n`;
}

// Read site/garden/ into [{category, topic|null, slug, title, intro, links}].
export function loadGarden(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const c of fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
    for (const f of fs.readdirSync(path.join(dir, c)).filter(f => f.endsWith('.md')).sort()) {
      const t = parseTopic(fs.readFileSync(path.join(dir, c, f), 'utf8'));
      out.push(Object.assign(t, { categorySlug: c, slug: f === 'index.md' ? '' : f.replace(/\.md$/, ''), file: c + '/' + f }));
    }
  }
  return out;
}

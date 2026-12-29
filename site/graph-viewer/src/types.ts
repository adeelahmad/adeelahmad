export interface Namespace {
  id: string;
  name: string;
  description?: string;
  entity_types?: string[];
  custom_attributes?: string[];
  banned_terms?: string[];
  replacements?: { from: string; to: string }[];
  owner_names?: string[];
  hidden_names?: string[];
  created_at?: string;
}

export interface Document {
  id: string;
  namespace_id: string;
  title: string;
  source_type: 'pdf' | 'url' | 'text' | 'email' | 'drive' | 'notion';
  source_url?: string;
  content_summary?: string;
  created_at?: string;
  /** Parsed source metadata (doc-metadata.ts): source date, duration, speakers, feed, URL, file name. */
  metadata?: import("./components/SourceMeta").DocMetadata | null;
}

export interface GraphNode {
  id: string;
  namespace_id: string;
  name: string;
  type: string;
  description?: string;
  source_document_id?: string;
  properties?: any;
  rich_content?: string;
  created_at?: string;
  /** Set on entities shown live during extraction, before the document is committed. */
  pending_doc_id?: string;
  /** Returned by the graph route's view rules: distinct documents that mention this entity. */
  doc_count?: number;
  doc_ids?: string[];
}

export interface GraphEdge {
  id: string;
  namespace_id: string;
  source_node_id: string;
  target_node_id: string;
  relationship_type: string;
  description?: string;
  source_document_id?: string;
  weight?: number;
  created_at?: string;
  pending_doc_id?: string;
}

export interface SQLResult {
  columns: string[];
  rows: any[];
  truncated?: boolean;
}

export interface Connector {
  id: string;
  namespace_id: string;
  name: string;
  type: 'gmail' | 'drive';
  config: {
    clientId?: string;
    oauthToken?: string;
    [key: string]: any;
  };
  filters: string;
  schedule: 'manual' | 'hourly' | 'daily' | 'weekly';
  enabled: boolean;
  created_at: string;
  lastExecution?: ConnectorExecution | null;
}

export interface ConnectorExecution {
  id: string;
  connector_id: string;
  status: 'success' | 'failed' | 'running';
  started_at: string;
  finished_at?: string;
  nodes_extracted: number;
  edges_extracted: number;
  logs?: string;
  error_message?: string;
}

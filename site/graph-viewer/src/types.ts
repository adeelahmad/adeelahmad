// The graph shapes the viewer draws (from the knowledge-graph app; only the fields it uses here).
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

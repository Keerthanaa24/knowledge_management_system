import { api } from "./api";

// ── Types ──────────────────────────────
export type Category = "Technical" | "Finance" | "Sales" | "HR" | "General" | "Programs";

export interface DocVersion {
  id: string;
  version: string;
  date: string;
  author: string;
  notes: string;
}

export interface Document {
  id: string;
  title: string;
  description: string;
  category: Category;
  tags: string[];
  client: string;
  module?: string;
  activity?: string;
  subActivity?: string;
  fileName: string;
  fileType: string;
  size: string;
  uploadedBy: string;
  createdAt: string;
  updatedAt: string;
  currentVersion: string;
  versions: DocVersion[];
  archived: boolean;
  subFolder?: string;
  uploadedByName?: string;
  created_at?: string;
  updated_at?: string;
  file_type?: string;
  file_name?: string;
  uploaded_by?: string;
  current_version?: string;
}

// ── SAP module tree types ──────────────
export interface SAPSubActivity {
  name?: never; // subActivities are just strings, but we need to satisfy indexing
}

export interface SAPActivity {
  name: string;
  subActivities: string[];
}

export interface SAPModule {
  name: string;
  activities: SAPActivity[];
}

// ── SAP module tree (fully typed) ──────
export const SAP_MODULES: SAPModule[] = [
  {
    name: "SAP BASIS",
    activities: [
      {
        name: "Migration & Lifecycle",
        subActivities: ["Homogeneous Copy", "Heterogeneous Copy", "OS/DB Migration", "SWPM", "System Copy", "Refresh", "BDLS", "Client Copy (SCC4, SCCL)"],
      },
      {
        name: "Upgrades & Patching",
        subActivities: ["Kernel Upgrade", "Support Packages (SPAM)", "Add-ons (SAINT)", "SUM", "OS/DB Patching"],
      },
      {
        name: "Operations & Change",
        subActivities: ["Transport Management (STMS, SE01, SE10)", "Performance Tuning (SM50, ST22)", "Spool (SPAD)", "Background Jobs (SM36, SM37)"],
      },
    ],
  },
  {
    name: "SAP Security & GRC",
    activities: [
      {
        name: "Identity & Access",
        subActivities: ["User Provisioning (SU01, SU10)", "Role Engineering (PFCG, SU24)", "CUA"],
      },
      {
        name: "GRC Capabilities",
        subActivities: ["Access Control (AC)", "Process Control (PC)", "Risk Management (RM)", "SoD", "Firefighter (EAM)"],
      },
      {
        name: "Hardening & Audit",
        subActivities: ["Security Audit Log (SM19, SM20)", "STRUST", "SSL", "SNC"],
      },
    ],
  },
  {
    name: "SAP BTP & Cloud",
    activities: [
      {
        name: "Architecture",
        subActivities: ["Global Account", "Subaccount", "Entitlements", "IdP Integration", "SSO"],
      },
      {
        name: "Connectivity & Integration",
        subActivities: ["Cloud Connector", "Integration Suite", "CPI", "API Management", "iFlow"],
      },
      {
        name: "Development & DevOps",
        subActivities: ["CAP", "CI/CD Pipelines", "BAS", "HANA Cloud"],
      },
    ],
  },
  {
    name: "SAP Fiori",
    activities: [
      {
        name: "Launchpad & Layout",
        subActivities: ["Spaces & Pages", "Tile Configuration", "Catalogs & Groups", "Launchpad Designer", "Content Manager"],
      },
      {
        name: "App Activation",
        subActivities: ["OData Services", "SICF Nodes", "SAPUI5", "BAS Extensions"],
      },
      {
        name: "Troubleshooting",
        subActivities: ["Cache Clearing", "App Index", "Console Errors"],
      },
    ],
  },
  {
    name: "SAP Automation",
    activities: [
      {
        name: "Process Automation",
        subActivities: ["SAP Build", "iRPA", "Workflow Management", "Bot Design"],
      },
      {
        name: "Test Automation",
        subActivities: ["CBTA", "Tricentis (TTA)", "Regression Testing"],
      },
      {
        name: "AI & Smart Services",
        subActivities: ["Flexible Workflow", "Document Information Extraction", "Machine Learning Core"],
      },
    ],
  },
];

// ── API service ────────────────────────
export const mockDocs = {
  async list(filters?: { client?: string; subFolder?: string; page?: number; per_page?: number }): Promise<Document[]> {
    const params = new URLSearchParams();
    if (filters?.client) params.append("client", filters.client);
    if (filters?.subFolder) params.append("subFolder", filters.subFolder);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.per_page) params.append("per_page", String(filters.per_page));
    const query = params.toString();
    return api.get<Document[]>(`/documents/${query ? `?${query}` : ''}`);
  },

  async get(id: string): Promise<Document | null> {
    try {
      return await api.get<Document>(`/documents/${id}`);
    } catch {
      return null;
    }
  },

  async create(input: Omit<Document, "id" | "createdAt" | "updatedAt" | "versions" | "currentVersion" | "archived">): Promise<Document> {
    return api.post<Document>("/documents/", input);
  },

  async update(id: string, patch: Partial<Document>): Promise<Document> {
    return api.put<Document>(`/documents/${id}`, patch);
  },

  async addVersion(id: string, version: string, notes: string, author: string): Promise<Document> {
    return api.post<Document>(`/documents/${id}/versions`, { version, notes, author });
  },

  async revertVersion(id: string, versionId: string): Promise<Document> {
    return api.post<Document>(`/documents/${id}/revert`, { version_id: versionId });
  },

  async deleteVersion(id: string, versionId: string): Promise<Document | null> {
    await api.del(`/documents/${id}/versions/${versionId}`);
    return mockDocs.get(id);
  },

  async archive(id: string): Promise<Document> {
    return api.post<Document>(`/documents/${id}/archive`, {});
  },

  async restore(id: string): Promise<Document> {
    return api.post<Document>(`/documents/${id}/restore`, {});
  },

  async remove(id: string): Promise<boolean> {
    await api.del(`/documents/${id}`);
    return true;
  },

  async listClients(): Promise<{ name: string; count: number }[]> {
    return api.get<{ name: string; count: number }[]>("/documents/clients");
  },
};
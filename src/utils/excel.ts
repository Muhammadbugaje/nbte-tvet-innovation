// ============================================================================
// NBTE TVET Innovation — Excel helpers
// Shared export, template and import parsing used by settings and the
// dedicated import/export workspace.
// ============================================================================

import * as XLSX from 'xlsx';
import type { ExportTable } from '../store/portalStore';
import { exportRows } from '../store/portalStore';

export interface TableMeta {
  value: ExportTable;
  label: string;
  description: string;
  columns: string[];
  sample: Record<string, unknown>;
}

export const EXCEL_TABLES: TableMeta[] = [
  {
    value: 'institutions',
    label: 'Institutions',
    description: 'TVET institution registry, status and ownership.',
    columns: ['code', 'name', 'state', 'zone', 'category', 'ownership', 'status'],
    sample: {
      code: 'KDP',
      name: 'Kaduna Polytechnic',
      state: 'Kaduna',
      zone: 'North West',
      category: 'Federal Polytechnic',
      ownership: 'Federal',
      status: 'approved_for_submission',
    },
  },
  {
    value: 'projects',
    label: 'Projects',
    description: 'Innovation submissions, clearance and scores.',
    columns: ['title', 'institution_code', 'category', 'project_type', 'status', 'summary'],
    sample: {
      title: 'Solar-Powered Irrigation System',
      institution_code: 'KDP',
      category: 'Engineering',
      project_type: 'Innovation',
      status: 'submitted',
      summary: 'A low-cost solar irrigation system for smallholder farms.',
    },
  },
  {
    value: 'users',
    label: 'Users',
    description: 'Portal accounts, roles and status.',
    columns: ['email', 'full_name', 'role', 'password'],
    sample: {
      email: 'new.officer@nbte.gov.ng',
      full_name: 'New Desk Officer',
      role: 'nbte_desk_officer',
      password: 'password123',
    },
  },
  {
    value: 'reviews',
    label: 'Reviews',
    description: 'Completed technical assessments.',
    columns: ['project_ref', 'reviewer', 'score', 'recommendation', 'comments'],
    sample: {
      project_ref: 'NBTE/KDP/2026/0001',
      reviewer: 'Review Committee',
      score: 8,
      recommendation: 'clear',
      comments: 'Meets the technical criteria.',
    },
  },
  {
    value: 'enquiries',
    label: 'Enquiries',
    description: 'Industry enquiries and their routing state.',
    columns: ['reference', 'title', 'institution_name', 'contact', 'email', 'status', 'priority'],
    sample: {
      reference: 'ENQ/2026/0006',
      title: 'Partnership enquiry',
      institution_name: 'Example Industries',
      contact: 'Jane Doe',
      email: 'jane@example.com',
      status: 'open',
      priority: 'normal',
    },
  },
  {
    value: 'categories',
    label: 'Categories',
    description: 'Project category taxonomy.',
    columns: ['code', 'name', 'description', 'tone', 'active'],
    sample: { code: 'NEW', name: 'New category', description: 'Describe the category.', tone: 'green', active: 'true' },
  },
  {
    value: 'requestTypes',
    label: 'Request types',
    description: 'Service request catalogue, SLAs and approvals.',
    columns: ['code', 'name', 'description', 'group', 'sla_days', 'requires_approval', 'active'],
    sample: {
      code: 'REQ-NEW',
      name: 'New request',
      description: 'What the request covers.',
      group: 'Support',
      sla_days: 5,
      requires_approval: 'true',
      active: 'true',
    },
  },
  {
    value: 'rules',
    label: 'Business rules',
    description: 'Policy guardrails and their severity.',
    columns: ['code', 'name', 'description', 'module', 'severity', 'enabled'],
    sample: {
      code: 'RULE-NEW',
      name: 'New rule',
      description: 'What the rule enforces.',
      module: 'projects',
      severity: 'warning',
      enabled: 'true',
    },
  },
];

export function tableMeta(table: ExportTable): TableMeta {
  return EXCEL_TABLES.find((t) => t.value === table) ?? EXCEL_TABLES[0];
}

function stamp() {
  return new Date().toISOString().slice(0, 10);
}

export function downloadExport(table: ExportTable, rows?: Array<Record<string, unknown>>) {
  const data = rows ?? (exportRows(table) as Array<Record<string, unknown>>);
  const worksheet = XLSX.utils.json_to_sheet(data.length ? data : [tableMeta(table).sample]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, table.slice(0, 31));
  XLSX.writeFile(workbook, `nbte_${table}_${stamp()}.xlsx`);
  return data.length;
}

export function downloadTemplate(table: ExportTable) {
  const meta = tableMeta(table);
  const worksheet = XLSX.utils.json_to_sheet([meta.sample], { header: meta.columns });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, table.slice(0, 31));
  XLSX.writeFile(workbook, `nbte_${table}_template.xlsx`);
}

export function downloadAllWorkbook() {
  const workbook = XLSX.utils.book_new();
  EXCEL_TABLES.forEach((meta) => {
    const rows = exportRows(meta.value) as Array<Record<string, unknown>>;
    const worksheet = XLSX.utils.json_to_sheet(rows.length ? rows : [meta.sample]);
    XLSX.utils.book_append_sheet(workbook, worksheet, meta.value.slice(0, 31));
  });
  XLSX.writeFile(workbook, `nbte_portal_full_export_${stamp()}.xlsx`);
}

export async function readSheet(file: File): Promise<Array<Record<string, unknown>>> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const workbook = XLSX.read(bytes, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('The workbook has no sheets.');
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], {
    defval: '',
  });
  return json;
}

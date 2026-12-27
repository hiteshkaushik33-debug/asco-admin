export const modules = ['expense', 'dpr', 'indent', 'documents', 'drawings'] as const;
export type BuiltinModule = (typeof modules)[number];
export type Module = string;
export const actions = {
  expense: ['view', 'add', 'edit', 'delete', 'approve', 'export'],
  dpr: ['view', 'add', 'edit', 'delete', 'approve', 'share'],
  indent: ['view', 'add', 'edit', 'delete', 'approve', 'receive'],
  documents: ['view', 'upload', 'delete', 'share'],
  drawings: ['view', 'upload', 'delete', 'share'],
} as const;
export type Action =
  'view' | 'add' | 'edit' | 'delete' | 'approve' | 'export' | 'share' | 'upload' | 'receive';
export const folders = [
  'Work orders',
  'Agreements',
  'Invoices',
  'Approvals',
  'Test reports',
] as const;
export const categories = ['Architectural', 'Structural', 'Electrical', 'Plumbing'] as const;
export const roles = [
  'Owner / Admin',
  'Site Engineer',
  'Supervisor',
  'Project Manager',
  'Accountant',
  'Storekeeper',
] as const;
export type BuiltinRole = (typeof roles)[number];
export type Role = string;
export type Permissions = Record<Module, Action[]>;
export interface SoftDelete {
  deletedAt?: string;
  deletedBy?: string;
  deletionReason?: string;
}
export interface Employee extends SoftDelete {
  id: string;
  name: string;
  mobile: string;
  role: Role;
  admin: boolean;
  active: boolean;
  projects: string[];
  permissions: Permissions;
  folders: string[];
  categories: string[];
}
export interface Project {
  id: string;
  name: string;
  location: string;
  description: string;
  status: 'Active' | 'Completed' | 'Archived';
  start: string;
  end: string;
}
export interface Attachment {
  name: string;
  uri: string;
  type: string;
  size: number;
}
export type Status =
  'Waiting' | 'Approved' | 'Rejected' | 'Ordered' | 'Partially received' | 'Received';
export interface Entry extends SoftDelete {
  id: string;
  projectId: string;
  module: Module;
  title: string;
  description: string;
  date: string;
  createdAt: string;
  createdBy: string;
  status: Status;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  amount: number;
  category: string;
  vendor: string;
  payment: string;
  pettyEmployee?: string;
  attachment?: Attachment;
  photos: Attachment[];
  fields: Record<string, string>;
  quantity: number;
  received: number;
  rate: number;
  linkedExpenseId?: string;
  linkedIndentId?: string;
  receivedAt?: string;
  actualAmount?: number;
  number: string;
  revision: number;
  revisions: { revision: number; attachment?: Attachment; date: string }[];
  gfc: boolean;
}
export interface Audit {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  entity: string;
  entityId: string;
  projectId?: string;
  timestamp: string;
  description: string;
  before?: unknown;
  after?: unknown;
}
export interface Allocation {
  id: string;
  projectId: string;
  employeeId: string;
  amount: number;
  date: string;
  by: string;
}
export interface Operation {
  id: string;
  entityId: string;
  action: string;
  timestamp: string;
}
export interface Database {
  employees: Employee[];
  projects: Project[];
  entries: Entry[];
  audit: Audit[];
  allocations: Allocation[];
  queue: Operation[];
  processed: string[];
  employeeSequence: number;
}
export type EntryInput = Omit<Entry, 'id' | 'createdAt' | 'createdBy'>;

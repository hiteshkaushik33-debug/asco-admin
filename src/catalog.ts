import { Action, actions, modules, folders, categories } from './models';
export interface ModuleDefinition {
  key: string;
  name: string;
  description: string;
  actions: Action[];
  custom: boolean;
}
export interface WorkspaceCatalog {
  moduleDefinitions: ModuleDefinition[];
  folders: string[];
  categories: string[];
}
export const genericActions: Action[] = ['view', 'add', 'edit', 'delete', 'approve', 'share'];
const names: Record<string, string> = {
  expense: 'Expenses',
  dpr: 'Daily progress',
  indent: 'Procurement',
  documents: 'Documents',
  drawings: 'Drawings',
};
export const defaultCatalog: WorkspaceCatalog = {
  moduleDefinitions: modules.map((key) => ({
    key,
    name: names[key],
    description: '',
    actions: [...actions[key]],
    custom: false,
  })),
  folders: [...folders],
  categories: [...categories],
};
export function catalogActions(catalog: WorkspaceCatalog): Record<string, Action[]> {
  return Object.fromEntries(catalog.moduleDefinitions.map((m) => [m.key, [...m.actions]]));
}

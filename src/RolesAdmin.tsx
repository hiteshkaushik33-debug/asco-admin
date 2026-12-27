import { FormEvent, useEffect, useState } from 'react';
import { api } from './api';
import type { Action, Employee, Module } from './models';
type Preset = Pick<Employee, 'permissions' | 'folders' | 'categories'>;
type Catalog = {
  moduleDefinitions?: import('./catalog').ModuleDefinition[];
  roles: string[];
  customRoles: string[];
  presets: Record<string, Preset>;
  actions: Record<Module, Action[]>;
  folders: string[];
  categories: string[];
};
const names: Record<string, string> = {
  expense: 'Expenses',
  dpr: 'Daily progress',
  indent: 'Procurement',
  documents: 'Documents',
  drawings: 'Drawings',
  view: 'View',
  add: 'Add',
  edit: 'Edit same day',
  delete: 'Delete',
  approve: 'Approve',
  export: 'Export',
  share: 'Share / download',
  upload: 'Upload',
  receive: 'Receive material',
};
export default function RolesAdmin({ onChanged }: { onChanged: () => Promise<void> }) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<{
    name: string;
    existing: boolean;
    readOnly: boolean;
    template: string;
    preset: Preset;
  }>();
  async function load() {
    setCatalog(await api<Catalog>('/admin/metadata'));
  }
  useEffect(() => {
    void load().catch((e) => setError(e instanceof Error ? e.message : 'Could not load roles'));
  }, []);
  function edit(name?: string) {
    if (!catalog) return;
    const template = name || 'Site Engineer';
    setError('');
    setDraft({
      name: name || '',
      existing: !!name,
      readOnly: !!name && !(catalog.customRoles || []).includes(name),
      template,
      preset: structuredClone(catalog.presets[template]),
    });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || draft.readOnly || busy) return;
    setBusy(true);
    setError('');
    try {
      await api(
        draft.existing ? `/admin/roles/${encodeURIComponent(draft.name)}` : '/admin/roles',
        draft.existing ? 'PATCH' : 'POST',
        draft.existing ? draft.preset : { name: draft.name, ...draft.preset },
      );
      setDraft(undefined);
      await load();
      await onChanged();
      setNotice('Role saved. Existing user permissions remain unchanged.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save role');
    } finally {
      setBusy(false);
    }
  }
  const toggle = (values: string[], value: string) =>
    values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
  return (
    <div className="page">
      <div className="heading">
        <div>
          <div className="eyebrow">ACCESS PRESETS</div>
          <h1>Roles and permissions</h1>
          <p className="muted">
            Create reusable role presets. Individual account permissions control actual access.
          </p>
        </div>
        <button className="primary" onClick={() => edit()} disabled={!catalog || busy}>
          Create role
        </button>
      </div>
      {error && !draft && (
        <div role="alert" className="alert error">
          {error}
          <button onClick={() => void load().catch((e) => setError(String(e)))}>Retry</button>
        </div>
      )}
      {notice && (
        <div role="status" className="alert">
          {notice}
        </div>
      )}
      <p className="muted">
        Custom roles never grant administrator capability. Built-in roles are fixed. Updating a
        preset does not overwrite existing users’ individual permissions; reselect the role in a
        user account to apply the latest preset.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Role</th>
              <th>Type</th>
              <th>Allowed actions</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {catalog?.roles.map((name) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{(catalog.customRoles || []).includes(name) ? 'Custom' : 'Built-in'}</td>
                <td>
                  {Object.values(catalog.presets[name].permissions).reduce(
                    (n, a) => n + a.length,
                    0,
                  )}
                </td>
                <td>
                  <button onClick={() => edit(name)}>
                    {(catalog.customRoles || []).includes(name) ? 'Edit preset' : 'View preset'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {draft && catalog && (
        <div className="modal-backdrop">
          <section
            className="panel"
            role="dialog"
            aria-modal="true"
            aria-label="Role preset editor"
          >
            <header>
              <h2>{draft.readOnly ? 'View role' : draft.existing ? 'Edit role' : 'Create role'}</h2>
              <button disabled={busy} onClick={() => setDraft(undefined)}>
                Close
              </button>
            </header>
            <form onSubmit={(event) => void save(event)}>
              <div className="panel-body">
                <label>
                  Role name
                  <input
                    required
                    minLength={2}
                    maxLength={60}
                    value={draft.name}
                    readOnly={draft.existing}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  />
                </label>
                {!draft.existing && (
                  <label>
                    Start from preset
                    <select
                      value={draft.template}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          template: event.target.value,
                          preset: structuredClone(catalog.presets[event.target.value]),
                        })
                      }
                    >
                      {catalog.roles.map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                )}
                {(Object.keys(catalog.actions) as Module[]).map((module) => (
                  <section className="form-section" key={module}>
                    <h3>
                      {catalog.moduleDefinitions?.find((m) => m.key === module)?.name ||
                        names[module] ||
                        module}
                    </h3>
                    <div className="checks">
                      {catalog.actions[module].map((action) => (
                        <label key={action}>
                          <input
                            disabled={draft.readOnly || busy}
                            type="checkbox"
                            checked={(draft.preset.permissions[module] || []).includes(action)}
                            onChange={() =>
                              setDraft({
                                ...draft,
                                preset: {
                                  ...draft.preset,
                                  permissions: {
                                    ...draft.preset.permissions,
                                    [module]: toggle(
                                      draft.preset.permissions[module] || [],
                                      action,
                                    ) as Action[],
                                  },
                                },
                              })
                            }
                          />
                          {names[action]}
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
                {(['folders', 'categories'] as const).map((key) => (
                  <section className="form-section" key={key}>
                    <h3>{key === 'folders' ? 'Document folders' : 'Drawing categories'}</h3>
                    <div className="checks">
                      {catalog[key].map((value) => (
                        <label key={value}>
                          <input
                            disabled={draft.readOnly || busy}
                            type="checkbox"
                            checked={draft.preset[key].includes(value)}
                            onChange={() =>
                              setDraft({
                                ...draft,
                                preset: {
                                  ...draft.preset,
                                  [key]: toggle(draft.preset[key], value),
                                },
                              })
                            }
                          />
                          {value}
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
                {error && (
                  <div role="alert" className="alert error">
                    {error}
                  </div>
                )}
              </div>
              <footer>
                <button type="button" disabled={busy} onClick={() => setDraft(undefined)}>
                  Close
                </button>
                {!draft.readOnly && (
                  <button className="primary" disabled={busy}>
                    {busy ? 'Saving…' : 'Save role'}
                  </button>
                )}
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

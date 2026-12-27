import { Camera } from 'lucide-react';
import { defaultCatalog, WorkspaceCatalog } from './catalog';
import { useCallback, useEffect, useRef, useState, FormEvent } from 'react';
import { api } from './api';
import type { Action, Attachment, Database, Employee, Entry, Module, Project } from './models';

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const addLabels: Record<string, string> = {
  expense: 'Add expense',
  dpr: 'New daily report',
  indent: 'Raise indent',
  documents: 'Upload document',
  drawings: 'Upload drawing',
};
const money = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n / 100);
function paise(v: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(v))
    throw new Error('Enter a positive amount with at most two decimals');
  const n = Math.round(Number(v) * 100);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('Enter a positive amount');
  return n;
}
type Input = Pick<
  Entry,
  | 'projectId'
  | 'module'
  | 'title'
  | 'description'
  | 'date'
  | 'amount'
  | 'category'
  | 'vendor'
  | 'payment'
  | 'pettyEmployee'
  | 'attachment'
  | 'photos'
  | 'fields'
  | 'quantity'
  | 'rate'
  | 'number'
  | 'gfc'
>;
type Draft = {
  id?: string;
  value: Input;
  amount: string;
  rate: string;
  file?: File;
  photos: File[];
};
function empty(projectId: string, module: Module, catalog: WorkspaceCatalog): Input {
  const { folders, categories } = catalog;
  return {
    projectId,
    module,
    title: '',
    description: '',
    date: today(),
    amount: 0,
    category:
      module === 'documents' ? folders[0] : module === 'drawings' ? categories[0] : 'Material',
    vendor: '',
    payment: 'UPI',
    photos: [],
    fields:
      module === 'dpr'
        ? { skilled: '0', unskilled: '0', tomorrow: '' }
        : module === 'indent'
          ? { unit: 'bags', required: today() }
          : {},
    quantity: 0,
    rate: 0,
    number: '',
    gfc: false,
  };
}
function input(e: Entry): Input {
  return {
    projectId: e.projectId,
    module: e.module,
    title: e.title,
    description: e.description,
    date: e.date,
    amount: e.amount,
    category: e.category,
    vendor: e.vendor,
    payment: e.payment,
    pettyEmployee: e.pettyEmployee,
    attachment: e.attachment,
    photos: e.photos,
    fields: e.fields,
    quantity: e.quantity,
    rate: e.rate,
    number: e.number,
    gfc: e.gfc,
  };
}
function CameraCapture({
  onCapture,
  disabled = false,
  label = 'Take photo',
}: {
  onCapture: (file: File) => void;
  disabled?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const media = useRef<MediaStream | null>(null);
  const active = useRef(false);
  const generation = useRef(0);
  function stopCamera() {
    media.current?.getTracks().forEach((track) => track.stop());
    media.current = null;
    if (video.current) video.current.srcObject = null;
  }
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    active.current = true;
    generation.current++;
    dialog.current?.showModal();
    const hide = () => {
      if (document.hidden) setOpen(false);
    };
    document.addEventListener('visibilitychange', hide);
    void navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      })
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        media.current = stream;
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play();
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        stopCamera();
        setReady(false);
        const name = error instanceof DOMException ? error.name : '';
        setMessage(
          name === 'NotAllowedError'
            ? 'Camera access was not allowed. Allow it in your browser or use the photo picker.'
            : name === 'NotFoundError'
              ? 'No camera was found. Use the photo picker instead.'
              : 'The camera could not start. Close other camera apps and try again, or use the photo picker.',
        );
      });
    return () => {
      cancelled = true;
      active.current = false;
      generation.current++;
      document.removeEventListener('visibilitychange', hide);
      stopCamera();
      if (dialog.current?.open) dialog.current.close();
    };
  }, [open]);
  function devicePicker() {
    stopCamera();
    setOpen(false);
    picker.current?.click();
  }
  function start() {
    setMessage('');
    setReady(false);
    setTaking(false);
    if (
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia ||
      !dialog.current?.showModal
    ) {
      devicePicker();
      return;
    }
    setOpen(true);
  }
  async function capture() {
    if (!ready || taking || !video.current) return;
    const frame = video.current,
      version = generation.current;
    setTaking(true);
    setMessage('');
    try {
      if (!frame.videoWidth || !frame.videoHeight) throw new Error('Wait for the camera preview.');
      const scale = Math.min(1, 2048 / Math.max(frame.videoWidth, frame.videoHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(frame.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(frame.videoHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Photo capture is unavailable in this browser.');
      context.drawImage(frame, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) => (value ? resolve(value) : reject(new Error('Could not capture the photo.'))),
          'image/jpeg',
          0.85,
        ),
      );
      if (!active.current || version !== generation.current) return;
      if (blob.size > 10485760)
        throw new Error('Captured photo is too large. Try again or choose a smaller image.');
      onCapture(new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' }));
      setOpen(false);
    } catch (error) {
      if (active.current)
        setMessage(error instanceof Error ? error.message : 'Could not capture the photo.');
    } finally {
      if (active.current) setTaking(false);
    }
  }
  return (
    <div className="camera-control">
      <button type="button" disabled={disabled} onClick={start}>
        <Camera size={18} aria-hidden="true" />
        {label}
      </button>
      <input
        ref={picker}
        hidden
        type="file"
        accept="image/*"
        capture="environment"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          if (file.size > 10485760) {
            setMessage('Choose a photo under 10 MB.');
            return;
          }
          if (file.type && !file.type.startsWith('image/')) {
            setMessage('Choose an image.');
            return;
          }
          setMessage('');
          onCapture(file);
        }}
      />
      {!open && message && (
        <p role="alert" className="camera-error">
          {message}
        </p>
      )}
      <dialog
        ref={dialog}
        className="camera-dialog"
        aria-label="Take a photo"
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
      >
        <div className="heading">
          <h2>Take a photo</h2>
          <button type="button" onClick={() => setOpen(false)}>
            Close camera
          </button>
        </div>
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          onCanPlay={() => {
            if (active.current) setReady(true);
          }}
        />
        {!ready && !message && (
          <p role="status">Starting camera. Allow camera access when your browser asks.</p>
        )}
        {message && (
          <p role="alert" className="camera-error">
            {message}
          </p>
        )}
        <p className="muted">
          The photo will be attached to your form. Save the record to upload it.
        </p>
        <div className="camera-actions">
          <button type="button" onClick={devicePicker}>
            Use photo picker
          </button>
          <button
            type="button"
            className="primary"
            disabled={!ready || taking}
            onClick={() => void capture()}
          >
            {taking ? 'Capturing...' : 'Capture photo'}
          </button>
        </div>
      </dialog>
    </div>
  );
}

export default function ConstructionAdmin({ user }: { user: Employee }) {
  const can = (projectId: string, module: Module, action: Action) =>
    user.active &&
    !user.deletedAt &&
    (user.admin ||
      (user.projects.includes(projectId) &&
        !!user.permissions[module]?.includes('view') &&
        !!user.permissions[module]?.includes(action)));
  const entryCan = (entry: Entry, action: Action) =>
    can(entry.projectId, entry.module, action) &&
    (user.admin ||
      ((entry.module !== 'documents' || user.folders.includes(entry.category)) &&
        (entry.module !== 'drawings' || user.categories.includes(entry.category))));
  const addAction = (module: Module): Action =>
    module === 'documents' || module === 'drawings' ? 'upload' : 'add';
  const [catalog, setCatalog] = useState<WorkspaceCatalog>(defaultCatalog);
  const folders = catalog.folders.filter((f) => user.admin || user.folders.includes(f));
  const categories = catalog.categories.filter((c) => user.admin || user.categories.includes(c));
  const labels = Object.fromEntries(catalog.moduleDefinitions.map((m) => [m.key, m.name]));
  const [db, setDb] = useState<Database>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState('sites');
  const [site, setSite] = useState('');
  const [siteDetails, setSiteDetails] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [draft, setDraft] = useState<Draft>();
  const [project, setProject] = useState<{
    id?: string;
    value: Omit<Project, 'id'>;
    assigned: string[];
  }>();
  const [selected, setSelected] = useState<string>();
  const [employee, setEmployee] = useState(user.admin ? '' : user.id);
  const [allocation, setAllocation] = useState('');
  const [operation, setOperation] = useState<{
    type: string;
    id: string;
    text: string;
    file?: File;
    gfc: boolean;
  }>();
  const [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    try {
      const result = await api<{ database: Database; catalog?: WorkspaceCatalog }>('/workspace');
      setDb(result.database);
      setCatalog(result.catalog || defaultCatalog);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load workspace');
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 15000);
    return () => clearInterval(timer);
  }, [load]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  }
  async function command(body: unknown) {
    const c = body as { type: string; id?: string; value?: Input };
    if (['project', 'allocate', 'order', 'purchase', 'restore'].includes(c.type) && !user.admin)
      throw new Error('Administrator access required');
    if (
      c.type === 'save' &&
      c.value &&
      !can(c.value.projectId, c.value.module, c.id ? 'edit' : addAction(c.value.module))
    )
      throw new Error('Access denied');
    const action = (
      { approve: 'approve', receive: 'receive', revision: 'upload', delete: 'delete' } as Record<
        string,
        Action
      >
    )[c.type];
    if (action && !db?.entries.some((e) => e.id === c.id && entryCan(e, action)))
      throw new Error('Access denied');
    const result = await api<{ database: Database }>('/workspace/commands', 'POST', body);
    setDb(result.database);
    setNotice('Saved on the server.');
  }
  async function upload(file: File, context: Input | Entry): Promise<Attachment> {
    if (file.size > 10485760) throw new Error('Choose a file under 10 MB');
    const base64 = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1]);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    return (
      await api<{ attachment: Attachment }>('/files', 'POST', {
        projectId: context.projectId,
        module: context.module,
        category: context.category,
        name: file.name,
        type: file.type || 'application/octet-stream',
        base64,
      })
    ).attachment;
  }
  async function download(file: Attachment, share = false) {
    if (!e || !entryCan(e, share ? 'share' : 'view')) throw new Error('Access denied');
    const preview = share ? null : window.open('about:blank', '_blank');
    if (!share && !preview) throw new Error('Allow pop-ups to preview files.');
    if (preview) preview.opener = null;
    try {
      const response = await fetch(file.uri + (share ? '?share=1' : ''), {
        credentials: 'include',
        headers: { 'X-ASCO-Client': 'app' },
      });
      if (!response.ok) throw new Error('File unavailable or access denied');
      const type = [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/webp',
      ].includes(file.type)
        ? file.type
        : 'application/octet-stream';
      if (!share && type === 'application/octet-stream')
        throw new Error('Use Download for this file format.');
      const url = URL.createObjectURL(new Blob([await response.blob()], { type }));
      if (share) {
        const link = document.createElement('a');
        link.href = url;
        link.download = file.name;
        link.click();
      } else preview!.location.replace(url);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      preview?.close();
      throw error;
    }
  }
  const projects = (db?.projects || []).filter(
    (p) => user.admin || (user.projects.includes(p.id) && p.status !== 'Archived'),
  );
  const canAny = (module: Module, action: Action) =>
    projects.some((p) => (!site || p.id === site) && can(p.id, module, action));
  const sections = Object.entries({
    sites: 'Sites',
    ...labels,
    ...(user.admin || canAny('expense', 'view') ? { cash: 'Petty cash' } : {}),
    audit: 'Site history',
    ...(user.admin ? { deleted: 'Deleted records' } : {}),
  }).filter(([key]) => ['sites', 'cash', 'audit', 'deleted'].includes(key) || canAny(key, 'view'));
  const e = db?.entries.find(
    (entry) => entry.id === selected && (!entry.deletedAt || user.admin) && entryCan(entry, 'view'),
  );
  const rows =
    db?.entries.filter(
      (e) =>
        entryCan(e, 'view') &&
        projects.some((p) => p.id === e.projectId) &&
        (section === 'deleted'
          ? user.admin && !!e.deletedAt
          : !e.deletedAt && e.module === section) &&
        (!site || e.projectId === site) &&
        (status === 'All' || e.status === status) &&
        `${e.title} ${e.id} ${e.vendor} ${e.category} ${e.number}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    ) || [];
  const assigned =
    db?.employees.filter(
      (u) =>
        u.active &&
        !u.deletedAt &&
        (u.admin || u.projects.includes(site)) &&
        (user.admin || u.id === user.id),
    ) || [];
  const people = db?.employees || [];
  const currentSite = db?.projects.find((p) => p.id === site);
  const balance = (id: string) =>
    (db?.allocations
      .filter((a) => a.projectId === site && a.employeeId === id)
      .reduce((n, a) => n + a.amount, 0) || 0) -
    (db?.entries
      .filter(
        (e) =>
          e.projectId === site && e.pettyEmployee === id && !e.deletedAt && e.status !== 'Rejected',
      )
      .reduce((n, e) => n + e.amount, 0) || 0);
  function openSite(projectId: string) {
    if (!projects.some((project) => project.id === projectId)) {
      setError('Access denied');
      return;
    }
    setSite(projectId);
    setSiteDetails(true);
    setSection('sites');
    setSelected(undefined);
    setSearch('');
    setStatus('All');
    setEmployee(user.admin ? '' : user.id);
  }
  function allSites() {
    setSite('');
    setSiteDetails(false);
    setSection('sites');
    setSelected(undefined);
    setSearch('');
    setStatus('All');
    setEmployee(user.admin ? '' : user.id);
  }
  const detailSite = siteDetails ? projects.find((project) => project.id === site) : undefined;
  const siteModules = catalog.moduleDefinitions.filter((module) => can(site, module.key, 'view'));
  const creationSites = (module: Module) =>
    projects.filter(
      (project) =>
        project.status !== 'Archived' &&
        can(project.id, module, addAction(module)) &&
        (module !== 'documents' || folders.length > 0) &&
        (module !== 'drawings' || categories.length > 0),
    );
  const canCreate = (module: Module, projectId = site) =>
    creationSites(module).some((project) => !projectId || project.id === projectId);
  function selectSection(next: string) {
    setSection(next);
    setSelected(undefined);
    setSearch('');
    setStatus('All');
  }
  function edit(e?: Entry, module: Module = section) {
    if (e ? !entryCan(e, 'edit') : !canCreate(module)) {
      setError('Access denied');
      return;
    }
    const eligible = creationSites(module);
    const projectId = e?.projectId || site || (eligible.length === 1 ? eligible[0].id : '');
    const value = e ? input(e) : empty(projectId, module, catalog);
    if (!e && module === 'documents') value.category = folders[0] || '';
    if (!e && module === 'drawings') value.category = categories[0] || '';
    setDraft({
      id: e?.id,
      value,
      amount: e?.amount ? String(e.amount / 100) : '',
      rate: e?.rate ? String(e.rate / 100) : '',
      photos: [],
    });
  }
  const patch = (value: Partial<Input>) =>
    setDraft((d) => (d ? { ...d, value: { ...d.value, ...value } } : d));
  const field = (key: string, value: string) =>
    patch({ fields: { ...draft!.value.fields, [key]: value } });
  function editProject(p?: Project) {
    if (!user.admin) return;
    setProject({
      id: p?.id,
      value: p
        ? {
            name: p.name,
            location: p.location,
            description: p.description,
            status: p.status,
            start: p.start,
            end: p.end,
          }
        : {
            name: '',
            location: '',
            description: '',
            status: 'Active',
            start: today(),
            end: today(),
          },
      assigned: p ? people.filter((u) => u.projects.includes(p.id)).map((u) => u.id) : [],
    });
  }
  function addPhotos(files: File[]) {
    if (!draft || !files.length) return;
    if (draft.value.photos.length + draft.photos.length + files.length > 20) {
      setError('A record can contain up to 20 site photos.');
      return;
    }
    if (files.some((file) => file.size > 10485760)) {
      setError('Choose photos under 10 MB each.');
      return;
    }
    setError('');
    setDraft((current) =>
      current ? { ...current, photos: [...current.photos, ...files] } : current,
    );
  }
  async function saveEntry(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const d = draft;
    await run(async () => {
      if (!d.value.projectId) throw new Error('Choose a site before saving.');
      if (
        (!d.id && !canCreate(d.value.module, d.value.projectId)) ||
        !can(d.value.projectId, d.value.module, d.id ? 'edit' : addAction(d.value.module))
      )
        throw new Error('Access denied');
      const value = {
        ...d.value,
        amount: d.value.module === 'expense' ? paise(d.amount) : d.value.amount,
        rate: d.value.module === 'indent' ? paise(d.rate) : d.value.rate,
      };
      if (d.file) value.attachment = await upload(d.file, value);
      value.photos = [
        ...value.photos,
        ...(await Promise.all(d.photos.map((f) => upload(f, value)))),
      ];
      await command({ type: 'save', id: d.id, value });
      setSite(value.projectId);
      setDraft(undefined);
      setSelected(undefined);
    });
  }
  async function applyOperation(event: FormEvent) {
    event.preventDefault();
    if (!operation || !db) return;
    const op = operation;
    await run(async () => {
      const entry = db.entries.find((e) => e.id === op.id);
      if (!entry) throw new Error('Entry no longer exists');
      let body: Record<string, unknown> = { type: op.type, id: op.id };
      if (op.type === 'approve') body.reject = op.text;
      else if (op.type === 'order') body.vendor = op.text;
      else if (op.type === 'receive') {
        body.quantity = Number(op.text);
        if (op.file) body.attachment = await upload(op.file, entry);
      } else if (op.type === 'purchase') body.amount = paise(op.text);
      else if (op.type === 'revision') {
        if (!op.file) throw new Error('Choose a revision file');
        body.attachment = await upload(op.file, entry);
        body.gfc = op.gfc;
      } else {
        body.entity = 'entry';
        if (op.type === 'delete') body.reason = op.text;
      }
      await command(body);
      setOperation(undefined);
    });
  }
  const canExport =
    user.admin ||
    (rows.length > 0 &&
      rows.every((entry) => entryCan(entry, entry.module === 'expense' ? 'export' : 'share')));
  function exportCsv() {
    if (!canExport) {
      setError('Export access denied');
      return;
    }
    const quote = (s: unknown) =>
      `"${String(s ?? '')
        .replace(/^[=+@\-\t\r]/, "'$&")
        .replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' +
      [
        [
          'ID',
          'Site',
          'Module',
          'Title',
          'Date',
          'Status',
          'Amount INR',
          'Vendor',
          'Quantity',
          'Received',
          'Fields',
        ],
        ...rows.map((e) => [
          e.id,
          db?.projects.find((p) => p.id === e.projectId)?.name,
          e.module,
          e.title,
          e.date,
          e.status,
          (e.amount / 100).toFixed(2),
          e.vendor,
          e.quantity,
          e.received,
          JSON.stringify(e.fields),
        ]),
      ]
        .map((r) => r.map(quote).join(','))
        .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `ASCO-${section}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  return (
    <div className="page construction">
      <div className="heading">
        <div>
          <div className="eyebrow">SITE OPERATIONS</div>
          <h1>{detailSite ? detailSite.name : 'Construction workspace'}</h1>
          <p className="muted">
            {detailSite
              ? `${detailSite.id} - ${detailSite.location}`
              : 'Shared records, approvals, files and site activity.'}
          </p>
        </div>
        <div className="actions">
          {detailSite && <button onClick={allSites}>Back to all sites</button>}
          <button disabled={busy} onClick={() => void run(load)}>
            Refresh
          </button>
        </div>
      </div>
      {error && (
        <div role="alert" className="alert error">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="alert">
          {notice}
        </div>
      )}
      <label className="module-switcher">
        Module
        <select
          value={sections.some(([key]) => key === section) ? section : 'sites'}
          onChange={(event) => selectSection(event.target.value)}
        >
          {sections.map(([key, label]) => (
            <option key={key} value={key}>
              {key === 'sites' && detailSite ? 'Site overview' : label}
            </option>
          ))}
        </select>
      </label>
      <nav className="module-tabs" aria-label="Construction modules">
        {sections.map(([key, label]) => (
          <button
            key={key}
            className={section === key ? 'selected' : ''}
            aria-pressed={section === key}
            onClick={() => selectSection(key)}
          >
            {key === 'sites' && detailSite ? 'Site overview' : label}
          </button>
        ))}
      </nav>
      {!db ? (
        <p>Loading workspace…</p>
      ) : !sections.some(([key]) => key === section) ? (
        <p>Access changed. Choose an available module.</p>
      ) : (
        <>
          <div className="filters">
            <label>
              Site
              <select
                value={site}
                onChange={(ev) => {
                  setSite(ev.target.value);
                  if (!ev.target.value) setSiteDetails(false);
                  setSelected(undefined);
                  setEmployee(user.admin ? '' : user.id);
                }}
              >
                <option value="">All sites</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.status}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {section === 'sites' && detailSite ? (
            <section aria-label="Site details">
              <div className="heading">
                <h2>Site details</h2>
                <span className="badge">{detailSite.status}</span>
              </div>
              <dl className="form-grid">
                <div>
                  <dt>Location</dt>
                  <dd>{detailSite.location}</dd>
                </div>
                <div>
                  <dt>Schedule</dt>
                  <dd>
                    {detailSite.start} - {detailSite.end}
                  </dd>
                </div>
              </dl>
              {detailSite.description && <p>{detailSite.description}</p>}
              <h2>Site modules</h2>
              <p className="muted">
                Open a module to view records, or add details and upload files where your account
                allows it.
              </p>
              <div className="table-wrap responsive-register">
                <table role="table">
                  <thead>
                    <tr role="row">
                      <th scope="col" role="columnheader">
                        Module
                      </th>
                      <th scope="col" role="columnheader">
                        Records
                      </th>
                      <th scope="col" role="columnheader">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {siteModules.map((module) => (
                      <tr role="row" key={module.key}>
                        <td data-label="Module" role="cell">
                          <strong>{module.name}</strong>
                          {module.description && <small>{module.description}</small>}
                        </td>
                        <td data-label="Records" role="cell">
                          {
                            db.entries.filter(
                              (entry) =>
                                entry.projectId === site &&
                                entry.module === module.key &&
                                !entry.deletedAt &&
                                entryCan(entry, 'view'),
                            ).length
                          }
                        </td>
                        <td data-label="Actions" role="cell">
                          <div className="actions">
                            <button
                              onClick={() => {
                                setSection(module.key);
                                setSelected(undefined);
                                setSearch('');
                                setStatus('All');
                              }}
                            >
                              Open module
                            </button>
                            {canCreate(module.key) && (
                              <button
                                disabled={busy}
                                onClick={() => {
                                  setSection(module.key);
                                  edit(undefined, module.key);
                                }}
                              >
                                {addLabels[module.key] || 'Add record'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!siteModules.length && (
                <p>
                  No modules are enabled for your account at this site. Contact your administrator
                  for access.
                </p>
              )}
            </section>
          ) : section === 'sites' ? (
            <>
              <div className="heading">
                <h2>Site register</h2>
                {user.admin && (
                  <button className="primary" disabled={busy} onClick={() => editProject()}>
                    Create site
                  </button>
                )}
              </div>
              <div className="table-wrap responsive-register">
                <table role="table">
                  <thead>
                    <tr role="row">
                      <th scope="col" role="columnheader">
                        Site
                      </th>
                      <th scope="col" role="columnheader">
                        Location
                      </th>
                      <th scope="col" role="columnheader">
                        Dates
                      </th>
                      <th scope="col" role="columnheader">
                        Status
                      </th>
                      <th scope="col" role="columnheader">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {projects
                      .filter((p) => !site || p.id === site)
                      .map((p) => (
                        <tr role="row" key={p.id}>
                          <td data-label="Site" role="cell">
                            <button className="text" onClick={() => openSite(p.id)}>
                              {p.name}
                            </button>
                            <small>{p.id}</small>
                          </td>
                          <td data-label="Location" role="cell">
                            {p.location}
                          </td>
                          <td data-label="Dates" role="cell">
                            {p.start} — {p.end}
                          </td>
                          <td data-label="Status" role="cell">
                            {p.status}
                          </td>
                          <td data-label="Actions" role="cell">
                            <button className="open-site-button" onClick={() => openSite(p.id)}>
                              Open site
                            </button>
                            {user.admin && (
                              <button disabled={busy} onClick={() => editProject(p)}>
                                Edit / assignments
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : section === 'cash' ? (
            <>
              <h2>Petty cash</h2>
              <p className="muted">
                Choose a site and employee. Funding and recorded spending determine the balance.
              </p>
              <form
                onSubmit={(ev) => {
                  ev.preventDefault();
                  if (!user.admin) return;
                  void run(async () => {
                    await command({
                      type: 'allocate',
                      projectId: site,
                      employeeId: employee,
                      amount: paise(allocation),
                    });
                    setAllocation('');
                  });
                }}
                className="form-grid"
              >
                <label>
                  Employee
                  <select required value={employee} onChange={(ev) => setEmployee(ev.target.value)}>
                    <option value="">Choose employee</option>
                    {assigned.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} · {u.id}
                      </option>
                    ))}
                  </select>
                </label>
                {user.admin && (
                  <>
                    <label>
                      Amount ₹
                      <input
                        required
                        value={allocation}
                        inputMode="decimal"
                        onChange={(ev) => setAllocation(ev.target.value)}
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={busy || !site || !employee || currentSite?.status === 'Archived'}
                    >
                      Allocate funds
                    </button>
                  </>
                )}
              </form>
              {employee && (
                <>
                  <h3>Balance: {money(balance(employee))}</h3>
                  <div className="table-wrap responsive-register">
                    <table role="table">
                      <thead>
                        <tr role="row">
                          <th scope="col" role="columnheader">
                            Date
                          </th>
                          <th scope="col" role="columnheader">
                            Type
                          </th>
                          <th scope="col" role="columnheader">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody role="rowgroup">
                        {db.allocations
                          .filter((a) => a.projectId === site && a.employeeId === employee)
                          .map((a) => (
                            <tr role="row" key={a.id}>
                              <td data-label="Date" role="cell">
                                {new Date(a.date).toLocaleString('en-IN')}
                              </td>
                              <td data-label="Type" role="cell">
                                Allocation
                              </td>
                              <td data-label="Amount" role="cell">
                                {money(a.amount)}
                              </td>
                            </tr>
                          ))}
                        {db.entries
                          .filter(
                            (e) =>
                              e.projectId === site && e.pettyEmployee === employee && !e.deletedAt,
                          )
                          .map((e) => (
                            <tr role="row" key={e.id}>
                              <td data-label="Date" role="cell">
                                {e.date}
                              </td>
                              <td data-label="Type" role="cell">
                                {e.title} · {e.status}
                              </td>
                              <td data-label="Amount" role="cell">
                                − {money(e.amount)}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          ) : section === 'audit' ? (
            <>
              <h2>Site history</h2>
              <div className="table-wrap responsive-register">
                <table role="table">
                  <thead>
                    <tr role="row">
                      <th scope="col" role="columnheader">
                        When
                      </th>
                      <th scope="col" role="columnheader">
                        Actor
                      </th>
                      <th scope="col" role="columnheader">
                        Action
                      </th>
                      <th scope="col" role="columnheader">
                        Record
                      </th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {db.audit
                      .filter((a) => !site || a.projectId === site)
                      .map((a) => (
                        <tr role="row" key={a.id}>
                          <td data-label="When" role="cell">
                            {new Date(a.timestamp).toLocaleString('en-IN')}
                          </td>
                          <td data-label="Actor" role="cell">
                            {a.actorName}
                          </td>
                          <td data-label="Action" role="cell">
                            {a.action}
                          </td>
                          <td data-label="Record" role="cell">
                            {a.entityId}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              <div className="heading">
                <h2>{section === 'deleted' ? 'Deleted records' : labels[section as Module]}</h2>
                {section !== 'deleted' && canCreate(section) && (
                  <button className="primary" disabled={busy} onClick={() => edit()}>
                    {addLabels[section] || 'Add record'}
                  </button>
                )}
              </div>
              <div className="filters">
                <label>
                  Search
                  <input
                    value={search}
                    onChange={(ev) => setSearch(ev.target.value)}
                    placeholder="Title, vendor, ID or category"
                  />
                </label>
                <label>
                  Status
                  <select value={status} onChange={(ev) => setStatus(ev.target.value)}>
                    {[
                      'All',
                      'Waiting',
                      'Approved',
                      'Rejected',
                      'Ordered',
                      'Partially received',
                      'Received',
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                {canExport && <button onClick={exportCsv}>Export CSV</button>}
              </div>
              {section === 'expense' && (
                <p>
                  Total: <strong>{money(rows.reduce((n, e) => n + e.amount, 0))}</strong> ·
                  Approved:{' '}
                  {money(
                    rows.filter((e) => e.status === 'Approved').reduce((n, e) => n + e.amount, 0),
                  )}
                </p>
              )}
              <div className="table-wrap responsive-register">
                <table role="table">
                  <thead>
                    <tr role="row">
                      <th scope="col" role="columnheader">
                        Record
                      </th>
                      <th scope="col" role="columnheader">
                        Site / category
                      </th>
                      <th scope="col" role="columnheader">
                        Date
                      </th>
                      <th scope="col" role="columnheader">
                        Amount / quantity
                      </th>
                      <th scope="col" role="columnheader">
                        Status
                      </th>
                      <th scope="col" role="columnheader">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {rows.map((e) => (
                      <tr role="row" key={e.id}>
                        <td data-label="Record" role="cell">
                          <button className="text" onClick={() => setSelected(e.id)}>
                            {e.title}
                          </button>
                          <small>{e.id}</small>
                        </td>
                        <td data-label="Site / category" role="cell">
                          {db.projects.find((p) => p.id === e.projectId)?.name}
                          <small>{e.category}</small>
                        </td>
                        <td data-label="Date" role="cell">
                          {e.date}
                        </td>
                        <td data-label="Amount / quantity" role="cell">
                          {e.module === 'expense'
                            ? money(e.amount)
                            : e.module === 'indent'
                              ? `${e.received} / ${e.quantity} ${e.fields.unit}`
                              : '—'}
                        </td>
                        <td data-label="Status" role="cell">
                          <span className="badge">{e.deletedAt ? 'Deleted' : e.status}</span>
                        </td>
                        <td data-label="Actions" role="cell">
                          <button onClick={() => setSelected(e.id)}>Open</button>
                        </td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr role="row">
                        <td colSpan={6}>No records match these filters.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
      {e && (
        <div className="modal-backdrop">
          <section className="panel" role="dialog" aria-modal="true" aria-label="Record details">
            <header>
              <h2>{e.title}</h2>
              <button disabled={busy} onClick={() => setSelected(undefined)}>
                Close
              </button>
            </header>
            <div className="panel-body">
              <p>
                {e.id} · {e.date} · {e.status}
              </p>
              <p>{e.description}</p>
              <dl>
                {Object.entries(e.fields).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              {e.module === 'expense' && (
                <p>
                  {money(e.amount)} · {e.vendor} · {e.payment}
                  {e.pettyEmployee &&
                    ` · Petty cash: ${people.find((u) => u.id === e.pettyEmployee)?.name || e.pettyEmployee}`}
                </p>
              )}
              {e.module === 'indent' && (
                <p>
                  {e.received} / {e.quantity} {e.fields.unit} · Rate {money(e.rate)} · {e.vendor}
                  {e.linkedExpenseId && ` · Expense ${e.linkedExpenseId}`}
                </p>
              )}
              {e.module === 'drawings' && (
                <p>
                  {e.number} · Revision {e.revision} ·{' '}
                  {e.gfc ? 'Good for Construction' : 'For review'}
                </p>
              )}
              {e.rejectionReason && <p>Rejection: {e.rejectionReason}</p>}
              {!e.deletedAt && (
                <>
                  <h3>Files</h3>
                  {[
                    ...(e.attachment ? [e.attachment] : []),
                    ...e.photos,
                    ...e.revisions.flatMap((r) =>
                      r.attachment
                        ? [
                            {
                              ...r.attachment,
                              name: `R${r.revision} · ${r.attachment.name}`,
                            },
                          ]
                        : [],
                    ),
                  ].map((file, i) => (
                    <div key={i} className="actions">
                      {[
                        'application/pdf',
                        'image/jpeg',
                        'image/png',
                        'image/gif',
                        'image/webp',
                      ].includes(file.type) ? (
                        <button disabled={busy} onClick={() => void run(() => download(file))}>
                          {file.name}
                        </button>
                      ) : (
                        <span>{file.name}</span>
                      )}
                      {entryCan(e, 'share') && (
                        <button
                          disabled={busy}
                          onClick={() => void run(() => download(file, true))}
                        >
                          Download
                        </button>
                      )}
                    </div>
                  ))}
                </>
              )}
              <div className="actions">
                {e.deletedAt ? (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      setOperation({
                        type: 'restore',
                        id: e.id,
                        text: '',
                        gfc: false,
                      })
                    }
                  >
                    Restore record
                  </button>
                ) : (
                  <>
                    {e.status === 'Waiting' && (
                      <>
                        {entryCan(e, 'approve') && (
                          <>
                            <button
                              className="primary"
                              disabled={busy}
                              onClick={() => void run(() => command({ type: 'approve', id: e.id }))}
                            >
                              Approve
                            </button>
                            <button
                              disabled={busy}
                              onClick={() =>
                                setOperation({
                                  type: 'approve',
                                  id: e.id,
                                  text: '',
                                  gfc: false,
                                })
                              }
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {entryCan(e, 'edit') &&
                          !e.linkedIndentId &&
                          today() ===
                            new Intl.DateTimeFormat('en-CA', {
                              timeZone: 'Asia/Kolkata',
                            }).format(new Date(e.createdAt)) && (
                            <button disabled={busy} onClick={() => edit(e)}>
                              Edit record
                            </button>
                          )}
                      </>
                    )}
                    {user.admin && e.module === 'indent' && e.status === 'Approved' && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          setOperation({
                            type: 'order',
                            id: e.id,
                            text: e.vendor,
                            gfc: false,
                          })
                        }
                      >
                        Place order
                      </button>
                    )}
                    {entryCan(e, 'receive') &&
                      e.module === 'indent' &&
                      ['Ordered', 'Partially received'].includes(e.status) && (
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() =>
                            setOperation({
                              type: 'receive',
                              id: e.id,
                              text: '',
                              gfc: false,
                            })
                          }
                        >
                          Record receipt
                        </button>
                      )}
                    {user.admin &&
                      e.module === 'indent' &&
                      e.status === 'Received' &&
                      !e.linkedExpenseId && (
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() =>
                            setOperation({
                              type: 'purchase',
                              id: e.id,
                              text: '',
                              gfc: false,
                            })
                          }
                        >
                          Generate purchase expense
                        </button>
                      )}
                    {entryCan(e, 'upload') && e.module === 'drawings' && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          setOperation({
                            type: 'revision',
                            id: e.id,
                            text: '',
                            gfc: e.gfc,
                          })
                        }
                      >
                        Upload revision
                      </button>
                    )}
                    {entryCan(e, 'delete') && (
                      <button
                        className="danger"
                        disabled={busy}
                        onClick={() =>
                          setOperation({
                            type: 'delete',
                            id: e.id,
                            text: '',
                            gfc: false,
                          })
                        }
                      >
                        Delete record
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
      {draft &&
        (draft.id
          ? can(draft.value.projectId, draft.value.module, 'edit')
          : canCreate(draft.value.module, draft.value.projectId)) && (
          <div className="modal-backdrop">
            <section className="panel" role="dialog" aria-modal="true" aria-label="Record editor">
              <header>
                <h2>
                  {draft.id ? 'Edit' : 'Add'} {labels[draft.value.module]}
                </h2>
                <button disabled={busy} onClick={() => setDraft(undefined)}>
                  Close
                </button>
              </header>
              <form onSubmit={(ev) => void saveEntry(ev)}>
                <div className="panel-body" key={draft.value.projectId}>
                  <label>
                    Site
                    <select
                      required
                      value={draft.value.projectId}
                      disabled={!!draft.id}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          value: {
                            ...draft.value,
                            projectId: event.target.value,
                            pettyEmployee: undefined,
                            attachment: undefined,
                            photos: [],
                          },
                          file: undefined,
                          photos: [],
                        })
                      }
                    >
                      <option value="">Choose a site</option>
                      {(draft.id
                        ? projects.filter((project) => project.id === draft.value.projectId)
                        : creationSites(draft.value.module)
                      ).map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!draft.value.projectId && (
                    <p className="muted">
                      Choose the site this record belongs to before saving or uploading files.
                    </p>
                  )}
                  <label>
                    Title
                    <input
                      required
                      minLength={3}
                      maxLength={200}
                      value={draft.value.title}
                      onChange={(ev) => patch({ title: ev.target.value })}
                    />
                  </label>
                  <label>
                    Date
                    <input
                      required
                      type="date"
                      value={draft.value.date}
                      onChange={(ev) => patch({ date: ev.target.value })}
                    />
                  </label>
                  <label>
                    Description
                    <textarea
                      value={draft.value.description}
                      onChange={(ev) => patch({ description: ev.target.value })}
                    />
                  </label>
                  {draft.value.module === 'expense' && (
                    <>
                      <label>
                        Amount ₹
                        <input
                          required
                          inputMode="decimal"
                          value={draft.amount}
                          onChange={(ev) => setDraft({ ...draft, amount: ev.target.value })}
                        />
                      </label>
                      <label>
                        Vendor
                        <input
                          required
                          value={draft.value.vendor}
                          onChange={(ev) => patch({ vendor: ev.target.value })}
                        />
                      </label>
                      <label>
                        Category
                        <input
                          value={draft.value.category}
                          onChange={(ev) => patch({ category: ev.target.value })}
                        />
                      </label>
                      <label>
                        Payment
                        <select
                          value={draft.value.payment}
                          onChange={(ev) => patch({ payment: ev.target.value })}
                        >
                          {['UPI', 'Cash', 'Bank transfer', 'Cheque'].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Petty cash funding
                        <select
                          value={draft.value.pettyEmployee || ''}
                          onChange={(ev) => patch({ pettyEmployee: ev.target.value || undefined })}
                        >
                          <option value="">Not funded from petty cash</option>
                          {people
                            .filter(
                              (u) =>
                                u.active &&
                                (u.admin || u.projects.includes(draft.value.projectId)) &&
                                (user.admin || u.id === user.id),
                            )
                            .map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Receipt (optional)
                        <input
                          type="file"
                          disabled={!draft.value.projectId}
                          onChange={(ev) => setDraft({ ...draft, file: ev.target.files?.[0] })}
                        />
                      </label>
                      <CameraCapture
                        label="Take invoice photo"
                        disabled={busy || !draft.value.projectId}
                        onCapture={(file) =>
                          setDraft((current) => (current ? { ...current, file } : current))
                        }
                      />
                    </>
                  )}
                  {draft.value.module === 'dpr' && (
                    <>
                      {[
                        ['tomorrow', 'Work planned for tomorrow'],
                        ['skilled', 'Skilled labour'],
                        ['unskilled', 'Unskilled labour'],
                        ['weather', 'Weather'],
                        ['equipment', 'Equipment'],
                        ['consumed', 'Materials consumed'],
                        ['issues', 'Issues / delays'],
                        ['remarks', 'Remarks'],
                      ].map(([key, label]) => (
                        <label key={key}>
                          {label}
                          <input
                            required={['tomorrow', 'skilled', 'unskilled'].includes(key)}
                            value={draft.value.fields[key] || ''}
                            onChange={(ev) => field(key, ev.target.value)}
                          />
                        </label>
                      ))}
                    </>
                  )}
                  {draft.value.module === 'indent' && (
                    <>
                      <label>
                        Quantity
                        <input
                          required
                          type="number"
                          min="0.000001"
                          step="any"
                          value={draft.value.quantity || ''}
                          onChange={(ev) => patch({ quantity: Number(ev.target.value) })}
                        />
                      </label>
                      <label>
                        Rate ₹
                        <input
                          required
                          inputMode="decimal"
                          value={draft.rate}
                          onChange={(ev) => setDraft({ ...draft, rate: ev.target.value })}
                        />
                      </label>
                      {[
                        ['unit', 'Unit'],
                        ['required', 'Required date'],
                        ['priority', 'Priority'],
                      ].map(([key, label]) => (
                        <label key={key}>
                          {label}
                          <input
                            required
                            type={key === 'required' ? 'date' : 'text'}
                            value={draft.value.fields[key] || ''}
                            onChange={(ev) => field(key, ev.target.value)}
                          />
                        </label>
                      ))}
                    </>
                  )}
                  {['dpr', 'indent'].includes(draft.value.module) && (
                    <div className="site-photo-inputs">
                      <label>
                        Site photos (up to 20)
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={busy || !draft.value.projectId}
                          onChange={(event) => {
                            addPhotos(Array.from(event.target.files || []));
                            event.target.value = '';
                          }}
                        />
                      </label>
                      <CameraCapture
                        disabled={
                          busy ||
                          !draft.value.projectId ||
                          draft.value.photos.length + draft.photos.length >= 20
                        }
                        label="Take site photo"
                        onCapture={(file) => addPhotos([file])}
                      />
                      {draft.photos.length > 0 && (
                        <ul className="selected-photos">
                          {draft.photos.map((file, index) => (
                            <li key={`${index}-${file.name}`}>
                              <span>{file.name}</span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setDraft((current) =>
                                    current
                                      ? {
                                          ...current,
                                          photos: current.photos.filter((_, i) => i !== index),
                                        }
                                      : current,
                                  )
                                }
                              >
                                Remove photo
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {['documents', 'drawings'].includes(draft.value.module) && (
                    <>
                      <label>
                        Category
                        <select
                          value={draft.value.category}
                          onChange={(ev) => patch({ category: ev.target.value })}
                        >
                          {(draft.value.module === 'documents' ? folders : categories).map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        File (maximum 10 MB)
                        <input
                          required={!draft.value.attachment && !draft.file}
                          type="file"
                          disabled={!draft.value.projectId}
                          onChange={(ev) => setDraft({ ...draft, file: ev.target.files?.[0] })}
                        />
                      </label>
                      <CameraCapture
                        label={
                          draft.value.module === 'drawings'
                            ? 'Photograph drawing'
                            : 'Take document photo'
                        }
                        disabled={busy || !draft.value.projectId}
                        onCapture={(file) =>
                          setDraft((current) => (current ? { ...current, file } : current))
                        }
                      />
                    </>
                  )}
                  {draft.value.module === 'drawings' && (
                    <>
                      <label>
                        Drawing number
                        <input
                          required
                          value={draft.value.number}
                          onChange={(ev) => patch({ number: ev.target.value })}
                        />
                      </label>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={draft.value.gfc}
                          onChange={(ev) => patch({ gfc: ev.target.checked })}
                        />
                        Good for Construction
                      </label>
                    </>
                  )}
                  {draft.value.module.startsWith('custom-') && (
                    <>
                      <label>
                        Attachment (optional, maximum 10 MB)
                        <input
                          type="file"
                          disabled={!draft.value.projectId}
                          onChange={(ev) => setDraft({ ...draft, file: ev.target.files?.[0] })}
                        />
                      </label>
                      <CameraCapture
                        disabled={busy || !draft.value.projectId}
                        onCapture={(file) =>
                          setDraft((current) => (current ? { ...current, file } : current))
                        }
                      />
                    </>
                  )}
                  {draft.file && <p role="status">New attachment: {draft.file.name}</p>}
                  {draft.value.attachment && <p>Current file: {draft.value.attachment.name}</p>}
                  <p className="muted">
                    {draft.value.photos.length} saved photos · {draft.photos.length} new photos
                  </p>
                  {error && (
                    <div role="alert" className="alert error">
                      {error}
                    </div>
                  )}
                </div>
                <footer>
                  <button type="button" disabled={busy} onClick={() => setDraft(undefined)}>
                    Cancel
                  </button>
                  <button className="primary" disabled={busy}>
                    {busy ? 'Saving…' : 'Save record'}
                  </button>
                </footer>
              </form>
            </section>
          </div>
        )}
      {user.admin && project && (
        <div className="modal-backdrop">
          <section className="panel" role="dialog" aria-modal="true" aria-label="Site editor">
            <header>
              <h2>{project.id ? 'Edit site' : 'Create site'}</h2>
              <button disabled={busy} onClick={() => setProject(undefined)}>
                Close
              </button>
            </header>
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                void run(async () => {
                  await command({ type: 'project', ...project });
                  setProject(undefined);
                });
              }}
            >
              <div className="panel-body">
                {(['name', 'location', 'description', 'start', 'end'] as const).map((key) => (
                  <label key={key}>
                    {key}
                    <input
                      required={key !== 'description'}
                      type={key === 'start' || key === 'end' ? 'date' : 'text'}
                      value={project.value[key]}
                      onChange={(ev) =>
                        setProject({
                          ...project,
                          value: { ...project.value, [key]: ev.target.value },
                        })
                      }
                    />
                  </label>
                ))}
                <label>
                  Status
                  <select
                    value={project.value.status}
                    onChange={(ev) =>
                      setProject({
                        ...project,
                        value: {
                          ...project.value,
                          status: ev.target.value as Project['status'],
                        },
                      })
                    }
                  >
                    {['Active', 'Completed', 'Archived'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <h3>Assigned employees</h3>
                {people
                  .filter((u) => u.active && !u.deletedAt)
                  .map((u) => (
                    <label key={u.id} className="check">
                      <input
                        type="checkbox"
                        checked={project.assigned.includes(u.id)}
                        onChange={() =>
                          setProject({
                            ...project,
                            assigned: project.assigned.includes(u.id)
                              ? project.assigned.filter((id) => id !== u.id)
                              : [...project.assigned, u.id],
                          })
                        }
                      />
                      {u.name}
                    </label>
                  ))}
                {error && (
                  <div role="alert" className="alert error">
                    {error}
                  </div>
                )}
              </div>
              <footer>
                <button type="button" disabled={busy} onClick={() => setProject(undefined)}>
                  Cancel
                </button>
                <button className="primary" disabled={busy}>
                  Save site
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
      {operation &&
        (['order', 'purchase', 'restore'].includes(operation.type)
          ? user.admin
          : !!db?.entries.some(
              (entry) =>
                entry.id === operation.id &&
                entryCan(
                  entry,
                  (
                    {
                      approve: 'approve',
                      receive: 'receive',
                      revision: 'upload',
                      delete: 'delete',
                    } as Record<string, Action>
                  )[operation.type],
                ),
            )) && (
          <div className="modal-backdrop">
            <section
              className="dialog"
              role="dialog"
              aria-modal="true"
              aria-label="Confirm record action"
            >
              <h2>
                {
                  (
                    {
                      approve: 'Reject record',
                      order: 'Place order',
                      receive: 'Record receipt',
                      purchase: 'Generate purchase expense',
                      revision: 'Upload drawing revision',
                      delete: 'Delete record',
                      restore: 'Restore record',
                    } as Record<string, string>
                  )[operation.type]
                }
              </h2>
              <p>{operation.id}</p>
              <form onSubmit={(ev) => void applyOperation(ev)}>
                {!['revision', 'restore'].includes(operation.type) && (
                  <label>
                    {
                      (
                        {
                          approve: 'Rejection reason',
                          order: 'Vendor',
                          receive: 'Received quantity',
                          purchase: 'Actual amount ₹',
                          delete: 'Deletion reason',
                        } as Record<string, string>
                      )[operation.type]
                    }
                    <input
                      required={operation.type !== 'delete'}
                      value={operation.text}
                      onChange={(ev) => setOperation({ ...operation, text: ev.target.value })}
                    />
                  </label>
                )}
                {['receive', 'revision'].includes(operation.type) && (
                  <>
                    <label>
                      File
                      <input
                        required={operation.type === 'revision' && !operation.file}
                        type="file"
                        onChange={(ev) =>
                          setOperation({ ...operation, file: ev.target.files?.[0] })
                        }
                      />
                    </label>
                    <CameraCapture
                      disabled={busy}
                      label="Take attachment photo"
                      onCapture={(file) =>
                        setOperation((current) => (current ? { ...current, file } : current))
                      }
                    />
                    {operation.file && (
                      <p role="status">Selected attachment: {operation.file.name}</p>
                    )}
                  </>
                )}
                {operation.type === 'revision' && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={operation.gfc}
                      onChange={(ev) => setOperation({ ...operation, gfc: ev.target.checked })}
                    />
                    Good for Construction
                  </label>
                )}
                {operation.type === 'restore' && (
                  <p>The record retains its original ID and history.</p>
                )}
                {error && (
                  <div role="alert" className="alert error">
                    {error}
                  </div>
                )}
                <div className="actions">
                  <button type="button" disabled={busy} onClick={() => setOperation(undefined)}>
                    Cancel
                  </button>
                  <button className="primary" disabled={busy}>
                    {busy ? 'Saving…' : 'Confirm'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
    </div>
  );
}

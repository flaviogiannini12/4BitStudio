import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Copy, Eye, EyeOff, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import { cloudEnabled, supabase } from '../lib/supabase'
import { closeWithAutosave, formSnapshot } from '../lib/closeAutosave'
import { isMobileClientReadOnly } from '../lib/mobileReadOnly'

interface AccessRow {
  id: string
  client_id: string | null
  category: string
  service: string
  scope_label: string
  username: string
  password: string
  notes: string
  created_at: string
}

export function ClientAccessSection({ clientId }: { clientId: string }) {
  const [rows, setRows] = useState<AccessRow[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<AccessRow | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving,setSaving]=useState(false)
  const saveLock=useRef(false)
  const formRef=useRef<HTMLFormElement>(null)
  const baseline=useRef('')
  const [visible, setVisible] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)

  async function load() {
    if (!supabase) {
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error } = await supabase.rpc('list_access_credentials', { p_client_id: clientId, p_internal_only: false })
    if (error) setError(error.message)
    else setRows((data ?? []).filter((x: AccessRow) => x.client_id === clientId))
    setLoading(false)
  }

  useEffect(() => {
    void load()
    const refresh = () => { void load() }
    window.addEventListener('4bit:access-refresh', refresh)
    return () => window.removeEventListener('4bit:access-refresh', refresh)
  }, [clientId])

  function openNew() {
    setEditing(null)
    setFormOpen(true)
    setError(null)
  }

  function openEdit(row: AccessRow) {
    if(isMobileClientReadOnly()) return
    setEditing(row)
    setFormOpen(true)
    setError(null)
  }

  useEffect(()=>{if(formOpen)baseline.current=formSnapshot(formRef.current)},[formOpen,editing?.id])
  function closeEditor(){
    if(saveLock.current || saving) return
    closeWithAutosave(formRef.current,baseline.current,formSnapshot(formRef.current),()=>{setFormOpen(false);setEditing(null)})
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (editing && isMobileClientReadOnly()) return
    if (!supabase || saveLock.current || saving) return
    saveLock.current=true
    setSaving(true);setError(null)
    const fd = new FormData(e.currentTarget)
    try{
    const { error } = await supabase.rpc('upsert_access_credential', {
      p_id: editing?.id ?? null,
      p_client_id: clientId,
      p_category: editing?.category ?? '',
      p_service: String(fd.get('service') ?? ''),
      p_scope_label: editing?.scope_label ?? '',
      p_username: String(fd.get('username') ?? ''),
      p_password: String(fd.get('password') ?? ''),
      p_notes: String(fd.get('notes') ?? ''),
    })
    if (error) {
      setError(error.message)
      return
    }
    setFormOpen(false)
    setEditing(null)
    await load()
    }catch(cause){setError(cause instanceof Error?cause.message:'Salvataggio automatico non riuscito.')}
    finally{saveLock.current=false;setSaving(false)}
  }

  async function remove(id: string) {
    if (isMobileClientReadOnly()) return
    if (!supabase || !window.confirm('Eliminare questo accesso?')) return
    const { error } = await supabase.rpc('delete_access_credential', { p_id: id })
    if (error) setError(error.message)
    else await load()
  }

  async function copy(value: string) {
    if (value) await navigator.clipboard.writeText(value)
  }

  return <section className="section-block compact-block client-access-block">
    <div className="section-heading">
      <div><p className="eyebrow">Riservato</p><h2>Account e password</h2></div>
      {cloudEnabled && <button className="secondary-button" disabled={formOpen || saving} onClick={openNew}><Plus size={14}/> Nuovo accesso</button>}
    </div>

    {!cloudEnabled && <div className="access-cloud-note">Gli accessi con password sono disponibili quando il gestionale è collegato a Supabase: non vengono salvati in chiaro nel browser.</div>}

    {formOpen && cloudEnabled && <form ref={formRef} key={editing?.id ?? 'new'} className="access-form" onSubmit={submit}>
      <div className="access-form-title">{editing ? 'Modifica accesso' : 'Nuovo accesso'}</div>
      <label className="form-field"><span>Servizio</span><input className="field" name="service" defaultValue={editing?.service ?? ''} placeholder="Aruba, Gmail, Instagram…" required/></label>
      <div className="field-grid two">
        <label className="form-field"><span>Account / username</span><input className="field" name="username" defaultValue={editing?.username ?? ''} autoComplete="off"/></label>
        <label className="form-field"><span>Password</span><input className="field" name="password" type="password" autoComplete="new-password" placeholder={editing?.password ? 'Lascia vuoto per non cambiarla' : ''}/></label>
      </div>
      <label className="form-field"><span>Note</span><input className="field" name="notes" defaultValue={editing?.notes ?? ''}/></label>
      <div className="access-form-actions"><button type="button" className="secondary-button" disabled={saving} onClick={closeEditor}>{saving?'Salvataggio…':'Chiudi'}</button></div>
    </form>}

    {error && <div className="alert error">{error}</div>}
    {loading ? <div className="empty-inline">Caricamento accessi…</div> :
      <div className="access-list">
        {rows.map(row => <article key={row.id} className="access-row">
          <div className="access-icon"><KeyRound size={15}/></div>
          <div className="access-main"><strong>{row.service || 'Accesso'}</strong>{row.notes && <small>{row.notes}</small>}</div>
          <div className="access-value"><span>Account</span><b>{row.username || '—'}</b><button onClick={() => void copy(row.username)}><Copy size={12}/></button></div>
          <div className="access-value"><span>Password</span><b>{row.password ? (visible[row.id] ? row.password : '••••••••••') : 'Da inserire'}</b>{row.password && <><button onClick={() => setVisible(v => ({...v,[row.id]:!v[row.id]}))}>{visible[row.id] ? <EyeOff size={12}/> : <Eye size={12}/>}</button><button onClick={() => void copy(row.password)}><Copy size={12}/></button></>}</div>
          <div className="access-row-actions"><button className="icon-button tiny" disabled={formOpen || saving} onClick={() => openEdit(row)}><Pencil size={13}/></button><button className="icon-button tiny" onClick={() => void remove(row.id)}><Trash2 size={13}/></button></div>
        </article>)}
        {cloudEnabled && !rows.length && <div className="empty-inline">Nessun accesso registrato.</div>}
      </div>}
  </section>
}

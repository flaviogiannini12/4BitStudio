import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Copy, Eye, EyeOff, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import { cloudEnabled, supabase } from '../lib/supabase'
import { closeWithAutosave, formSnapshot } from '../lib/closeAutosave'

interface AccessRow {
  id: string
  category: string
  service: string
  scope_label: string
  username: string
  password: string
  notes: string
}

export function StudioAccessSection() {
  const [rows, setRows] = useState<AccessRow[]>([])
  const [formOpen, setFormOpen] = useState(false)
  const [saving,setSaving]=useState(false)
  const saveLock=useRef(false)
  const formRef=useRef<HTMLFormElement>(null)
  const baseline=useRef('')
  const [editing, setEditing] = useState<AccessRow | null>(null)
  const [visible, setVisible] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)

  async function load() {
    if (!supabase) return
    const { data, error } = await supabase.rpc('list_access_credentials', { p_client_id: null, p_internal_only: true })
    if (error) setError(error.message)
    else setRows(data ?? [])
  }

  useEffect(() => {
    void load()
    const refresh = () => { void load() }
    window.addEventListener('4bit:access-refresh', refresh)
    return () => window.removeEventListener('4bit:access-refresh', refresh)
  }, [])

  useEffect(()=>{if(formOpen)baseline.current=formSnapshot(formRef.current)},[formOpen,editing?.id])
  function closeEditor(){
    if(saveLock.current || saving) return
    closeWithAutosave(formRef.current,baseline.current,formSnapshot(formRef.current),()=>{setFormOpen(false);setEditing(null)})
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase || saveLock.current || saving) return
    saveLock.current=true
    setSaving(true);setError(null)
    const fd = new FormData(e.currentTarget)
    try{
    const { error } = await supabase.rpc('upsert_access_credential', {
      p_id: editing?.id ?? null,
      p_client_id: null,
      p_category: editing?.category || 'Interno',
      p_service: String(fd.get('service') ?? ''),
      p_scope_label: editing?.scope_label || '4Bit Studio',
      p_username: String(fd.get('username') ?? ''),
      p_password: String(fd.get('password') ?? ''),
      p_notes: String(fd.get('notes') ?? ''),
    })
    if (error) return setError(error.message)
    setFormOpen(false)
    setEditing(null)
    await load()
    }catch(cause){setError(cause instanceof Error?cause.message:'Salvataggio automatico non riuscito.')}
    finally{saveLock.current=false;setSaving(false)}
  }

  async function remove(id: string) {
    if (!supabase || !window.confirm('Eliminare questo accesso interno?')) return
    const { error } = await supabase.rpc('delete_access_credential', { p_id: id })
    if (error) setError(error.message)
    else await load()
  }

  return <section className="section-block compact-block studio-access-block">
    <div className="section-heading">
      <div><p className="eyebrow">Riservato</p><h2>Accessi 4Bit Studio</h2></div>
      {cloudEnabled && <button className="secondary-button" disabled={formOpen || saving} onClick={() => { setEditing(null); setFormOpen(true) }}><Plus size={14}/> Nuovo accesso</button>}
    </div>

    {!cloudEnabled && <div className="access-cloud-note">Le password non vengono salvate nel localStorage. Collega Supabase per usare il Vault sicuro.</div>}

    {formOpen && cloudEnabled && <form ref={formRef} key={editing?.id ?? 'new'} className="access-form" onSubmit={submit}>
      <div className="access-form-title">{editing ? 'Modifica accesso' : 'Nuovo accesso'}</div>
      <div className="field-grid two">
        <label className="form-field"><span>Servizio</span><input className="field" name="service" defaultValue={editing?.service ?? ''} required/></label>
        <label className="form-field"><span>Account / username</span><input className="field" name="username" defaultValue={editing?.username ?? ''} autoComplete="off"/></label>
      </div>
      <div className="field-grid two">
        <label className="form-field"><span>Password</span><input className="field" name="password" type="password" autoComplete="new-password" placeholder={editing?.password ? 'Lascia vuoto per non cambiarla' : ''}/></label>
        <label className="form-field"><span>Note</span><input className="field" name="notes" defaultValue={editing?.notes ?? ''}/></label>
      </div>
      <div className="access-form-actions"><button type="button" className="secondary-button" disabled={saving} onClick={closeEditor}>{saving?'Salvataggio…':'Chiudi'}</button></div>
    </form>}

    {error && <div className="alert error">{error}</div>}
    <div className="access-list">
      {rows.map(row => <article className="access-row" key={row.id}>
        <div className="access-icon"><KeyRound size={15}/></div>
        <div className="access-main"><strong>{row.service}</strong><small>{row.scope_label}{row.notes ? ' · ' + row.notes : ''}</small></div>
        <div className="access-value"><span>Account</span><b>{row.username || '—'}</b><button onClick={() => void navigator.clipboard.writeText(row.username)}><Copy size={12}/></button></div>
        <div className="access-value"><span>Password</span><b>{row.password ? (visible[row.id] ? row.password : '••••••••••') : 'Da inserire'}</b>{row.password && <><button onClick={() => setVisible(v => ({...v,[row.id]:!v[row.id]}))}>{visible[row.id] ? <EyeOff size={12}/> : <Eye size={12}/>}</button><button onClick={() => void navigator.clipboard.writeText(row.password)}><Copy size={12}/></button></>}</div>
        <div className="access-row-actions"><button className="icon-button tiny" disabled={formOpen || saving} onClick={() => {setEditing(row);setFormOpen(true)}}><Pencil size={13}/></button><button className="icon-button tiny" onClick={() => void remove(row.id)}><Trash2 size={13}/></button></div>
      </article>)}
    </div>
  </section>
}

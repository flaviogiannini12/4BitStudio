import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Copy, Eye, EyeOff, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import { cloudEnabled, supabase } from '../lib/supabase'
import { useCredentialAutosave } from '../lib/useCredentialAutosave'

interface AccessRow {
  id: string
  category: string
  service: string
  scope_label: string
  username: string
  password: string
  notes: string
}

export function StudioAccessSection({hideCreate=false,refreshSignal=0}:{hideCreate?:boolean;refreshSignal?:number}={}) {
  const [rows, setRows] = useState<AccessRow[]>([])
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width:760px)').matches)
  const [expanded, setExpanded] = useState(false)
  const collapseAfterSave = useRef(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AccessRow | null>(null)
  const [visible, setVisible] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const query = window.matchMedia('(max-width:760px)')
    const update = () => setIsMobile(query.matches)
    query.addEventListener('change', update)
    update()
    return () => query.removeEventListener('change', update)
  }, [])

  // On desktop the complete vault is always visible, as in the original layout.
  // Keep the content open if the viewport changes while an edit is in progress.
  const panelOpen = !isMobile || expanded || formOpen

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
  }, [refreshSignal])

  const {formRef,saving,schedule,save}=useCredentialAutosave(formOpen,editing?.id??null,async(id,fd)=>{
    if(!supabase) throw new Error('Connessione non disponibile.')
    const {data,error}=await supabase.rpc('upsert_access_credential',{
      p_id:id,
      p_client_id:null,
      p_category:editing?.category || 'Interno',
      p_service:String(fd.get('service')??''),
      p_scope_label:editing?.scope_label || '4Bit Studio',
      p_username:String(fd.get('username')??''),
      p_password:String(fd.get('password')??''),
      p_notes:String(fd.get('notes')??''),
    })
    if(error) throw new Error(error.message)
    if(typeof data!=='string' || !data) throw new Error('Salvataggio non confermato dal server.')
    return data
  },()=>{
    setFormOpen(false)
    setEditing(null)
    if(collapseAfterSave.current){
      collapseAfterSave.current=false
      setVisible({})
      setExpanded(false)
    }
  },setError,load)
  function closeEditor(){collapseAfterSave.current=false;void save(true)}
  function toggleExpanded(){
    if(!panelOpen){setExpanded(true);return}
    if(formOpen){collapseAfterSave.current=true;void save(true);return}
    setVisible({})
    setExpanded(false)
  }

  async function remove(id: string) {
    if (!supabase || !window.confirm('Eliminare questo accesso interno?')) return
    const { error } = await supabase.rpc('delete_access_credential', { p_id: id })
    if (error) setError(error.message)
    else await load()
  }

  return <section className="section-block compact-block studio-access-block">
    <div className={isMobile?`section-heading studio-access-heading${panelOpen?' is-expanded':''}`:'section-heading'}>
      {isMobile
        ? <h2 className="studio-access-title-wrap"><button type="button" className="studio-access-toggle" aria-expanded={panelOpen} aria-controls="studio-access-panel" onClick={toggleExpanded}><span>Accessi 4Bit Studio</span><ChevronDown size={20} aria-hidden="true"/></button></h2>
        : <div><p className="eyebrow">Riservato</p><h2>Accessi 4Bit Studio</h2></div>}
      {!hideCreate && panelOpen && cloudEnabled && <button className="secondary-button" disabled={formOpen || saving} onClick={() => { setEditing(null); setFormOpen(true) }}><Plus size={14}/> Nuovo accesso</button>}
    </div>
    <div id="studio-access-panel" hidden={!panelOpen}>
    {panelOpen && <>
    {!cloudEnabled && <div className="access-cloud-note">Le password non vengono salvate nel localStorage. Collega Supabase per usare il Vault sicuro.</div>}

    {formOpen && cloudEnabled && <form ref={formRef} key={editing?.id ?? 'new'} className="access-form" onChange={schedule} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))void save()}} onSubmit={event=>{event.preventDefault();closeEditor()}}>
      <div className="access-form-title">{editing ? 'Modifica accesso' : 'Nuovo accesso'}</div>
      <div className="field-grid two">
        <label className="form-field"><span>Servizio</span><input className="field" name="service" defaultValue={editing?.service ?? ''} required/></label>
        <label className="form-field"><span>Account / username</span><input className="field" name="username" defaultValue={editing?.username ?? ''} autoComplete="off"/></label>
      </div>
      <div className="field-grid two">
        <label className="form-field"><span>Password</span><input className="field" name="password" type="password" autoComplete="new-password" placeholder={editing?.password ? 'Lascia vuoto per non cambiarla' : ''}/></label>
        <label className="form-field"><span>Note</span><input className="field" name="notes" defaultValue={editing?.notes ?? ''}/></label>
      </div>
      <div className="access-form-actions"><button type="button" className="secondary-button" onClick={closeEditor}>{saving?'Salvataggio…':'Chiudi'}</button></div>
    </form>}

    {error && <div className="alert error">{error}</div>}
    <div className="access-list">
      {rows.map(row => <article className="access-row" key={row.id}>
        <div className="access-icon"><KeyRound size={15}/></div>
        <div className="access-main"><strong>{row.service}</strong><small>{row.scope_label}{row.notes ? ' · ' + row.notes : ''}</small></div>
        <div className="access-value"><span>Account</span><b>{row.username || '—'}</b><button onClick={() => void navigator.clipboard.writeText(row.username)}><Copy size={12}/></button></div>
        <div className="access-value"><span>Password</span><b>{row.password ? (visible[row.id] ? row.password : '••••••••••') : 'Da inserire'}</b>{row.password && <><button onClick={() => setVisible(v => ({...v,[row.id]:!v[row.id]}))}>{visible[row.id] ? <EyeOff size={12}/> : <Eye size={12}/>}</button><button onClick={() => void navigator.clipboard.writeText(row.password)}><Copy size={12}/></button></>}</div>
        <div className="access-row-actions"><button className="icon-button tiny" disabled={formOpen || saving} onClick={() => {setEditing(row);setFormOpen(true)}}><Pencil size={13}/></button><button className="icon-button tiny" disabled={formOpen || saving} onClick={() => void remove(row.id)}><Trash2 size={13}/></button></div>
      </article>)}
      {cloudEnabled && !rows.length && <div className="empty-inline">Nessun accesso interno registrato.</div>}
    </div>
    </>}
    </div>
  </section>
}

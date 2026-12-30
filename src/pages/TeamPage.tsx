import { useEffect, useRef, useState } from 'react'
import { ArrowRight, KeyRound } from 'lucide-react'
import { StudioAccessSection } from '../components/StudioAccessSection'
import { ClientAccessSection } from '../components/ClientAccessSection'
import { ClientLogo } from '../components/ClientLogo'
import { Modal } from '../components/Modal'
import { cloudEnabled, supabase } from '../lib/supabase'
import { useCredentialAutosave } from '../lib/useCredentialAutosave'
import type { Client, StudioData } from '../types/studio'
import './PasswordPage.css'

export function TeamPage({data,createSignal}:{data:StudioData;createSignal:number}) {
  const [counts,setCounts]=useState<Record<string,number>>({})
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState<string|null>(null)
  const [selectedClient,setSelectedClient]=useState<Client|null>(null)
  const [newOpen,setNewOpen]=useState(false)
  const [refreshSignal,setRefreshSignal]=useState(0)
  const lastCreateSignal=useRef(createSignal)
  const requestId=useRef(0)
  useEffect(()=>{
    if(createSignal!==lastCreateSignal.current){
      lastCreateSignal.current=createSignal
      if(!selectedClient && cloudEnabled)setNewOpen(true)
    }
  },[createSignal,selectedClient])
  async function loadCounts(){
    const id=++requestId.current
    if(!supabase){setLoading(false);return}
    const {data:rows,error:loadError}=await supabase.rpc('list_access_credentials',{p_client_id:null,p_internal_only:false}).select('client_id')
    if(id!==requestId.current)return
    if(loadError){setError(loadError.message);setLoading(false);return}
    const next:Record<string,number>={}
    for(const row of (rows??[]) as {client_id:string|null}[]){
      if(row.client_id)next[row.client_id]=(next[row.client_id]??0)+1
    }
    setCounts(next);setError(null);setLoading(false)
  }
  useEffect(()=>{
    void loadCounts()
    const refresh=()=>void loadCounts()
    window.addEventListener('4bit:access-refresh',refresh)
    return ()=>{requestId.current++;window.removeEventListener('4bit:access-refresh',refresh)}
  },[])
  const clients=[...data.clients].filter(client=>(counts[client.id]??0)>0).sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0))
  function refreshAll(){void loadCounts();setRefreshSignal(value=>value+1)}
  return <div className="team-page-stack password-page-stack">
    <StudioAccessSection hideCreate refreshSignal={refreshSignal}/>
    <section className="section-block password-client-section">
      <div className="section-heading responsive-heading"><h2>Password clienti</h2><span className="counter-pill">{clients.length}</span></div>
      {error && <div className="alert error">{error} <button type="button" className="secondary-button compact" onClick={()=>void loadCounts()}>Riprova</button></div>}
      {loading ? <div className="empty-inline">Caricamento accessi…</div> : <div className="password-client-grid">
        {clients.map(client=><button type="button" key={client.id} className="client-status-card password-client-card" onClick={()=>setSelectedClient(client)}>
          <div className="client-card-top"><KeyRound size={14}/><span>{counts[client.id]} {counts[client.id]===1?'accesso':'accessi'}</span><ArrowRight size={15}/></div>
          <div className="home-client-title"><ClientLogo name={client.name} logoUrl={client.logoUrl}/><h3>{client.name}</h3></div>
        </button>)}
        {!clients.length && !error && <div className="empty-inline">Nessun accesso cliente registrato.</div>}
      </div>}
    </section>
    {selectedClient && <ClientAccessSection key={selectedClient.id} clientId={selectedClient.id} modalTitle={selectedClient.name} onClose={()=>setSelectedClient(null)} onChanged={()=>void loadCounts()}/>}
    {newOpen && <NewPasswordModal clients={data.clients} onClose={()=>setNewOpen(false)} onSaved={refreshAll}/>}
  </div>
}

function NewPasswordModal({clients,onClose,onSaved}:{clients:Client[];onClose:()=>void;onSaved:()=>void}) {
  const [error,setError]=useState<string|null>(null)
  const [target,setTarget]=useState('')
  const [targetLocked,setTargetLocked]=useState(false)
  const ordered=[...clients].sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0))
  const {formRef,saving,schedule,save}=useCredentialAutosave(true,null,async(id,fd)=>{
    if(!supabase)throw new Error('Connessione non disponibile.')
    const selected=String(fd.get('target')??'')
    if(!selected)throw new Error('Seleziona il cliente o 4Bit Studio.')
    const internal=selected==='__internal'
    const {data,error}=await supabase.rpc('upsert_access_credential',{
      p_id:id,p_client_id:internal?null:selected,p_category:internal?'Interno':'',
      p_service:String(fd.get('service')??''),p_scope_label:internal?'4Bit Studio':'',
      p_username:String(fd.get('username')??''),p_password:String(fd.get('password')??''),p_notes:String(fd.get('notes')??''),
    })
    if(error)throw new Error(error.message)
    if(typeof data!=='string'||!data)throw new Error('Salvataggio non confermato dal server.')
    return data
  },onClose,setError,async()=>{setTargetLocked(true);onSaved()})
  function close(){void save(true)}
  const lock=saving||targetLocked
  return <Modal title="Nuova password" onClose={close}>
    <form className="modal-form new-password-form" ref={formRef} onChange={schedule} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))void save()}} onSubmit={event=>{event.preventDefault();close()}}>
      <label className="form-field"><span>Destinazione</span><select className="field" name={lock?undefined:'target'} required={!lock} value={target} disabled={lock} onChange={event=>setTarget(event.currentTarget.value)}>
        <option value="" disabled>Seleziona…</option><option value="__internal">4Bit Studio / Interno</option>
        {ordered.map(client=><option key={client.id} value={client.id}>{client.name}</option>)}
      </select>{lock && <input type="hidden" name="target" value={target}/>}</label>
      <label className="form-field"><span>Servizio</span><input className="field" name="service" placeholder="Gmail, Instagram, Aruba…" required/></label>
      <label className="form-field"><span>Account / username</span><input className="field" name="username" autoComplete="off"/></label>
      <label className="form-field"><span>Password</span><input className="field" type="password" name="password" autoComplete="new-password"/></label>
      <label className="form-field"><span>Note (facoltative)</span><input className="field" name="notes"/></label>
      {error && <div className="alert error">{error}</div>}
      <div className="modal-actions"><button type="button" className="secondary-button" onClick={close}>{saving?'Salvataggio…':'Chiudi'}</button></div>
    </form>
  </Modal>
}

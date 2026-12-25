import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CalendarDays, X } from 'lucide-react'
import { EditorialAccountLogo } from './EditorialBrandIcons'
import type { useEditorial } from '../hooks/useEditorial'
import type { EditorialAccount, EditorialMediaKind } from '../types/editorial'
import type { Client } from '../types/studio'
import './EditorialInventoryCreateModal.css'

type Actions = ReturnType<typeof useEditorial>['actions']

type Props = {
  open:boolean
  initialAccount?:EditorialAccount
  clients:Client[]
  actions:Actions
  onClose:()=>void
}

export function EditorialInventoryCreateModal({open,initialAccount,clients,actions,onClose}:Props) {
  const [account,setAccount]=useState<EditorialAccount>(initialAccount ?? 'casaro')
  const [title,setTitle]=useState('')
  const [description,setDescription]=useState('')
  const [mediaKind,setMediaKind]=useState<EditorialMediaKind>('video')
  const [publishDate,setPublishDate]=useState('')
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState<string|null>(null)
  const formRef=useRef<HTMLFormElement>(null)
  const lock=useRef(false)
  const draftKey='4bit-inventory-create-draft-v1'
  const hydrated=useRef(false)

  useEffect(()=>{
    if(!open) return
    let stored:any=null
    try{stored=JSON.parse(localStorage.getItem(draftKey)??'null')}catch{}
    setAccount(initialAccount ?? (stored?.account==='autoscuola_susa'?'autoscuola_susa':'casaro'))
    setTitle(typeof stored?.title==='string'?stored.title:'')
    setDescription(typeof stored?.description==='string'?stored.description:'')
    setMediaKind(stored?.mediaKind==='photo'?'photo':'video')
    setPublishDate(typeof stored?.publishDate==='string'?stored.publishDate:'')
    hydrated.current=true
    lock.current=false
    setError(null)
    setSaving(false)
  },[open,initialAccount])

  useEffect(()=>{
    if(open && hydrated.current) try{localStorage.setItem(draftKey,JSON.stringify({account,title,description,mediaKind,publishDate}))}catch{}
  },[open,account,title,description,mediaKind,publishDate])
  useEffect(()=>{
    if(!open) return
    function onKey(event:KeyboardEvent){
      if(event.key==='Escape' && !saving) void closeEditor()
      if(event.key==='Enter' && (event.metaKey || event.ctrlKey)){
        event.preventDefault()
        formRef.current?.requestSubmit()
      }
    }
    document.addEventListener('keydown',onKey)
    return ()=>document.removeEventListener('keydown',onKey)
  },[open,saving,account,title,description,mediaKind,publishDate,onClose])

  if(!open) return null

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    await closeEditor()
  }

  async function closeEditor(){
    if(lock.current || saving) return
    if(!title.trim()){ onClose();return }
    lock.current=true
    setSaving(true)
    setError(null)
    try{
      // The inventory is an editorial draft, not a channel-selection screen.
      // Keep the established Instagram + Facebook default; full editor
      // remains available for changing platforms after creation.
      await actions.createItem({
        account,
        platforms:['facebook'],
        mediaKind,
        title:title.trim(),
        description:description.trim(),
        publishDate:publishDate || null,
        publishTime:'18:00',
        sortOrder:Date.now(),
      })
      try{localStorage.removeItem(draftKey)}catch{}
      onClose()
    }catch(cause){
      setError(cause instanceof Error ? cause.message : 'Impossibile salvare il contenuto. Riprova.')
      setSaving(false)
    }finally{lock.current=false}
  }

  return <div className="task-editor-backdrop editorial-modal-backdrop inventory-create-backdrop">
    <button type="button" className="task-editor-scrim" onClick={()=>void closeEditor()} aria-label="Chiudi nuovo contenuto"/>
    <form ref={formRef} className="task-editor-panel editorial-editor-panel-v5 inventory-create-panel" onSubmit={submit} aria-label="Aggiungi contenuto all'Inventario">
      <div className="task-editor-head editorial-editor-head-v5 inventory-create-header">
        <h2>Nuovo contenuto</h2>
        <button type="button" className="icon-button" disabled={saving} onClick={()=>void closeEditor()} aria-label="Chiudi"><X size={19}/></button>
      </div>
      <div className="task-editor-body inventory-create-body">
        <div className="inventory-create-field">
          <span className="inventory-create-label">Profilo</span>
          <div className="inventory-create-accounts" role="group" aria-label="Profilo destinatario">
            {(['casaro','autoscuola_susa'] as EditorialAccount[]).map(value=><button
              type="button"
              key={value}
              aria-pressed={account===value}
              onClick={()=>setAccount(value)}
              className={`inventory-create-account ${account===value?'selected':''}`}
              title={value==='casaro'?'Fattorie Casaro':'Autoscuola Susa'}>
              <EditorialAccountLogo account={value} clients={clients}/>
              <span>{value==='casaro'?'Casaro':'Susa'}</span>
            </button>)}
          </div>
        </div>
        <label className="inventory-create-field">
          <span className="inventory-create-label">Titolo</span>
          <input className="field inventory-create-input" value={title} onChange={event=>setTitle(event.target.value)} placeholder="Titolo del post" maxLength={200} required autoFocus/>
        </label>
        <label className="inventory-create-field">
          <span className="inventory-create-label">Descrizione</span>
          <textarea className="field inventory-create-description" value={description} onChange={event=>setDescription(event.target.value)} placeholder="Idea o indicazioni per il contenuto" rows={3}/>
        </label>
        <div className="inventory-create-field">
          <span className="inventory-create-label">Formato</span>
          <div className="inventory-create-media" role="group" aria-label="Formato contenuto">
            {(['video','photo'] as EditorialMediaKind[]).map(value=><button
              key={value}
              type="button"
              className={`inventory-create-media-option ${mediaKind===value?'selected':''}`}
              aria-pressed={mediaKind===value}
              onClick={()=>setMediaKind(value)}>{value==='video'?'Video':'Foto'}</button>)}
          </div>
        </div>
        <label className="inventory-create-field inventory-create-date-field">
          <span className="inventory-create-label">Data di pubblicazione <em>facoltativa</em></span>
          <div className="inventory-create-date-wrap">
            <CalendarDays size={17} aria-hidden="true"/>
            <input type="date" className="field inventory-create-date" value={publishDate} onChange={event=>setPublishDate(event.target.value)}/>
            {publishDate && <button type="button" className="inventory-create-clear-date" onClick={()=>setPublishDate('')} aria-label="Rimuovi data"><X size={15}/></button>}
          </div>
        </label>
        {error && <div className="editorial-error" role="alert">{error}</div>}
      </div>
      <div className="task-editor-actions editorial-editor-actions-v5 inventory-create-footer">
        <button type="button" className="secondary-button" disabled={saving} onClick={()=>void closeEditor()}>{saving?'Salvataggio…':'Chiudi'}</button>
      </div>
    </form>
  </div>
}

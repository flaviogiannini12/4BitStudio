import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Archive, Boxes, CalendarDays, Check, Clock3, Copy, ExternalLink, Link2, Trash2, X } from 'lucide-react'
import { EditorialAccountLogo, PlatformPreviewIcon } from './EditorialBrandIcons'
import { EditorialCardContent } from './EditorialCard'
import './EditorialInventoryBoard.css'
import {
  editorialAccountLabel,
  isAutomaticEditorialStep,
} from '../lib/editorialConfig'
import { memberToneClass } from '../lib/memberTone'
import type { useEditorial } from '../hooks/useEditorial'
import type {
  EditorialAccount,
  EditorialData,
  EditorialItem,
  EditorialMediaKind,
  EditorialPlatform,
} from '../types/editorial'
import type { Client, TeamMember } from '../types/studio'

type Actions = ReturnType<typeof useEditorial>['actions']
type EditorialDraft = {
  accounts: EditorialAccount[]
  platforms: EditorialPlatform[]
  mediaKind: EditorialMediaKind
  title: string
  description: string
  inspirationUrl: string
  definitiveUrl: string
  publishDate: string
  publishTime: string
}

const PLATFORM_ORDER: EditorialPlatform[] = ['facebook','instagram','facebook_only','tiktok','youtube','whatsapp']
const META_PLATFORMS: EditorialPlatform[] = ['facebook','instagram','facebook_only']
const EDITORIAL_DRAFT_KEY = '4bit-editorial-draft-v1'
const EDITORIAL_EDIT_DRAFT_PREFIX = '4bit-editorial-edit-draft-v1:'

function readEditorialDraft(key=EDITORIAL_DRAFT_KEY): EditorialDraft | null {
  try {
    const raw=window.localStorage.getItem(key)
    if(!raw) return null
    const parsed=JSON.parse(raw) as Partial<EditorialDraft>
    const accounts=(parsed.accounts ?? []).filter((value): value is EditorialAccount => value==='casaro' || value==='autoscuola_susa')
    const platforms=(parsed.platforms ?? []).filter((value): value is EditorialPlatform => PLATFORM_ORDER.includes(value as EditorialPlatform))
    if(!accounts.length) return null
    return {
      accounts,
      platforms:platforms.length ? platforms : ['facebook'],
      mediaKind:parsed.mediaKind==='video' ? 'video' : 'photo',
      title:typeof parsed.title==='string' ? parsed.title : '',
      description:typeof parsed.description==='string' ? parsed.description : '',
      inspirationUrl:typeof parsed.inspirationUrl==='string' ? parsed.inspirationUrl : '',
      definitiveUrl:typeof parsed.definitiveUrl==='string' ? parsed.definitiveUrl : '',
      publishDate:typeof parsed.publishDate==='string' ? parsed.publishDate : todayISO(),
      publishTime:typeof parsed.publishTime==='string' && parsed.publishTime ? parsed.publishTime : '18:00',
    }
  } catch {
    return null
  }
}

function writeEditorialDraft(draft: EditorialDraft,key=EDITORIAL_DRAFT_KEY) {
  try {
    window.localStorage.setItem(key,JSON.stringify(draft))
  } catch {
    // La bozza resta comunque nello stato React della sessione corrente.
  }
}

function clearEditorialDraft(key=EDITORIAL_DRAFT_KEY) {
  try { window.localStorage.removeItem(key) } catch {}
}

function todayISO() {
  const now=new Date()
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
}


function externalHref(value:string) {
  const raw=value.trim()
  if(!raw) return ''
  try {
    const candidate=/^https?:\/\//i.test(raw) ? raw : `https://${raw}`
    const url=new URL(candidate)
    return ['http:','https:'].includes(url.protocol) ? url.toString() : ''
  } catch {
    return ''
  }
}

export function EditorialItemModal({
  open,
  item,
  allowDelete=false,
  initialDate,
  initialAccount,
  data,
  members,
  clients,
  actions,
  onCelebrate,
  onClose,
}: {
  open:boolean
  item:EditorialItem | null
  allowDelete?:boolean
  initialDate:string | null
  initialAccount?:EditorialAccount
  data:EditorialData
  members:TeamMember[]
  clients:Client[]
  actions:Actions
  onCelebrate:()=>void
  onClose:()=>void
}) {
  const initial=useMemo(()=>({
    accounts:[item?.account ?? initialAccount ?? 'casaro'] as EditorialAccount[],
    platforms:item?.platforms?.length ? item.platforms : ['facebook'] as EditorialPlatform[],
    mediaKind:item?.mediaKind ?? 'photo' as EditorialMediaKind,
    title:item?.title ?? '',
    description:item?.description ?? '',
    inspirationUrl:item?.inspirationUrl ?? '',
    definitiveUrl:item?.definitiveUrl ?? '',
    publishDate:item ? (item.publishDate ?? '') : (initialDate ?? ''),
    publishTime:item?.publishTime ?? '18:00',
  }),[item,initialDate,initialAccount])

  const [draft,setDraft]=useState(initial)
  const [inventoryOpen,setInventoryOpen]=useState(false)
  const picker=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(inventoryOpen) picker.current?.scrollIntoView({block:'start'})
  },[inventoryOpen])
  const [saving,setSaving]=useState(false)
  const [localError,setLocalError]=useState<string|null>(null)
  const [descriptionCopied,setDescriptionCopied]=useState(false)
  const [pendingStepIds,setPendingStepIds]=useState<string[]>([])
  const [stepOverrides,setStepOverrides]=useState<Record<string,boolean>>({})
  const stepLocks=useRef(new Set<string>())
  const formRef=useRef<HTMLFormElement>(null)
  const lastSavedSnapshot=useRef('')
  const closeLock=useRef(false)
  const createdAccounts=useRef(new Set<EditorialAccount>())
  const autosaveTimer=useRef<number|null>(null)
  const autosaveQueue=useRef<Promise<void>>(Promise.resolve())
  const storageKey=item ? `${EDITORIAL_EDIT_DRAFT_PREFIX}${item.id}` : EDITORIAL_DRAFT_KEY

  const steps=useMemo(()=>item ? data.steps.filter(step=>step.editorialItemId===item.id).sort((a,b)=>a.sortOrder-b.sortOrder) : [],[data.steps,item])

  useEffect(()=>{
    if(!open) return
    setInventoryOpen(false)
    closeLock.current=false
    createdAccounts.current.clear()
    const saved=readEditorialDraft(storageKey)
    const next=saved
      ? (!item && initialAccount ? {...saved,accounts:[initialAccount]} : saved)
      : {...initial}
    // La scelta del calendario prevale sulla bozza: in Inventario non assegniamo automaticamente oggi.
    if(!item) next.publishDate=initialDate ?? ''
    // Le bozze di nuovi contenuti possono provenire da una sessione precedente.
    // Casaro non dispone di un profilo YouTube: escludilo senza alterare i contenuti storici.
    if(!item && next.accounts.includes('casaro') && next.platforms.includes('youtube')) {
      next.platforms=next.platforms.filter(value=>value!=='youtube')
      if(!next.platforms.length) next.platforms=['facebook']
    }
    setDraft(next)
    lastSavedSnapshot.current=JSON.stringify(initial)
    setLocalError(null)
    setDescriptionCopied(false)
    stepLocks.current.clear()
    setStepOverrides({})
    setPendingStepIds([])
  },[open,item?.id,storageKey,initialAccount])

  useEffect(()=>{
    if(!open) return
    writeEditorialDraft(draft,storageKey)
  },[draft,open,storageKey])

  useEffect(()=>{
    if(!open || !item) return
    const snapshot=JSON.stringify(draft)
    if(snapshot===lastSavedSnapshot.current) return
    if(!draft.title.trim() || !draft.platforms.length || !draft.accounts.length) return

    if(autosaveTimer.current!==null) window.clearTimeout(autosaveTimer.current)
    autosaveTimer.current=window.setTimeout(()=>{
      const payload={
        platforms:draft.platforms,
        mediaKind:draft.mediaKind,
        title:draft.title.trim(),
        description:draft.description.trim(),
        inspirationUrl:draft.inspirationUrl.trim(),
        definitiveUrl:draft.definitiveUrl.trim(),
        publishDate:draft.publishDate || null,
        publishTime:draft.publishTime || '18:00',
        account:draft.accounts[0],
      }

      autosaveQueue.current=autosaveQueue.current
        .catch(()=>{})
        .then(async()=>{
          await actions.updateItem(item.id,payload)
          lastSavedSnapshot.current=snapshot
          setLocalError(null)
        })
        .catch(err=>{
          setLocalError(err instanceof Error ? err.message : 'Salvataggio automatico non riuscito')
        })
    },650)

    return ()=>{
      if(autosaveTimer.current!==null){
        window.clearTimeout(autosaveTimer.current)
        autosaveTimer.current=null
      }
    }
  },[actions,draft,item?.id,open])

  useEffect(()=>{
    if(!open) return
    const handler=(event:KeyboardEvent)=>{
      if(event.key==='Escape' && !saving) void closeEditor()
      if(!item && event.key==='Enter' && (event.metaKey || event.ctrlKey)){
        event.preventDefault()
        formRef.current?.requestSubmit()
      }
    }
    document.addEventListener('keydown',handler)
    return ()=>document.removeEventListener('keydown',handler)
  },[draft,item?.id,open,saving])

  if(!open) return null

  const hasYoutube=draft.platforms.includes('youtube')
  const hasWhatsapp=draft.platforms.includes('whatsapp')
  const canUseWhatsapp=draft.accounts.length===1 && draft.accounts[0]==='casaro'
  const mediaLocked: EditorialMediaKind | null = hasYoutube ? 'video' : hasWhatsapp ? 'photo' : null
  const currentStatus=item?.status ?? 'to_produce'
  const definitiveHref=externalHref(draft.definitiveUrl)

  function toggleAccount(account:EditorialAccount) {
    if(item) {
      let platforms=draft.platforms
      if(account==='casaro' && platforms.includes('youtube')) {
        platforms=platforms.filter(value=>value!=='youtube')
        if(!platforms.length) platforms=['facebook']
      }
      if(account==='autoscuola_susa' && platforms.includes('whatsapp')) {
        platforms=platforms.filter(value=>value!=='whatsapp')
        if(!platforms.length) platforms=['facebook']
      }
      setDraft({...draft,accounts:[account],platforms})
      return
    }

    const active=draft.accounts.includes(account)
    let accounts=active
      ? draft.accounts.filter(value=>value!==account)
      : [...draft.accounts,account]

    if(!accounts.length) return

    let platforms=draft.platforms
    if(accounts.includes('casaro') && platforms.includes('youtube')) {
      platforms=platforms.filter(value=>value!=='youtube')
      if(!platforms.length) platforms=['facebook']
    }
    if((accounts.includes('autoscuola_susa') || accounts.length>1) && platforms.includes('whatsapp')) {
      platforms=platforms.filter(value=>value!=='whatsapp')
      if(!platforms.length) platforms=['facebook']
    }

    setDraft({...draft,accounts,platforms})
  }

  function togglePlatform(platform:EditorialPlatform) {
    if(platform==='whatsapp' && !canUseWhatsapp) return
    if(platform==='youtube' && draft.accounts.includes('casaro')) return

    const active=draft.platforms.includes(platform)

    if(platform==='whatsapp') {
      if(active) return
      setDraft({...draft,platforms:['whatsapp'],mediaKind:'photo'})
      return
    }

    if(active) {
      if(draft.platforms.length===1) return
      const next=draft.platforms.filter(value=>value!==platform)
      const nextKind=next.includes('youtube') ? 'video' : draft.mediaKind
      setDraft({...draft,platforms:next,mediaKind:nextKind})
      return
    }

    let next=draft.platforms.filter(value=>value!=='whatsapp')

    if(META_PLATFORMS.includes(platform)) {
      next=next.filter(value=>!META_PLATFORMS.includes(value))
    }

    next=[...next,platform]
    const nextKind=platform==='youtube' ? 'video' : draft.mediaKind
    setDraft({...draft,platforms:next,mediaKind:nextKind})
  }

  function setMediaKind(mediaKind:EditorialMediaKind) {
    if(mediaLocked) return
    setDraft({...draft,mediaKind})
  }

  async function copyDescription() {
    const value=draft.description.trim()
    if(!value) return

    try{
      if(navigator.clipboard?.writeText){
        await navigator.clipboard.writeText(value)
      }else{
        const textarea=document.createElement('textarea')
        textarea.value=value
        textarea.style.position='fixed'
        textarea.style.opacity='0'
        document.body.appendChild(textarea)
        textarea.focus()
        textarea.select()
        document.execCommand('copy')
        textarea.remove()
      }
      setDescriptionCopied(true)
      window.setTimeout(()=>setDescriptionCopied(false),1600)
    }catch{
      setLocalError('Impossibile copiare la descrizione.')
    }
  }

  async function saveExistingNow() {
    if(!item || !draft.title.trim() || !draft.platforms.length || !draft.accounts.length) return
    if(autosaveTimer.current!==null){
      window.clearTimeout(autosaveTimer.current)
      autosaveTimer.current=null
    }

    const snapshot=JSON.stringify(draft)
    if(snapshot===lastSavedSnapshot.current) return

    const payload={
      platforms:draft.platforms,
      mediaKind:draft.mediaKind,
      title:draft.title.trim(),
      description:draft.description.trim(),
      inspirationUrl:draft.inspirationUrl.trim(),
      definitiveUrl:draft.definitiveUrl.trim(),
      publishDate:draft.publishDate || null,
      publishTime:draft.publishTime || '18:00',
      account:draft.accounts[0],
    }

    const task=autosaveQueue.current
      .catch(()=>{})
      .then(async()=>{
        if(snapshot===lastSavedSnapshot.current) return
        await actions.updateItem(item.id,payload)
        lastSavedSnapshot.current=snapshot
        setLocalError(null)
      })

    autosaveQueue.current=task.catch(err=>{
      setLocalError(err instanceof Error ? err.message : 'Salvataggio automatico non riuscito')
    })
    await task
  }

  async function closeEditor() {
    if(closeLock.current || saving) return
    if(!item && draft.title.trim()) { await createNew(); return }
    if(!item){ onClose(); return }
    closeLock.current=true
    setSaving(true)
    try{
      if(!draft.title.trim()){setLocalError('Inserisci un titolo prima di chiudere.');return}
      await saveExistingNow()
      if(lastSavedSnapshot.current===JSON.stringify(draft)) clearEditorialDraft(storageKey)
      onClose()
    }catch(err){setLocalError(err instanceof Error?err.message:'Salvataggio automatico non riuscito. Riprova.')}
    finally{closeLock.current=false;setSaving(false)}
  }

  const stock=item?[]:data.items.filter(row=>!row.publishDate && row.status!=='published' && row.status!=='archived' && draft.accounts.includes(row.account))
    .sort((a,b)=>a.sortOrder-b.sortOrder || b.updatedAt.localeCompare(a.updatedAt))
  const validDay=draft.publishDate>=todayISO()
  async function schedule(row:EditorialItem){
    if(saving || !validDay || item) return
    setSaving(true)
    setLocalError(null)
    try{
      const publishTime=draft.publishTime || '18:00'
      await actions.scheduleInventory(row,draft.publishDate,publishTime)
      const key=EDITORIAL_EDIT_DRAFT_PREFIX+row.id
      const saved=readEditorialDraft(key)
      if(saved) writeEditorialDraft({...saved,publishDate:draft.publishDate,publishTime},key)
      onClose()
    }catch{
      setLocalError('Programmazione non riuscita. Controlla se il contenuto è ancora disponibile.')
    }finally{setSaving(false)}
  }

  async function submit(event:FormEvent) {
    event.preventDefault()
    await closeEditor()
  }

  async function createNew() {
    if(closeLock.current || saving || !draft.title.trim() || !draft.platforms.length || !draft.accounts.length) return
    closeLock.current=true
    setSaving(true)
    setLocalError(null)
    try{
      const sharedPayload={
        platforms:draft.platforms,
        mediaKind:draft.mediaKind,
        title:draft.title.trim(),
        description:draft.description.trim(),
        inspirationUrl:draft.inspirationUrl.trim(),
        definitiveUrl:draft.definitiveUrl.trim(),
        publishDate:draft.publishDate || null,
        publishTime:draft.publishTime || '18:00',
      }

      for(const [index,account] of draft.accounts.entries()){
        if(createdAccounts.current.has(account)) continue
        await actions.createItem({...sharedPayload,account,sortOrder:Date.now()+index})
        createdAccounts.current.add(account)
      }

      clearEditorialDraft()
      onClose()
    }catch(err){
      setLocalError(err instanceof Error ? err.message : 'Creazione non riuscita')
    }finally{
      closeLock.current=false
      setSaving(false)
    }
  }

  async function toggleChecklistStep(id:string,done:boolean,shouldCelebrate:boolean) {
    if(stepLocks.current.has(id)) return
    stepLocks.current.add(id)
    setStepOverrides(current=>({...current,[id]:done}))
    setPendingStepIds(current=>[...current,id])
    setLocalError(null)
    try{
      await actions.setStepDone(id,done)
      if(done && shouldCelebrate) onCelebrate()
    }catch(error){
      setLocalError(error instanceof Error ? error.message : 'Impossibile aggiornare la checklist. Riprova.')
    }finally{
      stepLocks.current.delete(id)
      setStepOverrides(current=>{
        const next={...current}
        delete next[id]
        return next
      })
      setPendingStepIds(current=>current.filter(stepId=>stepId!==id))
    }
  }

  async function removeItem() {
    if(!item || !allowDelete || saving || closeLock.current) return
    if(!window.confirm(`Sei sicuro di voler eliminare "${item.title}"?`)) return
    if(!window.confirm('Confermi la cancellazione definitiva? Il contenuto e le relative lavorazioni non saranno recuperabili.')) return
    closeLock.current=true
    setSaving(true)
    if(autosaveTimer.current!==null){window.clearTimeout(autosaveTimer.current);autosaveTimer.current=null}
    try{
      await autosaveQueue.current
      await actions.deleteItem(item.id,'inventory')
      clearEditorialDraft(storageKey)
      onClose()
    }catch(error){setLocalError(error instanceof Error?error.message:'Eliminazione non riuscita.')}
    finally{closeLock.current=false;setSaving(false)}

  }

  return <div className="task-editor-backdrop editorial-modal-backdrop">
    <button className="task-editor-scrim" onClick={()=>!saving && void closeEditor()} aria-label="Chiudi"/>
    <form ref={formRef} onSubmit={submit} className={`task-editor-panel editorial-editor-panel-v5 ${inventoryOpen && !item?'is-inventory-picker-open':''}`}>
      <div className={`task-editor-head editorial-editor-head-v5 ${item ? 'has-title' : 'is-new'}`}>
        <div>
          <p className="eyebrow">{item ? 'Modifica contenuto' : 'Nuovo contenuto'}</p>
          {item && <h2>{item.title}</h2>}
        </div>
        <button type="button" className="icon-button" onClick={()=>void closeEditor()} disabled={saving}><X size={18}/></button>
      </div>

      <div className="task-editor-body editorial-form-v5">
        <div className="editorial-choice-block">
          <span className="editorial-choice-label">Profilo</span>
          <div className="editorial-choice-chips account-choice-chips">
            {(Object.keys(editorialAccountLabel) as EditorialAccount[]).map(value=><button
              type="button"
              key={value}
              className={`editorial-choice-chip account-chip account-logo-choice account-${value} ${draft.accounts.includes(value)?'active':''}`}
              onClick={()=>toggleAccount(value)}
              title={editorialAccountLabel[value]}
              aria-label={editorialAccountLabel[value]}
              aria-pressed={draft.accounts.includes(value)}
            ><EditorialAccountLogo account={value} clients={clients}/></button>)}
          </div>
        </div>

        <textarea
          autoFocus={!item}
          rows={2}
          className="field task-editor-title editorial-title-field-v5"
          placeholder="Titolo del contenuto"
          value={draft.title}
          onChange={e=>setDraft({...draft,title:e.target.value})}
        />

        <div className="editorial-choice-block">
          <span className="editorial-choice-label">Canali</span>
          <div className="editorial-choice-chips platform-choice-chips">
            {PLATFORM_ORDER.filter(platform=>(platform!=='whatsapp' || canUseWhatsapp) && (platform!=='youtube' || !draft.accounts.includes('casaro'))).map(platform=><button
              type="button"
              key={platform}
              className={`editorial-choice-chip platform-choice platform-logo-choice platform-${platform} ${draft.platforms.includes(platform)?'active':''}`}
              onClick={()=>togglePlatform(platform)}
              title={platform==='facebook' ? 'Instagram + Facebook' : platform==='instagram' ? 'Solo Instagram' : platform==='facebook_only' ? 'Solo Facebook' : platform}
              aria-label={platform==='facebook' ? 'Instagram + Facebook' : platform==='instagram' ? 'Solo Instagram' : platform==='facebook_only' ? 'Solo Facebook' : platform}
              aria-pressed={draft.platforms.includes(platform)}
            ><PlatformPreviewIcon platform={platform}/></button>)}
          </div>
        </div>

        <div className="editorial-choice-block editorial-media-choice">
          <span className="editorial-choice-label">Tipo contenuto</span>
          <div className="editorial-choice-chips media-choice-chips">
            <button type="button" disabled={mediaLocked==='video'} className={`editorial-choice-chip media-choice photo ${draft.mediaKind==='photo'?'active':''}`} onClick={()=>setMediaKind('photo')}>Foto</button>
            <button type="button" disabled={mediaLocked==='photo'} className={`editorial-choice-chip media-choice video ${draft.mediaKind==='video'?'active':''}`} onClick={()=>setMediaKind('video')}>Video</button>
          </div>
          {hasYoutube && <small>YouTube richiede un contenuto video.</small>}
          {hasWhatsapp && <small>WhatsApp usa foto/visual: i video sono esclusi.</small>}
        </div>

        <div className={`task-editor-grid editorial-date-grid-v5 ${draft.publishDate?'':'is-unscheduled'}`}>
          <label className="form-field editorial-datetime-field">
            <span>Data pubblicazione</span>
            <div className="editorial-datetime-control">
              <CalendarDays size={16} aria-hidden="true"/>
              <span className="editorial-datetime-display" aria-hidden="true">{draft.publishDate ? new Date(`${draft.publishDate}T12:00:00`).toLocaleDateString('it-IT',{day:'numeric',month:'short',year:'numeric'}) : 'Scegli una data'}</span>
              <input aria-label="Data pubblicazione" className="field editorial-datetime-input" type="date" min={todayISO()} value={draft.publishDate} onChange={e=>setDraft({...draft,publishDate:e.target.value})}/>
            </div>
          </label>
          {draft.publishDate && <label className="form-field editorial-datetime-field">
            <span>Orario</span>
            <div className="editorial-datetime-control">
              <Clock3 size={16} aria-hidden="true"/>
              <span className="editorial-datetime-display" aria-hidden="true">{draft.publishTime}</span>
              <input aria-label="Orario di pubblicazione" className="field editorial-datetime-input" type="time" value={draft.publishTime} onChange={e=>setDraft({...draft,publishTime:e.target.value})}/>
            </div>
          </label>}
        </div>

        <label className="form-field editorial-description-field-v5">
          <span className="editorial-description-label">
            <span>Descrizione contenuto</span>
            <button
              type="button"
              className={`editorial-copy-description ${descriptionCopied?'copied':''}`}
              disabled={!draft.description.trim()}
              onClick={event=>{
                event.preventDefault()
                event.stopPropagation()
                void copyDescription()
              }}
            >
              {descriptionCopied ? <Check size={13}/> : <Copy size={13}/>}
              {descriptionCopied ? 'Copiato' : 'Copia'}
            </button>
          </span>
          <textarea className="field" rows={4} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} placeholder="Descrivi il contenuto e le indicazioni utili al team."/>
        </label>

        <section className="editorial-drive-links">
          <div className="editorial-drive-link-card definitive">
            <div className="editorial-inspiration-head">
              <div><strong>Contenuto definitivo</strong></div>
            </div>
            <div className="editorial-inspiration-link-row">
              <span className="editorial-inspiration-link-icon"><Link2 size={16}/></span>
              <input
                className="field"
                type="text"
                inputMode="url"
                placeholder="Incolla link"
                value={draft.definitiveUrl}
                onChange={e=>setDraft({...draft,definitiveUrl:e.target.value})}
              />
              {definitiveHref && <a className="editorial-inspiration-open" href={definitiveHref} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Apri</a>}
            </div>
          </div>
        </section>

        {item && steps.length>0 && <section className="editorial-checklist-v5">
          <div className="editorial-checklist-title">
            <strong>Checklist lavorazione</strong>
            <span>Le fasi automatiche si chiudono da sole.</span>
          </div>
          <div className="editorial-checklist-list">
            {steps.map(step=>{
              const owner=members.find(member=>member.id===step.ownerMemberId)
              const name=owner?.name ?? 'Team'
              const normalizedLabel=step.label.trim().toLowerCase()
              const manualPhotoEditing=normalizedLabel.includes('photo editing')
              const automatic=!manualPhotoEditing && isAutomaticEditorialStep(step.label)
              const done=stepOverrides[step.id] ?? step.done
              const isPending=pendingStepIds.includes(step.id)
              const willPublish = !done
                && ['Pubblicazione social','WhatsApp · Invio'].includes(step.label)
                && steps.every(other=>other.id===step.id || (stepOverrides[other.id] ?? other.done))
              return <button
                type="button"
                key={step.id}
                role="checkbox"
                aria-checked={done}
                aria-label={`${step.label} · ${name}: ${done?'completata':'da fare'}`}
                disabled={automatic || isPending}
                className={`editorial-check-row ${memberToneClass(name)} ${done?'done':'pending'} ${automatic?'automatic':''} ${manualPhotoEditing?'manual-photo-editing':''} ${isPending?'is-saving':''}`}
                onClick={()=>{ if(!automatic) void toggleChecklistStep(step.id,!done,willPublish) }}
              >
                <span className="editorial-step-check">{done && <Check size={12}/>}</span>
                <span className="editorial-check-copy"><strong>{step.label}</strong><small>{name}</small></span>
                <span className="editorial-check-state" aria-live="polite">{isPending?'Salvataggio…':done?'Fatto':automatic?'Automatico':'Da fare'}</span>
              </button>
            })}
          </div>
        </section>}

        {currentStatus==='published' && <div className="editorial-archive-notice"><Archive size={16}/><span>Contenuto pubblicato: è già nello storico.</span></div>}
        {!item && inventoryOpen && <div ref={picker} id="inventory-picker" className="editorial-inventory-picker">
          <strong style={{fontSize:13}}>{validDay ? 'Seleziona per programmare il '+draft.publishDate.split('-').reverse().join('/')+' alle '+(draft.publishTime||'18:00') : 'Scegli una data valida sopra'}</strong>
          {!stock.length && <span style={{fontSize:13}}>Nessun contenuto in inventario per il profilo selezionato.</span>}
          <div className="editorial-inventory-list editorial-inventory-picker-list">
            {stock.map(row=><article key={row.id} className={`todo-task-card editorial-todo-card inventory-card account-${row.account} ${saving || !validDay?'is-picker-disabled':''}`}>
              <EditorialCardContent item={row} data={data} members={members} clients={clients} inventory disabled={saving || !validDay} onClick={()=>void schedule(row)}/>
            </article>)}
          </div>
        </div>}
        {localError && <div className="editorial-error">{localError}</div>}
      </div>

      <div className="task-editor-actions editorial-editor-actions-v5" style={{flexWrap:'wrap'}}>
        {item ? (allowDelete && <button type="button" className="danger-button" disabled={saving} onClick={()=>void removeItem()}><Trash2 size={15}/> Elimina</button>) : <button type="button" disabled={saving} aria-expanded={inventoryOpen} aria-controls="inventory-picker" onClick={()=>setInventoryOpen(value=>!value)} style={{display:'flex',alignItems:'center',gap:5,fontSize:12,fontWeight:700,padding:'10px 0',color:'#343438'}}><Boxes size={15}/> Inventario</button>}
        <div>
          <button type="button" className="secondary-button" onClick={()=>void closeEditor()} disabled={saving}>{saving?'Salvataggio…':'Chiudi'}</button>

        </div>
      </div>
    </form>
  </div>
}

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { CalendarDays, ChevronDown, Trash2, UserRound, X } from 'lucide-react'
import { clientChipStyle } from '../lib/clientTone'
import { memberToneClass } from '../lib/memberTone'
import type { StudioData, Task } from '../types/studio'
import type { useStudio } from '../hooks/useStudio'

type Actions = ReturnType<typeof useStudio>['actions']

type TaskEditorDraft = {
  title:string
  description:string
  clientId:string
  clientIds:string[]
  assigneeId:string
  dueDate:string
}

const TASK_DRAFT_KEY='4bit-task-draft-v1'
const TASK_EDIT_DRAFT_PREFIX='4bit-task-edit-draft-v1:'

function readTaskDraft(key:string):TaskEditorDraft|null {
  try{
    const raw=window.localStorage.getItem(key)
    if(!raw) return null
    const parsed=JSON.parse(raw) as Partial<TaskEditorDraft>
    return {
      title:typeof parsed.title==='string' ? parsed.title : '',
      description:typeof parsed.description==='string' ? parsed.description : '',
      clientId:typeof parsed.clientId==='string' ? parsed.clientId : '',
      clientIds:Array.isArray(parsed.clientIds) ? parsed.clientIds.filter((value): value is string => typeof value==='string') : [],
      assigneeId:typeof parsed.assigneeId==='string' ? parsed.assigneeId : '',
      dueDate:typeof parsed.dueDate==='string' ? parsed.dueDate : '',
    }
  }catch{
    return null
  }
}

function writeTaskDraft(key:string,draft:TaskEditorDraft) {
  try{ window.localStorage.setItem(key,JSON.stringify(draft)) }catch{}
}

function clearTaskDraft(key:string) {
  try{ window.localStorage.removeItem(key) }catch{}
}

export function TaskEditorModal({
  open,
  task,
  initialDate,
  initialClientId,
  data,
  actions,
  onClose,
}: {
  open: boolean
  task: Task | null
  initialDate: string | null
  initialClientId?: string | null
  data: StudioData
  actions: Actions
  onClose: () => void
}) {
  const defaultFlavioId = useMemo(
    () => data.members.find(member => member.active && member.name.trim().toLowerCase() === 'flavio')?.id ?? '',
    [data.members],
  )

  const orderedClients = useMemo(
    () => [...data.clients]
      .filter(client => client.status !== 'archived' && client.status !== 'lead')
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [data.clients],
  )

  const initial = useMemo(() => ({
    title: task?.title ?? '',
    description: task?.description ?? '',
    clientId: task?.clientId ?? initialClientId ?? '',
    clientIds: task ? (task.clientId ? [task.clientId] : []) : (initialClientId ? [initialClientId] : []),
    assigneeId: task ? (task.assigneeId ?? '') : defaultFlavioId,
    dueDate: task?.dueDate ?? initialDate ?? '',
  }), [task, initialDate, initialClientId, defaultFlavioId])

  const [draft, setDraft] = useState<TaskEditorDraft>(initial)
  const [saving, setSaving] = useState(false)
  const [saveError,setSaveError]=useState<string|null>(null)
  const saveLock=useRef(false)
  const createdTargets=useRef(new Set<string|null>())
  const [showAllClients,setShowAllClients] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const autosaveTimer=useRef<number|null>(null)
  const autosaveQueue=useRef<Promise<void>>(Promise.resolve())
  const lastSavedSnapshot=useRef('')
  const latestDraftRef=useRef<TaskEditorDraft>(initial)
  const storageKey=task ? `${TASK_EDIT_DRAFT_PREFIX}${task.id}` : TASK_DRAFT_KEY

  const activeMembers = useMemo(
    () => data.members.filter(member=>member.active),
    [data.members],
  )

  const showDateField = Boolean(task) || initialDate === null

  const clientChoices = useMemo(() => {
    const internal={id:'__internal',name:'4Bit Studio / Interno',internal:true as const}
    const selected = orderedClients.filter(client=>draft.clientIds.includes(client.id))
    const remaining = orderedClients.filter(client=>!draft.clientIds.includes(client.id))
    return draft.clientIds.length
      ? [...selected,internal,...remaining]
      : [internal,...orderedClients]
  }, [orderedClients,draft.clientIds])

  const visibleClientChoices = showAllClients ? clientChoices : clientChoices.slice(0,3)
  const hiddenClientCount = Math.max(0,clientChoices.length-visibleClientChoices.length)

  const taskClientStyle = (client:{id:string;name:string;internal?:boolean}) => {
    if(client.internal) return undefined
    const name=client.name.trim().toLowerCase()
    if(name.includes('casaro')) return {
      '--client-chip-bg':'rgba(255,214,50,.22)',
      '--client-chip-ink':'#6B5400',
      '--client-chip-accent':'#FFD632',
      '--task-client-selected-ink':'#050505',
    } as CSSProperties
    if(name.includes('autoscuola susa')) return {
      '--client-chip-bg':'rgba(11,111,159,.12)',
      '--client-chip-ink':'#07577E',
      '--client-chip-accent':'#0B6F9F',
      '--task-client-selected-ink':'#fff',
    } as CSSProperties
    return clientChipStyle(client.id,data.clients)
  }

  useEffect(() => {
    if (!open) return
    const saved=readTaskDraft(storageKey)
    const next=saved ?? initial
    setDraft(next)
    latestDraftRef.current=next
    lastSavedSnapshot.current=JSON.stringify(initial)
    setShowAllClients(false)
    setSaveError(null)
    saveLock.current=false
    createdTargets.current.clear()
  }, [open, task?.id, storageKey])

  useEffect(() => {
    latestDraftRef.current=draft
    if(!open) return
    writeTaskDraft(storageKey,draft)
  }, [draft,open,storageKey])

  useEffect(() => {
    if(!open || !task || saving) return
    const snapshot=JSON.stringify(draft)
    if(snapshot===lastSavedSnapshot.current || !draft.title.trim()) return

    if(autosaveTimer.current!==null) window.clearTimeout(autosaveTimer.current)
    autosaveTimer.current=window.setTimeout(()=>{
      const payload={
        title:draft.title.trim(),
        description:draft.description.trim(),
        clientId:draft.clientId || null,
        assigneeId:draft.assigneeId || null,
        dueDate:draft.dueDate || null,
      }

      autosaveQueue.current=autosaveQueue.current
        .catch(()=>{})
        .then(async()=>{
          await actions.updateTask(task.id,payload)
          lastSavedSnapshot.current=snapshot
          setSaveError(null)
        }).catch(error=>setSaveError(error instanceof Error?error.message:'Salvataggio automatico non riuscito.'))
    },500)

    return ()=>{
      if(autosaveTimer.current!==null){
        window.clearTimeout(autosaveTimer.current)
        autosaveTimer.current=null
      }
    }
  },[actions,draft,open,task?.id,saving])

  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void closeEditor()
      if (!task && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        formRef.current?.requestSubmit()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [draft,open,task?.id,saving])

  if (!open) return null

  async function saveExistingNow() {
    if(!task || !draft.title.trim()) return
    if(autosaveTimer.current!==null){
      window.clearTimeout(autosaveTimer.current)
      autosaveTimer.current=null
    }

    const snapshot=JSON.stringify(draft)
    const payload={
      title:draft.title.trim(),
      description:draft.description.trim(),
      clientId:draft.clientId || null,
      assigneeId:draft.assigneeId || null,
      dueDate:draft.dueDate || null,
    }

    const taskSave=autosaveQueue.current
      .catch(()=>{})
      .then(async()=>{
        if(snapshot===lastSavedSnapshot.current)return
        await actions.updateTask(task.id,payload)
        lastSavedSnapshot.current=snapshot
      })

    autosaveQueue.current=taskSave.catch(()=>{})
    await taskSave
  }

  async function closeEditor() {
    if(saveLock.current || saving) return
    if(!draft.title.trim()){
      if(task){setSaveError('Inserisci un titolo prima di chiudere.');return}
      onClose();return
    }
    saveLock.current=true
    setSaving(true)
    setSaveError(null)
    try{
      if(task){
        await saveExistingNow()
        if(lastSavedSnapshot.current===JSON.stringify(draft)) clearTaskDraft(storageKey)
        onClose()
      }else await createNew()
    }catch(error){setSaveError(error instanceof Error?error.message:'Salvataggio automatico non riuscito.')}
    finally{saveLock.current=false;setSaving(false)}
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    await closeEditor()
  }

  async function createNew() {
      const payload = {
        title: draft.title.trim(),
        description: draft.description.trim(),
        clientId: draft.clientId || null,
        assigneeId: draft.assigneeId || null,
        dueDate: draft.dueDate || null,
      }
      const targets = draft.clientIds.length ? draft.clientIds : [null]
      const baseSortOrder = Date.now()
      for (const [index,clientId] of targets.entries()) {
        if(createdTargets.current.has(clientId))continue
        await actions.createTask({ ...payload, clientId, sortOrder: baseSortOrder + index })
        createdTargets.current.add(clientId)
      }
      clearTaskDraft(TASK_DRAFT_KEY)
      onClose()
  }

  async function remove() {
    if (!task || saving || saveLock.current || !window.confirm(`Eliminare la task "${task.title}"?`)) return
    setSaving(true)
    try {
      if(autosaveTimer.current!==null){window.clearTimeout(autosaveTimer.current);autosaveTimer.current=null}
      await autosaveQueue.current.catch(()=>{})
      await actions.deleteTask(task.id)
      clearTaskDraft(storageKey)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return <div className="task-editor-backdrop">
    <button className="task-editor-scrim" onClick={()=>void closeEditor()} aria-label="Chiudi"/>
    <form ref={formRef} onSubmit={submit} className="task-editor-panel">
      <div className="task-editor-head">
        <div>
          <p className="eyebrow">{task ? 'Modifica attività' : 'Nuova attività'}</p>
          <h2>{task ? 'Dettagli task' : 'Aggiungi al planner'}</h2>
        </div>
        <button type="button" className="icon-button" onClick={()=>void closeEditor()}><X size={18}/></button>
      </div>

      <div className="task-editor-body">
        <textarea
          autoFocus
          rows={2}
          className="field task-editor-title"
          placeholder="Cosa bisogna fare?"
          value={draft.title}
          onChange={e => setDraft({...draft,title:e.target.value})}
        />

        <textarea
          rows={4}
          className="field"
          placeholder="Note e dettagli (facoltativi)"
          value={draft.description}
          onChange={e => setDraft({...draft,description:e.target.value})}
        />

        {showDateField && <label className="setting-field task-editor-setting task-editor-date-card">
          <span className="task-setting-icon"><CalendarDays size={16}/></span>
          <div>
            <span className="setting-label">Data</span>
            <input type="date" value={draft.dueDate} onChange={e => setDraft({...draft,dueDate:e.target.value})}/>
          </div>
        </label>}

        <div className="task-editor-choice-grid">
          <div className="task-team-picker">
            <div className="task-team-picker-label"><UserRound size={16}/><span>Assegnata a</span></div>
            <div className="task-team-chips" role="group" aria-label="Assegna la task">
              <button
                type="button"
                className={`task-team-chip task-team-unassigned ${!draft.assigneeId ? 'selected' : ''}`}
                aria-pressed={!draft.assigneeId}
                onClick={()=>setDraft({...draft,assigneeId:''})}
              >
                <span className="task-team-avatar">—</span>
                <span>Non assegnata</span>
              </button>
              {activeMembers.map(member=>{
                const selected=draft.assigneeId===member.id
                return <button
                  type="button"
                  key={member.id}
                  className={`task-team-chip ${memberToneClass(member.name)} ${selected ? 'selected' : ''}`}
                  aria-pressed={selected}
                  onClick={()=>setDraft({...draft,assigneeId:member.id})}
                >
                  <span className="task-team-avatar">{member.name.slice(0,1).toUpperCase()}</span>
                  <span>{member.name}</span>
                </button>
              })}
            </div>
          </div>

          {task ? <div className="task-client-single-card">
            <span className="task-client-single-label">Lavoro / cliente</span>
            <select className="field" value={draft.clientId} onChange={e => setDraft({...draft,clientId:e.target.value})}>
              <option value="">4Bit Studio / Interno</option>
              {orderedClients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div> : <div className="task-client-multi-field">
            <span className="task-client-single-label">Lavori / clienti</span>
            <div className="task-editor-client-picker">
              <div className="task-editor-client-chips" role="group" aria-label="Seleziona uno o più lavori">
                {visibleClientChoices.map(client=>{
                  const internal='internal' in client && client.internal
                  const selected=internal ? draft.clientIds.length===0 : draft.clientIds.includes(client.id)
                  return <button
                    type="button"
                    style={taskClientStyle(client)}
                    className={`task-editor-client-chip ${internal ? 'task-editor-client-internal' : ''} ${selected ? 'selected' : ''}`}
                    key={client.id}
                    aria-pressed={selected}
                    onClick={()=>{
                      if(internal) return setDraft({...draft,clientIds:[]})
                      setDraft({
                        ...draft,
                        clientIds:selected
                          ? draft.clientIds.filter(id=>id!==client.id)
                          : [...draft.clientIds,client.id],
                      })
                    }}
                  ><span className="task-editor-client-dot"/>{client.name}</button>
                })}
              </div>
              {clientChoices.length>3 && <button
                type="button"
                className="task-client-more"
                onClick={()=>setShowAllClients(value=>!value)}
                aria-expanded={showAllClients}
              >
                <span>{showAllClients ? 'Mostra meno' : `+${hiddenClientCount} altre`}</span>
                <ChevronDown size={14}/>
              </button>}
            </div>
          </div>}
        </div>
      </div>

      {saveError && <div className="alert error" role="alert">{saveError}</div>}
      <div className="task-editor-actions">
        {task ? <button type="button" className="danger-button" disabled={saving} onClick={() => void remove()}><Trash2 size={15}/> Elimina</button> : <span/>}
        <div>
          <button type="button" className="secondary-button" disabled={saving} onClick={()=>void closeEditor()}>{saving?'Salvataggio…':'Chiudi'}</button>

        </div>
      </div>
    </form>
  </div>
}

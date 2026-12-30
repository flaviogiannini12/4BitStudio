import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarSearch, Check, ChevronDown, Filter, GripVertical, Inbox, MoreHorizontal, MoveRight, Plus, RotateCcw, UserRound, X } from 'lucide-react'
import { ClientLogo } from '../components/ClientLogo'
import { Modal } from '../components/Modal'
import { RecordEditorModal } from '../components/RecordEditorModal'
import { memberToneClass } from '../lib/memberTone'
import './TaskBrief.css'
import { TaskEditorModal } from '../components/TaskEditorModal'
import './TaskFilters.css'
import { todayISO } from '../lib/date'
import { clientChipStyle } from '../lib/clientTone'
import type { StudioData, Task, TeamMember } from '../types/studio'
import type { useStudio } from '../hooks/useStudio'

type Actions = ReturnType<typeof useStudio>['actions']
type StatusFilter = 'open' | 'done'

const TASK_EDITOR_SESSION_KEY='4bit-task-editor-session-v1'

type TaskEditorSession={
  mode:'create'|'edit'
  taskId?:string
  date:string|null
}

function readTaskEditorSession():TaskEditorSession|null {
  try{
    const raw=sessionStorage.getItem(TASK_EDITOR_SESSION_KEY)
    if(!raw) return null
    const parsed=JSON.parse(raw) as Partial<TaskEditorSession>
    if(parsed.mode!=='create' && parsed.mode!=='edit') return null
    return {
      mode:parsed.mode,
      taskId:typeof parsed.taskId==='string' ? parsed.taskId : undefined,
      date:typeof parsed.date==='string' ? parsed.date : null,
    }
  }catch{
    return null
  }
}

function writeTaskEditorSession(session:TaskEditorSession) {
  try{ sessionStorage.setItem(TASK_EDITOR_SESSION_KEY,JSON.stringify(session)) }catch{}
}

function clearTaskEditorSession() {
  try{ sessionStorage.removeItem(TASK_EDITOR_SESSION_KEY) }catch{}
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}

function rollingDays(start: Date, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate())
    date.setDate(date.getDate() + index)
    return date
  })
}

function assigneeTone(name?: string) {
  const value = (name ?? '').trim().toLowerCase()
  if (value === 'flavio') return 'assignee-flavio'
  if (value === 'edoardo') return 'assignee-edoardo'
  if (value === 'francesco') return 'assignee-francesco'
  if (value === 'matteo') return 'assignee-matteo'
  let hash = 0
  for (const char of value) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0
  return `assignee-tone-${Math.abs(hash) % 4}`
}

function sortTasks(tasks: Task[]) {
  return [...tasks].sort((a,b) => {
    const order = (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    if (order !== 0) return order
    return a.createdAt.localeCompare(b.createdAt)
  })
}

export function TasksPage({ data, actions, createSignal, onCelebrate }: { data: StudioData; actions: Actions; createSignal: number; onCelebrate: () => void }) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('open')
  const [clientFilter, setClientFilter] = useState('all')
  const [memberFilter, setMemberFilter] = useState('all')
  const [onlyDaysWithTasks, setOnlyDaysWithTasks] = useState(() => localStorage.getItem('4bit.tasks.onlyDays') === '1')
  const [jumpDate, setJumpDate] = useState('')
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [newTaskDate, setNewTaskDate] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [overdueOpen, setOverdueOpen] = useState(false)
  const [backlogOpen, setBacklogOpen] = useState(false)
  const [filtersOpen,setFiltersOpen] = useState(false)
  const [briefOpen,setBriefOpen] = useState(false)
  const [memberEditor,setMemberEditor] = useState<TeamMember|null>(null)
  const filterPanelRef=useRef<HTMLDivElement>(null)
  const editorRestoreAttempted=useRef(false)

  useEffect(() => {
    localStorage.setItem('4bit.tasks.onlyDays', onlyDaysWithTasks ? '1' : '0')
  }, [onlyDaysWithTasks])

  useEffect(()=>{
    if(!filtersOpen) return
    const close=(event:MouseEvent)=>{
      if(filterPanelRef.current && !filterPanelRef.current.contains(event.target as Node)) setFiltersOpen(false)
    }
    document.addEventListener('mousedown',close)
    return ()=>document.removeEventListener('mousedown',close)
  },[filtersOpen])

  useEffect(() => {
    if (createSignal > 0) openCreate(null)
  }, [createSignal])

  useEffect(()=>{
    if(editorRestoreAttempted.current || editorOpen) return
    const session=readTaskEditorSession()
    if(!session){
      editorRestoreAttempted.current=true
      return
    }

    if(session.mode==='create'){
      setEditingTask(null)
      setNewTaskDate(session.date)
      setEditorOpen(true)
      editorRestoreAttempted.current=true
      return
    }

    if(session.taskId){
      const found=data.tasks.find(task=>task.id===session.taskId)
      if(found){
        setEditingTask(found)
        setNewTaskDate(found.dueDate ?? session.date)
        setEditorOpen(true)
        editorRestoreAttempted.current=true
      }else if(data.tasks.length){
        clearTaskEditorSession()
        editorRestoreAttempted.current=true
      }
    }
  },[data.tasks,editorOpen])

  const today = useMemo(() => new Date(), [])
  const todayKey = todayISO(today)
  const days = useMemo(() => rollingDays(today, 180), [today])
  const orderedClients = useMemo(
    () => [...data.clients]
      .filter(client => client.status !== 'archived' && client.status !== 'lead')
      .sort((a,b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [data.clients],
  )

  const filtered = useMemo(() => {
    return data.tasks.filter(task => {
      if (statusFilter === 'open' && task.status === 'done') return false
      if (statusFilter === 'done' && task.status !== 'done') return false
      if (clientFilter === '__internal' && task.clientId) return false
      if (clientFilter !== 'all' && clientFilter !== '__internal' && task.clientId !== clientFilter) return false
      if (memberFilter === '__unassigned' && task.assigneeId) return false
      if (memberFilter !== 'all' && memberFilter !== '__unassigned' && task.assigneeId !== memberFilter) return false
      return true
    })
  }, [data.tasks, statusFilter, clientFilter, memberFilter])

  const completedTasks = useMemo(
    () => [...filtered].sort((a,b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)),
    [filtered],
  )

  const overdue = useMemo(() => sortTasks(filtered.filter(task => task.dueDate && task.dueDate < todayKey)), [filtered, todayKey])
  const overdueAssignees = useMemo(() => {
    const namesById = new Map(data.members.map(member => [member.id, member.name]))
    const totalsByName = new Map<string, number>()
    for (const task of overdue) {
      const name = (task.assigneeId && namesById.get(task.assigneeId)) || 'Da assegnare'
      totalsByName.set(name, (totalsByName.get(name) ?? 0) + 1)
    }
    return [...totalsByName].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it'))
  }, [overdue, data.members])
  const backlog = useMemo(() => sortTasks(filtered.filter(task => !task.dueDate)), [filtered])
  const byDate = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const task of filtered) {
      if (!task.dueDate || task.dueDate < todayKey) continue
      const group = map.get(task.dueDate) ?? []
      group.push(task)
      map.set(task.dueDate, group)
    }
    for (const [key, group] of map) map.set(key, sortTasks(group))
    return map
  }, [filtered, todayKey])

  const visibleDays = useMemo(() => {
    if (!onlyDaysWithTasks) return days
    return days.filter(date => (byDate.get(dateKey(date))?.length ?? 0) > 0)
  }, [days, byDate, onlyDaysWithTasks])

  const activeFilterCount =
    (clientFilter !== 'all' ? 1 : 0) +
    (memberFilter !== 'all' ? 1 : 0) +
    (statusFilter === 'open' && onlyDaysWithTasks ? 1 : 0)

  function resetFilters(){
    setClientFilter('all')
    setMemberFilter('all')
    setOnlyDaysWithTasks(false)
    setJumpDate('')
  }

  const client = (id: string | null) => data.clients.find(c => c.id === id)
  const member = (id: string | null) => data.members.find(m => m.id === id)

  function openCreate(date: string | null) {
    setEditingTask(null)
    setNewTaskDate(date)
    setEditorOpen(true)
    writeTaskEditorSession({mode:'create',date})
  }

  function openEdit(task: Task) {
    setEditingTask(task)
    setNewTaskDate(task.dueDate)
    setEditorOpen(true)
    writeTaskEditorSession({mode:'edit',taskId:task.id,date:task.dueDate})
  }

  function closeEditor() {
    clearTaskEditorSession()
    setEditorOpen(false)
    setEditingTask(null)
  }

  async function toggleComplete(task: Task) {
    if (task.status !== 'done') onCelebrate()
    await actions.setTaskStatus(task.id, task.status === 'done' ? 'todo' : 'done')
  }

  async function moveTask(taskId: string, dueDate: string | null) {
    const target = sortTasks(data.tasks.filter(task => task.id !== taskId && task.dueDate === dueDate))
    await actions.reorderTasks([...target.map(task => task.id), taskId], dueDate)
  }

  async function reorderTask(draggedId: string, targetId: string, dueDate: string | null, position: 'before' | 'after') {
    if (draggedId === targetId) return
    const group = sortTasks(data.tasks.filter(task => task.dueDate === dueDate && task.id !== draggedId))
    const dragged = data.tasks.find(task => task.id === draggedId)
    if (!dragged) return
    const targetIndex = group.findIndex(task => task.id === targetId)
    if (targetIndex < 0) return
    group.splice(position === 'after' ? targetIndex + 1 : targetIndex, 0, dragged)
    await actions.reorderTasks(group.map(task => task.id), dueDate)
  }

  function jumpToDate(date = jumpDate) {
    if (!date) return
    if (onlyDaysWithTasks && !(byDate.get(date)?.length ?? 0)) {
      setOnlyDaysWithTasks(false)
      window.setTimeout(() => jumpNode(date), 70)
      return
    }
    jumpNode(date)
  }

  function jumpNode(key: string) {
    const node = document.getElementById(`task-day-${key}`)
    if (!node) return
    node.scrollIntoView({ behavior:'smooth', block:'center' })
    node.classList.remove('day-row-found')
    requestAnimationFrame(() => node.classList.add('day-row-found'))
    window.setTimeout(() => node.classList.remove('day-row-found'), 1400)
  }

  const taskCard = (task: Task, dueDate: string | null) => {
    const c = client(task.clientId)
    const m = member(task.assigneeId)

    return <article
      key={task.id}
      draggable
      className={`todo-task-card ${task.status === 'done' ? 'is-done' : ''}`}
      onDragStart={event => {
        event.dataTransfer.setData('text/4bit-task', task.id)
        event.dataTransfer.effectAllowed = 'move'
      }}
      onDragOver={event => {
        if (event.dataTransfer.types.includes('text/4bit-task')) event.preventDefault()
      }}
      onDrop={event => {
        event.preventDefault()
        event.stopPropagation()
        const draggedId = event.dataTransfer.getData('text/4bit-task')
        if (!draggedId) return
        const rect = event.currentTarget.getBoundingClientRect()
        const position = event.clientY > rect.top + rect.height / 2 ? 'after' : 'before'
        void reorderTask(draggedId, task.id, dueDate, position)
      }}
    >
      <button className="todo-task-check" onClick={() => void toggleComplete(task)} aria-label={task.status === 'done' ? 'Riapri task' : 'Completa task'}>
        {task.status === 'done' ? <Check size={14}/> : <span/>}
      </button>

      <button className="todo-task-content" onClick={() => openEdit(task)}>
        <div className="todo-task-topline">
          <h3>{task.title}</h3>
          <span className={`todo-assignee ${m ? assigneeTone(m.name) : 'unassigned'}`}>
            <span>{m ? m.name.slice(0,1).toUpperCase() : '?'}</span>
            {m?.name ?? 'Non assegnata'}
          </span>
        </div>
        <div className="todo-task-meta">
          {c
            ? <span className="task-client-chip" style={clientChipStyle(c.id, data.clients)}><ClientLogo logoUrl={c.logoUrl} name={c.name} size="sm"/>{c.name}</span>
            : <span className="task-internal-chip">4Bit Studio</span>}
        </div>
        {task.description && <p>{task.description}</p>}
      </button>

      <div className="todo-task-side">
        <GripVertical className="todo-grip" size={15}/>
        <button className="task-more-button" onClick={() => openEdit(task)} aria-label="Modifica task"><MoreHorizontal size={16}/></button>
      </div>
    </article>
  }

  const completedTaskCard = (task: Task) => {
    const c = client(task.clientId)
    const m = member(task.assigneeId)

    return <article key={task.id} className="todo-task-card completed-task-card is-done">
      <button className="todo-task-check" onClick={() => void toggleComplete(task)} aria-label="Riapri task"><Check size={14}/></button>
      <button className="todo-task-content" onClick={() => openEdit(task)}>
        <div className="todo-task-topline">
          <h3>{task.title}</h3>
          <span className={`todo-assignee ${m ? assigneeTone(m.name) : 'unassigned'}`}>
            <span>{m ? m.name.slice(0,1).toUpperCase() : '?'}</span>
            {m?.name ?? 'Non assegnata'}
          </span>
        </div>
        <div className="todo-task-meta">
          {c
            ? <span className="task-client-chip" style={clientChipStyle(c.id, data.clients)}><ClientLogo logoUrl={c.logoUrl} name={c.name} size="sm"/>{c.name}</span>
            : <span className="task-internal-chip">4Bit Studio</span>}
        </div>
        {task.description && <p>{task.description}</p>}
      </button>
      <div className="todo-task-side">
        <button className="task-more-button" onClick={() => openEdit(task)} aria-label="Modifica task"><MoreHorizontal size={16}/></button>
      </div>
    </article>
  }

  return <>
    <section className="todo-planner-page">
      <div className="todo-planner-head">
        <div>
          <p className="eyebrow">Planner operativo</p>
          <h2>Task</h2>
        </div>
      </div>

      <div className="todo-toolbar task-toolbar-compact">
        <div className="task-filter-with-count">
          <div className="segmented task-filter task-filter-two">
            <button onClick={() => setStatusFilter('open')} className={statusFilter === 'open' ? 'active' : ''}>Aperte</button>
            <button onClick={() => setStatusFilter('done')} className={statusFilter === 'done' ? 'active' : ''}>Completate</button>
          </div>
          <span className="task-filter-counter"><strong>{filtered.length}</strong> task</span>
        </div>

        <div className="task-filter-popover-wrap" ref={filterPanelRef}>
          <button
            type="button"
            className={`task-filter-trigger ${filtersOpen ? 'is-open' : ''} ${activeFilterCount ? 'has-active' : ''}`}
            onClick={()=>setFiltersOpen(value=>!value)}
            aria-expanded={filtersOpen}
          >
            <Filter size={14}/>
            <span>Filtri</span>
            {activeFilterCount>0 && <b>{activeFilterCount}</b>}
            <ChevronDown size={14}/>
          </button>

          {filtersOpen && <div className="task-filter-popover">
            <div className="task-filter-popover-head">
              <div><small>Personalizza la vista</small><strong>Filtri task</strong></div>
              <button type="button" className="icon-button tiny" onClick={()=>setFiltersOpen(false)} aria-label="Chiudi filtri"><X size={14}/></button>
            </div>

            <div className="task-filter-popover-grid">
              <label className="task-filter-field">
                <span>Lavoro</span>
                <select value={clientFilter} onChange={e => setClientFilter(e.target.value)}>
                  <option value="all">Tutti i lavori</option>
                  <option value="__internal">4Bit Studio / Interno</option>
                  {orderedClients.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
                </select>
              </label>

              <label className="task-filter-field">
                <span>Persona</span>
                <select value={memberFilter} onChange={e => setMemberFilter(e.target.value)}>
                  <option value="all">Tutto il team</option>
                  <option value="__unassigned">Non assegnate</option>
                  {data.members.filter(m => m.active).map(m => <option value={m.id} key={m.id}>{m.name}</option>)}
                </select>
              </label>

              {statusFilter === 'open' && <label className="task-filter-toggle-row">
                <span><strong>Solo giorni con attività</strong><small>Nasconde i giorni vuoti.</small></span>
                <input type="checkbox" checked={onlyDaysWithTasks} onChange={e => setOnlyDaysWithTasks(e.target.checked)}/>
                <i><span/></i>
              </label>}

              {statusFilter === 'open' && <div className="task-filter-date-row">
                <span><strong>Vai alla data</strong><small>Salta direttamente al giorno scelto.</small></span>
                <div>
                  <CalendarSearch size={14}/>
                  <input type="date" value={jumpDate} min={todayKey} onChange={e=>setJumpDate(e.target.value)}/>
                  <button type="button" disabled={!jumpDate} onClick={() => { jumpToDate(); setFiltersOpen(false) }}><MoveRight size={14}/></button>
                </div>
              </div>}
            </div>

            <div className="task-filter-popover-actions">
              <button type="button" className="task-filter-reset" onClick={resetFilters} disabled={!activeFilterCount && !jumpDate}><RotateCcw size={13}/> Azzera</button>
              <button type="button" className="primary-button compact" onClick={()=>setFiltersOpen(false)}>Fatto</button>
            </div>
          </div>}
        </div>
      </div>

      {statusFilter === 'open' ? <div className="todo-planner-grid">
        <main className="todo-calendar-main">
          <div className={`todo-mobile-quick-panels ${overdueOpen || backlogOpen ? 'has-open-panel' : ''}`}>
          {statusFilter === 'open' && overdue.length > 0 && <section className={`todo-overdue-panel todo-overdue-collapsible ${overdueOpen?'is-open':''}`}>
            <button
              type="button"
              className="todo-overdue-toggle"
              onClick={()=>setOverdueOpen(value=>!value)}
              aria-expanded={overdueOpen}
            >
              <div className="todo-overdue-title-row">
                 <h3>Scadute</h3>
                 <div className="todo-overdue-owner-pills" aria-label="Task scadute per assegnatario">
                   {overdueAssignees.map(([name,count]) => <span key={name} className="todo-overdue-owner-pill">{name} <b>{count}</b></span>)}
                 </div>
               </div>
              <span className="todo-overdue-count">{overdue.length}</span>
              <ChevronDown size={17} className="todo-overdue-chevron"/>
            </button>
            {overdueOpen && <div className="task-assignee-groups todo-overdue-list">
              {[...new Set(overdue.map(task=>task.assigneeId ?? '__unassigned'))].map(assigneeKey=>{
                const assigneeTasks=overdue.filter(task=>(task.assigneeId ?? '__unassigned')===assigneeKey)
                return <div className="task-assignee-card-grid" key={assigneeKey}>
                  {assigneeTasks.map(task=>taskCard(task,task.dueDate))}
                </div>
              })}
            </div>}
          </section>}

          {statusFilter === 'open' && backlog.length > 0 && <section
            className={`todo-overdue-panel todo-overdue-collapsible todo-backlog-mobile ${backlogOpen?'is-open':''}`}
            onDragOver={event => {
              if (event.dataTransfer.types.includes('text/4bit-task')) event.preventDefault()
            }}
            onDrop={event => {
              const id = event.dataTransfer.getData('text/4bit-task')
              if (id) void moveTask(id,null)
            }}
          >
            <button
              type="button"
              className="todo-overdue-toggle"
              onClick={()=>setBacklogOpen(value=>!value)}
              aria-expanded={backlogOpen}
            >
              <div><p className="eyebrow">Da pianificare</p><h3>Senza data</h3></div>
              <span className="todo-overdue-count">{backlog.length}</span>
              <ChevronDown size={17} className="todo-overdue-chevron"/>
            </button>
            {backlogOpen && <>
              <div className="todo-task-stack todo-overdue-list">{backlog.map(task => taskCard(task,null))}</div>
              <button className="todo-backlog-add todo-backlog-mobile-add icon-only-add" title="Nuova attività senza data" aria-label="Nuova attività senza data" onClick={() => openCreate(null)}><Plus size={15}/></button>
            </>}
          </section>}
          </div>

          <div className="todo-calendar-panel">
            {visibleDays.map(date => {
              const key = dateKey(date)
              const tasks = byDate.get(key) ?? []
              const isToday = key === todayKey
              return <section
                id={`task-day-${key}`}
                key={key}
                className={`todo-day-row ${isToday ? 'is-today' : ''} ${tasks.length ? '' : 'is-empty'}`}
                onDragOver={event => {
                  if (event.dataTransfer.types.includes('text/4bit-task')) event.preventDefault()
                }}
                onDrop={event => {
                  const draggedId = event.dataTransfer.getData('text/4bit-task')
                  if (draggedId) void moveTask(draggedId,key)
                }}
              >
                <div className="todo-day-date">
                  <div className={`todo-day-number ${isToday ? 'today' : ''}`}>{date.getDate()}</div>
                  <div>
                    <p>{new Intl.DateTimeFormat('it-IT',{month:'short'}).format(date)}</p>
                    <span>{new Intl.DateTimeFormat('it-IT',{weekday:'long'}).format(date)}</span>
                  </div>
                  {isToday && <b>Oggi</b>}
                </div>

                <div className="todo-day-body">
                  <div className="task-assignee-groups">
                    {[...new Set(tasks.map(task=>task.assigneeId ?? '__unassigned'))].map(assigneeKey=>{
                      const assigneeTasks=tasks.filter(task=>(task.assigneeId ?? '__unassigned')===assigneeKey)
                      return <div className="task-assignee-card-grid" key={assigneeKey}>
                        {assigneeTasks.map(task=>taskCard(task,key))}
                      </div>
                    })}
                  </div>
                  <button className="todo-add-row icon-only-add" title="Aggiungi attività" aria-label="Aggiungi attività" onClick={() => openCreate(key)}><Plus size={15}/></button>
                </div>
              </section>
            })}

            {onlyDaysWithTasks && visibleDays.length === 0 && <div className="empty-page-mini">Nessuna attività pianificata con questi filtri.</div>}
          </div>
        </main>

        <aside className="todo-desktop-side">
        <section
          className="todo-backlog todo-backlog-desktop"
          onDragOver={event => {
            if (event.dataTransfer.types.includes('text/4bit-task')) event.preventDefault()
          }}
          onDrop={event => {
            const id = event.dataTransfer.getData('text/4bit-task')
            if (id) void moveTask(id,null)
          }}
        >
          <div className="todo-backlog-head">
            <div><Inbox size={16}/><div><p>Senza data</p><span>Da pianificare</span></div></div>
            <b>{backlog.length}</b>
          </div>
          <div className="todo-backlog-list">{backlog.map(task => taskCard(task,null))}</div>
          <button className="todo-backlog-add icon-only-add" title="Nuova attività senza data" aria-label="Nuova attività senza data" onClick={() => openCreate(null)}><Plus size={15}/></button>
        </section>
        <button type="button" className="task-brief-trigger" onClick={()=>setBriefOpen(true)}><span>Task, in breve</span><ChevronDown size={16}/></button>
        </aside>
      </div> : <section className="todo-completed-panel">
        <div className="todo-completed-head">
          <h3>Task completate</h3>
          <span>{completedTasks.length}</span>
        </div>
        <div className="todo-completed-list">
          {completedTasks.map(completedTaskCard)}
          {!completedTasks.length && <div className="empty-page-mini">Nessuna task completata con questi filtri.</div>}
        </div>
      </section>}
    </section>

    {briefOpen && <div className="task-brief-desktop-modal"><Modal title="Task, in breve" onClose={()=>setBriefOpen(false)}><TaskBrief data={data} today={todayKey} onMember={member=>{setBriefOpen(false);setMemberEditor(member)}}/></Modal></div>}
    {memberEditor && <RecordEditorModal kind="member" record={memberEditor} data={data} actions={actions} onClose={()=>setMemberEditor(null)}/>}
    <TaskEditorModal
      open={editorOpen}
      task={editingTask}
      initialDate={newTaskDate}
      data={data}
      actions={actions}
      onClose={closeEditor}
    />
  </>
}

function TaskBrief({data,today,onMember}:{data:StudioData;today:string;onMember:(member:TeamMember)=>void}) {
  const open=data.tasks.filter(task=>task.status!=='done')
  const done=data.tasks.filter(task=>task.status==='done')
  const overdue=open.filter(task=>task.dueDate && task.dueDate<today)
  const nextWeek=new Date(today+'T12:00:00')
  nextWeek.setDate(nextWeek.getDate()+7)
  const soon=open.filter(task=>task.dueDate && task.dueDate>=today && task.dueDate<=dateKey(nextWeek))
  return <div className="task-brief">
    <div className="task-brief-metrics">
      <div><span>Aperte</span><strong>{open.length}</strong></div>
      <div><span>Scadute</span><strong>{overdue.length}</strong></div>
      <div><span>Entro 7 giorni</span><strong>{soon.length}</strong></div>
      <div><span>Completate</span><strong>{data.tasks.length ? Math.round(done.length/data.tasks.length*100) : 0}%</strong></div>
    </div>
    <div className="task-brief-members">
      {data.members.filter(member=>member.active).map(member=><button type="button" className={`task-brief-member ${memberToneClass(member.name)}`} key={member.id} title={`Modifica ${member.name}`} onClick={()=>onMember(member)}>
        <span className="compensation-team-avatar">{member.name.slice(0,1).toUpperCase()}</span>
        <strong>{member.name}</strong>
        <span>{open.filter(task=>task.assigneeId===member.id).length} aperte</span>
      </button>)}
    </div>
  </div>
}

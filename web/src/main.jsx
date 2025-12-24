import { render } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'

const api = {
  async req(method, path, body, token) {
    const r = await fetch(`/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    })
    if (!r.ok) throw new Error(await r.text())
    return r.headers.get('content-type')?.includes('application/json') ? r.json() : null
  },
  get(path, token) { return api.req('GET', path, undefined, token) },
  post(path, body, token) { return api.req('POST', path, body, token) },
}

function Card({ title, children }) {
  return (
    <section style={{ border: '1px solid #ddd', padding: 12, borderRadius: 12, marginBottom: 12 }}>
      <h2 style={{ margin: '0 0 10px 0' }}>{title}</h2>
      {children}
    </section>
  )
}

function ErrorBox({ err }) {
  if (!err) return null
  return <div style={{ background: '#ffe3e3', padding: 10, borderRadius: 10, marginBottom: 12, whiteSpace: 'pre-wrap' }}>{err}</div>
}

function Bar({ children }) {
  return <div style={{ display:'flex', gap:8, flexWrap:'wrap', alignItems:'center', marginBottom: 10 }}>{children}</div>
}

function Btn({ children, onClick, danger, style }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '8px 12px',
        borderRadius: 10,
        border: '1px solid #ddd',
        background: danger ? '#ffe3e3' : 'white',
        cursor: 'pointer',
        ...style
      }}
    >{children}</button>
  )
}

function Input({ value, onInput, placeholder, type="text", style }) {
  return <input value={value} onInput={e => onInput(e.target.value)} placeholder={placeholder} type={type} style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd', ...style }} />
}

function Select({ value, onChange, options, style }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd', ...style }}>
      {options.map(o => <option key={String(o.value)} value={o.value}>{o.label}</option>)}
    </select>
  )
}

function Table({ columns, rows, rowKey }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          {columns.map(c => <th key={c} style={{ textAlign:'left', borderBottom:'1px solid #ddd', padding:'6px 0' }}>{c}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, idx) => (
          <tr key={rowKey ? rowKey(r) : idx}>
            {r.map((cell, j) => <td key={j} style={{ padding:'8px 0', borderBottom:'1px solid #f2f2f2', verticalAlign:'top' }}>{cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Login({ onLogin }) {
  const [login, setLogin] = useState('admin')
  const [password, setPassword] = useState('admin')
  const [err, setErr] = useState('')

  async function submit(e) {
    e.preventDefault()
    setErr('')
    try {
      const res = await api.post('/auth/login', { login, password })
      onLogin(res.token, res.role)
    } catch (e) { setErr(String(e)) }
  }

  return (
    <div style={{ maxWidth: 420, margin: '80px auto', fontFamily: 'system-ui, Arial' }}>
      <h1>Вход</h1>
      <ErrorBox err={err} />
      <form onSubmit={submit} style={{ display: 'grid', gap: 8 }}>
        <Input value={login} onInput={setLogin} placeholder="Логин" />
        <Input value={password} onInput={setPassword} placeholder="Пароль" type="password" />
        <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd' }}>Войти</button>
      </form>
      <p style={{ color: '#666' }}>По умолчанию: admin/admin</p>
    </div>
  )
}

function Nav({ role, page, setPage, onLogout }) {
  const items = useMemo(() => {
    const common = [{ id: 'exams', label: 'Экзамены (сегодня)' }]
    if (role === 'student') return [...common, { id: 'myResults', label: 'Оценки' }, { id: 'retakes', label: 'Пересдачи' }]
    if (role === 'teacher') return [...common, { id: 'teacher', label: 'Преподаватель' }]
    if (role === 'dean') return [...common, { id: 'dean', label: 'Деканат' }]
    if (role === 'admin') return [...common, { id: 'admin', label: 'Админ' }, { id: 'dean', label: 'Деканат' }, { id: 'teacher', label: 'Преподаватель' }]
    return common
  }, [role])

  return (
    <Bar>
      {items.map(it => (
        <button key={it.id} onClick={() => setPage(it.id)}
          style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid #ddd', background: page === it.id ? '#f0f0f0' : 'white' }}>
          {it.label}
        </button>
      ))}
      <div style={{ flex: 1 }} />
      <Btn onClick={onLogout}>Выйти</Btn>
    </Bar>
  )
}

function ExamsToday({ token }) {
  const [items, setItems] = useState([])
  const [err, setErr] = useState('')
  useEffect(() => {
    api.get('/reports/exams/today', token).then(setItems).catch(e => setErr(String(e)))
  }, [token])

  return (
    <Card title="Экзамены на сегодня">
      <ErrorBox err={err} />
      {items.length === 0 ? <div style={{ color:'#666' }}>Нет экзаменов (или база пустая).</div> : (
        <Table
          columns={['ID','Время','ID группы','ID предмета','ID преподавателя']}
          rows={items.map(x => [
            x.id,
            new Date(x.exam_time).toLocaleString(),
            x.group_id,
            x.subject_id,
            x.teacher_id
          ])}
          rowKey={r => String(r[0])}
        />
      )}
    </Card>
  )
}

function StudentResults({ token }) {
  const [items, setItems] = useState([])
  const [err, setErr] = useState('')
  useEffect(() => {
    api.get('/student/my-results', token).then(setItems).catch(e => setErr(String(e)))
  }, [token])
  return (
    <Card title="Оценки (только мои)">
      <ErrorBox err={err} />
      {items.length === 0 ? <div style={{ color:'#666' }}>Оценок нет.</div> : (
        <Table
          columns={['ID','ID ведомости','оценка','присутсвие','введена']}
          rows={items.map(r => [
            r.id, r.sheet_id, (r.mark ?? '—'), (r.absence ? 'да':'нет'), new Date(r.entered_at).toLocaleString()
          ])}
          rowKey={r => String(r[0])}
        />
      )}
    </Card>
  )
}

function Retakes({ token }) {
  const [items, setItems] = useState([])
  const [err, setErr] = useState('')
  useEffect(() => {
    api.get('/retakes', token).then(setItems).catch(e => setErr(String(e)))
  }, [token])
  return (
    <Card title="Пересдачи">
      <ErrorBox err={err} />
      {items.length === 0 ? <div style={{ color:'#666' }}>Нет направлений.</div> : (
        <Table
          columns={['ID','subject_id','issue_date','reason','status','comment']}
          rows={items.map(x => [
            x.id, x.subject_id, x.issue_date, x.reason, x.status, (x.comment ?? '—')
          ])}
          rowKey={r => String(r[0])}
        />
      )}
    </Card>
  )
}

function TeacherPage({ token }) {
  const [exams, setExams] = useState([])
  const [err, setErr] = useState('')
  const [selectedExamId, setSelectedExamId] = useState('')
  const [sheetId, setSheetId] = useState('')
  const [students, setStudents] = useState([])
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [mark, setMark] = useState('5')
  const [absence, setAbsence] = useState(false)

  async function load() {
    setErr('')
    try {
      const data = await api.get('/teacher/my-exams', token)
      setExams(data)
      if (data[0] && !selectedExamId) setSelectedExamId(String(data[0].exam_id))
      const withSheet = data.find(x => x.sheet_id)
      if (withSheet && !sheetId) setSheetId(String(withSheet.sheet_id))
      const s = await api.get('/students', token)
      setStudents(s)
      if (s[0] && !selectedStudentId) setSelectedStudentId(String(s[0].id))
    } catch (e) { setErr(String(e)) }
  }
  useEffect(() => { load() }, [token])

  const selectedExam = useMemo(() => exams.find(x => String(x.exam_id) === String(selectedExamId)), [exams, selectedExamId])

  useEffect(() => {
    if (!selectedExam) return
    if (selectedExam.sheet_id) setSheetId(String(selectedExam.sheet_id))
  }, [selectedExamId])

  async function submit(e) {
    e.preventDefault()
    setErr('')
    try {
      if (!sheetId) throw new Error('У выбранного экзамена нет ведомости. Создай её в "Деканат → Ведомости".')
      await api.post('/teacher/results', {
        sheet_id: Number(sheetId),
        student_id: Number(selectedStudentId),
        mark: absence ? null : Number(mark),
        absence
      }, token)
      alert('Сохранено (если запись уже была — обновлено)')
    } catch (e) { setErr(String(e)) }
  }

  return (
    <>
      <Card title="Мои экзамены">
        <ErrorBox err={err} />
        {exams.length === 0 ? <div style={{ color:'#666' }}>Экзамены не найдены (или преподаватель не привязан).</div> : (
          <Table
            columns={['exam_id','date/time','group','subject','sheet']}
            rows={exams.map(x => [
              x.exam_id,
              new Date(x.exam_time).toLocaleString(),
              x.group_code,
              x.subject_name,
              x.sheet_id ?? 'нет'
            ])}
            rowKey={r => String(r[0])}
          />
        )}
      </Card>

      <Card title="Выставить/исправить оценку">
        <ErrorBox err={err} />
        <form onSubmit={submit} style={{ display:'grid', gap: 10, maxWidth: 720 }}>
          <div>
            <div style={{ fontSize: 12, color:'#666', marginBottom: 4 }}>Экзамен</div>
            <Select
              value={selectedExamId}
              onChange={setSelectedExamId}
              options={exams.map(x => ({
                value: String(x.exam_id),
                label: `#${x.exam_id} — ${new Date(x.exam_time).toLocaleString()} — ${x.group_code} — ${x.subject_name}`
              }))}
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <div style={{ fontSize: 12, color:'#666', marginBottom: 4 }}>Ведомость (sheet)</div>
            <Input value={sheetId} onInput={setSheetId} placeholder="sheet_id (автозаполняется)" style={{ width:'100%' }} />
          </div>

          <div>
            <div style={{ fontSize: 12, color:'#666', marginBottom: 4 }}>Студент</div>
            <Select
              value={selectedStudentId}
              onChange={setSelectedStudentId}
              options={students.map(s => ({ value: String(s.id), label: `#${s.id} — ${s.last_name} ${s.first_name} (group ${s.group_id})` }))}
              style={{ width: '100%' }}
            />
          </div>

          <label style={{ display:'flex', gap: 8, alignItems:'center' }}>
            <input type="checkbox" checked={absence} onChange={e => setAbsence(e.target.checked)} />
            Неявка
          </label>

          <div>
            <div style={{ fontSize: 12, color:'#666', marginBottom: 4 }}>Оценка</div>
            <Select
              value={mark}
              onChange={setMark}
              options={[{value:'5',label:'5'},{value:'4',label:'4'},{value:'3',label:'3'},{value:'2',label:'2'}]}
              style={{ width: 140 }}
            />
          </div>

          <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd', width: 260 }}>Сохранить</button>
        </form>
      </Card>
    </>
  )
}

function AdminPage({ token }) {
  const tabs = [
    {id:'users', label:'Пользователи'},
    {id:'departments', label:'Кафедры'},
    {id:'subjects', label:'Дисциплины'},
  ]
  const [tab, setTab] = useState('users')
  return (
    <>
      <Bar>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ padding:'8px 12px', borderRadius:10, border:'1px solid #ddd', background: tab===t.id ? '#f0f0f0' : 'white' }}>
            {t.label}
          </button>
        ))}
      </Bar>
      {tab==='users' && <AdminUsers token={token} />}
      {tab==='departments' && <AdminDepartments token={token} />}
      {tab==='subjects' && <AdminSubjects token={token} />}
    </>
  )
}

function AdminUsers({ token }) {
  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  const [err, setErr] = useState('')
  const [login, setLogin] = useState('')
  const [pwd, setPwd] = useState('')
  const [role, setRole] = useState('student')

  const [selectedUserId, setSelectedUserId] = useState('')
  const [setRoleTo, setSetRoleTo] = useState('student')
  const [setActiveTo, setSetActiveTo] = useState('true')
  const [newPass, setNewPass] = useState('')

  async function load() {
    setErr('')
    try {
      const [u, r] = await Promise.all([
        api.get('/admin/users', token),
        api.get('/admin/roles', token)
      ])
      setUsers(u); setRoles(r)
      if (!r.find(x => x.code === role) && r[0]) setRole(r[0].code)
      if (!selectedUserId && u[0]) setSelectedUserId(String(u[0].id))
      if (!setRoleTo && r[0]) setSetRoleTo(r[0].code)
    } catch (e) { setErr(String(e)) }
  }
  useEffect(() => { load() }, [token])

  async function create(e) {
    e.preventDefault()
    setErr('')
    try {
      await api.post('/admin/users', { login, password: pwd, role_code: role, is_active: true }, token)
      setLogin(''); setPwd('')
      await load()
    } catch (e) { setErr(String(e)) }
  }

  async function applyRole(){
    setErr('')
    try{
      await api.post(`/admin/users/${Number(selectedUserId)}/set-role?role_code_in=${encodeURIComponent(setRoleTo)}`, null, token)
      await load()
    } catch(e){ setErr(String(e)) }
  }
  async function applyActive(){
    setErr('')
    try{
      const v = setActiveTo === 'true'
      await api.post(`/admin/users/${Number(selectedUserId)}/set-active?is_active=${v}`, null, token)
      await load()
    } catch(e){ setErr(String(e)) }
  }
  async function applyPassword(){
    setErr('')
    try{
      if (!newPass) throw new Error('Введите новый пароль')
      await api.post(`/admin/users/${Number(selectedUserId)}/set-password?new_password=${encodeURIComponent(newPass)}`, null, token)
      setNewPass('')
      await load()
      alert('Пароль изменён')
    } catch(e){ setErr(String(e)) }
  }

  return (
    <Card title="Admin: пользователи">
      <ErrorBox err={err} />

      <h3 style={{ marginTop: 0 }}>Создать пользователя (для admin/dean и служебных случаев)</h3>
      <form onSubmit={create} style={{ display:'grid', gap: 10, maxWidth: 520, marginBottom: 14 }}>
        <Input value={login} onInput={setLogin} placeholder="login" />
        <Input value={pwd} onInput={setPwd} placeholder="password" />
        <Select value={role} onChange={setRole} options={roles.map(r => ({ value: r.code, label: r.code }))} />
        <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd', width: 220 }}>Создать</button>
      </form>

      <h3>Управление существующим пользователем</h3>
      <Bar>
        <Select
          value={selectedUserId}
          onChange={setSelectedUserId}
          options={users.map(u => ({ value: String(u.id), label: `#${u.id} — ${u.login} (${u.role_code}) ${u.is_active ? '' : '[inactive]'}` }))}
          style={{ minWidth: 380, flex: 1 }}
        />
      </Bar>

      <Bar>
        <Select value={setRoleTo} onChange={setSetRoleTo} options={roles.map(r => ({ value: r.code, label: `роль: ${r.code}` }))} />
        <Btn onClick={applyRole}>Сменить роль</Btn>

        <Select value={setActiveTo} onChange={setSetActiveTo} options={[{value:'true',label:'активен'},{value:'false',label:'заблокирован'}]} />
        <Btn onClick={applyActive}>Применить</Btn>
      </Bar>

      <Bar>
        <Input value={newPass} onInput={setNewPass} placeholder="новый пароль" style={{ width: 260 }} />
        <Btn onClick={applyPassword}>Сменить пароль</Btn>
      </Bar>

      <details>
        <summary>Показать таблицу пользователей</summary>
        <Table
          columns={['id','login','role','active']}
          rows={users.map(u => [u.id, u.login, u.role_code, u.is_active ? 'да' : 'нет'])}
          rowKey={r => String(r[0])}
        />
      </details>
    </Card>
  )
}

function AdminDepartments({ token }) {
  const [items, setItems] = useState([])
  const [name, setName] = useState('')
  const [err, setErr] = useState('')

  async function load() {
    setErr('')
    try { setItems(await api.get('/departments', token)) } catch(e){ setErr(String(e)) }
  }
  useEffect(() => { load() }, [token])

  async function add(e){
    e.preventDefault()
    setErr('')
    try { await api.post('/departments', { name }, token); setName(''); await load() } catch(e){ setErr(String(e)) }
  }

  async function rename(deptId){
    const newName = prompt('Новое название кафедры:', '')
    if (!newName) return
    setErr('')
    try { await api.post(`/departments/${deptId}/rename?new_name=${encodeURIComponent(newName)}`, null, token); await load() } catch(e){ setErr(String(e)) }
  }

  async function del(deptId){
    if (!confirm(`Удалить кафедру #${deptId}?`)) return
    setErr('')
    try { await api.post(`/departments/${deptId}/delete`, null, token); await load() } catch(e){ setErr(String(e)) }
  }

  return (
    <Card title="Admin: кафедры">
      <ErrorBox err={err} />
      <form onSubmit={add} style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:12 }}>
        <Input value={name} onInput={setName} placeholder="Название кафедры" style={{ flex:1, minWidth:260 }} />
        <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd' }}>Добавить</button>
      </form>

      <Table
        columns={['id','название','действия']}
        rows={items.map(d => ([
          d.id,
          d.name,
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            <Btn onClick={() => rename(d.id)}>Переименовать</Btn>
            <Btn danger onClick={() => del(d.id)}>Удалить</Btn>
          </div>
        ]))}
        rowKey={r => String(r[0])}
      />
    </Card>
  )
}

function AdminSubjects({ token }) {
  const [items, setItems] = useState([])
  const [deps, setDeps] = useState([])
  const [name, setName] = useState('')
  const [att, setAtt] = useState('exam')
  const [depId, setDepId] = useState('')
  const [err, setErr] = useState('')

  async function load() {
    setErr('')
    try {
      const [s, d] = await Promise.all([api.get('/subjects', token), api.get('/departments', token)])
      setItems(s); setDeps(d)
      if (!depId && d[0]) setDepId(String(d[0].id))
    } catch (e) { setErr(String(e)) }
  }
  useEffect(() => { load() }, [token])

  async function add(e){
    e.preventDefault()
    setErr('')
    try { await api.post('/subjects', { name, att_type: att, department_id: Number(depId) }, token); setName(''); await load() } catch(e){ setErr(String(e)) }
  }

  async function del(subjectId){
    if (!confirm(`Удалить дисциплину #${subjectId}?`)) return
    setErr('')
    try { await api.post(`/subjects/${subjectId}/delete`, null, token); await load() } catch(e){ setErr(String(e)) }
  }

  return (
    <Card title="Admin: дисциплины">
      <ErrorBox err={err} />
      <form onSubmit={add} style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:12 }}>
        <Input value={name} onInput={setName} placeholder="Название" style={{ flex:1, minWidth:260 }} />
        <Select value={att} onChange={setAtt} options={[{value:'exam',label:'Экзамен'},{value:'credit',label:'Зачёт'}]} />
        <Select value={depId} onChange={setDepId} options={deps.map(d => ({ value: String(d.id), label: `${d.id}: ${d.name}` }))} />
        <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd' }}>Добавить</button>
      </form>

      <Table
        columns={['id','название','тип','кафедра','действия']}
        rows={items.map(s => ([
          s.id,
          s.name,
          s.att_type,
          s.department_id,
          <Btn danger onClick={() => del(s.id)}>Удалить</Btn>
        ]))}
        rowKey={r => String(r[0])}
      />
    </Card>
  )
}

function DeanPage({ token }) {
  const tabs = [
    {id:'groups', label:'Группы'},
    {id:'teachers', label:'Преподаватели + пользователь'},
    {id:'students', label:'Студенты + пользователь'},
    {id:'exams', label:'Экзамены'},
    {id:'sheets', label:'Ведомости + оценки'},
  ]
  const [tab, setTab] = useState('groups')
  return (
    <>
      <Bar>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ padding:'8px 12px', borderRadius:10, border:'1px solid #ddd', background: tab===t.id ? '#f0f0f0' : 'white' }}>
            {t.label}
          </button>
        ))}
      </Bar>
      {tab==='groups' && <DeanGroups token={token} />}
      {tab==='teachers' && <DeanTeachers token={token} />}
      {tab==='students' && <DeanStudents token={token} />}
      {tab==='exams' && <DeanExams token={token} />}
      {tab==='sheets' && <DeanSheets token={token} />}
    </>
  )
}

function DeanGroups({ token }) {
  const [items, setItems] = useState([])
  const [code, setCode] = useState('A-01')
  const [course, setCourse] = useState('1')
  const [dir, setDir] = useState('ПМИ')
  const [err, setErr] = useState('')

  async function load(){ setErr(''); try{ setItems(await api.get('/groups', token)) } catch(e){ setErr(String(e)) } }
  useEffect(() => { load() }, [token])

  async function add(e){
    e.preventDefault()
    setErr('')
    try{ await api.post('/groups', { code, course: Number(course), direction: dir }, token); await load() } catch(e){ setErr(String(e)) }
  }
  async function del(groupId){
    if (!confirm(`Удалить группу #${groupId}?`)) return
    setErr('')
    try{ await api.post(`/groups/${groupId}/delete`, null, token); await load() } catch(e){ setErr(String(e)) }
  }

  return (
    <Card title="Группы">
      <ErrorBox err={err} />
      <form onSubmit={add} style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:12 }}>
        <Input value={code} onInput={setCode} placeholder="Код" />
        <Input value={course} onInput={setCourse} placeholder="Курс" style={{ width: 90 }} />
        <Input value={dir} onInput={setDir} placeholder="Направление" style={{ flex:1, minWidth:200 }} />
        <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd' }}>Добавить</button>
      </form>

      <Table
        columns={['id','код','курс','направление','действия']}
        rows={items.map(g => ([
          g.id, g.code, g.course, g.direction,
          <Btn danger onClick={() => del(g.id)}>Удалить</Btn>
        ]))}
        rowKey={r => String(r[0])}
      />
    </Card>
  )
}

function DeanTeachers({ token }) {
  const [items, setItems] = useState([])
  const [deps, setDeps] = useState([])
  const [ln, setLn] = useState('')
  const [fn, setFn] = useState('')
  const [mn, setMn] = useState('')
  const [depId, setDepId] = useState('')
  const [ulog, setUlog] = useState('')
  const [upwd, setUpwd] = useState('')
  const [err, setErr] = useState('')

  async function load(){
    setErr('')
    try{
      const [t, d] = await Promise.all([api.get('/teachers', token), api.get('/departments', token)])
      setItems(t); setDeps(d)
      if (!depId && d[0]) setDepId(String(d[0].id))
    } catch(e){ setErr(String(e)) }
  }
  useEffect(() => { load() }, [token])

  async function add(e){
    e.preventDefault()
    setErr('')
    try{
      await api.post('/teachers', { last_name: ln, first_name: fn, middle_name: mn || null, department_id: Number(depId), user_login: ulog, user_password: upwd }, token)
      setLn(''); setFn(''); setMn(''); setUlog(''); setUpwd('')
      await load()
      alert('Преподаватель и пользователь созданы')
    } catch(e){ setErr(String(e)) }
  }
  async function del(teacherId){
    if (!confirm(`Удалить преподавателя #${teacherId}? (пользователь тоже удалится)`)) return
    setErr('')
    try{ await api.post(`/teachers/${teacherId}/delete`, null, token); await load() } catch(e){ setErr(String(e)) }
  }

  return (
    <Card title="Преподаватели (пользователь создаётся автоматически)">
      <ErrorBox err={err} />
      <form onSubmit={add} style={{ display:'grid', gap:8, marginBottom:12, maxWidth: 620 }}>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <Input value={ln} onInput={setLn} placeholder="Фамилия" style={{ flex:1, minWidth:180 }} />
          <Input value={fn} onInput={setFn} placeholder="Имя" style={{ flex:1, minWidth:180 }} />
          <Input value={mn} onInput={setMn} placeholder="Отчество (опц.)" style={{ flex:1, minWidth:180 }} />
        </div>
        <Select value={depId} onChange={setDepId} options={deps.map(d => ({ value: String(d.id), label: `${d.id}: ${d.name}` }))} />
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <Input value={ulog} onInput={setUlog} placeholder="login для входа" style={{ flex:1, minWidth:220 }} />
          <Input value={upwd} onInput={setUpwd} placeholder="password" style={{ flex:1, minWidth:220 }} />
        </div>
        <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd', width: 260 }}>Создать</button>
      </form>

      <Table
        columns={['id','ФИО','кафедра','user_id','действия']}
        rows={items.map(t => ([
          t.id,
          `${t.last_name} ${t.first_name} ${t.middle_name ?? ''}`.trim(),
          t.department_id,
          t.user_id ?? '—',
          <Btn danger onClick={() => del(t.id)}>Удалить</Btn>
        ]))}
        rowKey={r => String(r[0])}
      />
    </Card>
  )
}

function DeanStudents({ token }) {
  const [items, setItems] = useState([])
  const [groups, setGroups] = useState([])
  const [ln, setLn] = useState('')
  const [fn, setFn] = useState('')
  const [mn, setMn] = useState('')
  const [rb, setRb] = useState('')
  const [groupId, setGroupId] = useState('')
  const [ulog, setUlog] = useState('')
  const [upwd, setUpwd] = useState('')
  const [err, setErr] = useState('')

  async function load(){
    setErr('')
    try{
      const [s, g] = await Promise.all([api.get('/students', token), api.get('/groups', token)])
      setItems(s); setGroups(g)
      if (!groupId && g[0]) setGroupId(String(g[0].id))
    } catch(e){ setErr(String(e)) }
  }
  useEffect(() => { load() }, [token])

  async function add(e){
    e.preventDefault()
    setErr('')
    try{
      await api.post('/students', { last_name: ln, first_name: fn, middle_name: mn || null, record_book: rb, group_id: Number(groupId), user_login: ulog, user_password: upwd }, token)
      setLn(''); setFn(''); setMn(''); setRb(''); setUlog(''); setUpwd('')
      await load()
      alert('Студент и пользователь созданы')
    } catch(e){ setErr(String(e)) }
  }
  async function del(studentId){
    if (!confirm(`Удалить студента #${studentId}? (пользователь тоже удалится)`)) return
    setErr('')
    try{ await api.post(`/students/${studentId}/delete`, null, token); await load() } catch(e){ setErr(String(e)) }
  }

  return (
    <Card title="Студенты (пользователь создаётся автоматически)">
      <ErrorBox err={err} />
      <form onSubmit={add} style={{ display:'grid', gap:8, marginBottom:12, maxWidth: 720 }}>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <Input value={ln} onInput={setLn} placeholder="Фамилия" style={{ flex:1, minWidth:180 }} />
          <Input value={fn} onInput={setFn} placeholder="Имя" style={{ flex:1, minWidth:180 }} />
          <Input value={mn} onInput={setMn} placeholder="Отчество (опц.)" style={{ flex:1, minWidth:180 }} />
        </div>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <Input value={rb} onInput={setRb} placeholder="Зачётка" style={{ flex:1, minWidth:180 }} />
          <Select value={groupId} onChange={setGroupId} options={groups.map(g => ({ value: String(g.id), label: `${g.id}: ${g.code}` }))} />
        </div>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <Input value={ulog} onInput={setUlog} placeholder="login для входа" style={{ flex:1, minWidth:220 }} />
          <Input value={upwd} onInput={setUpwd} placeholder="password" style={{ flex:1, minWidth:220 }} />
        </div>
        <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd', width: 260 }}>Создать</button>
      </form>

      <Table
        columns={['id','ФИО','зачётка','группа','user_id','действия']}
        rows={items.map(s => ([
          s.id,
          `${s.last_name} ${s.first_name} ${s.middle_name ?? ''}`.trim(),
          s.record_book,
          s.group_id,
          s.user_id ?? '—',
          <Btn danger onClick={() => del(s.id)}>Удалить</Btn>
        ]))}
        rowKey={r => String(r[0])}
      />
    </Card>
  )
}

function DeanExams({ token }) {
  const [items, setItems] = useState([])
  const [subjects, setSubjects] = useState([])
  const [groups, setGroups] = useState([])
  const [teachers, setTeachers] = useState([])
  const [subjectId, setSubjectId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [dt, setDt] = useState('')
  const [err, setErr] = useState('')

  async function load(){
    setErr('')
    try{
      const [ex, sb, gr, te] = await Promise.all([
        api.get('/exams', token),
        api.get('/subjects', token),
        api.get('/groups', token),
        api.get('/teachers', token)
      ])
      setItems(ex); setSubjects(sb); setGroups(gr); setTeachers(te)
      if (!subjectId && sb[0]) setSubjectId(String(sb[0].id))
      if (!groupId && gr[0]) setGroupId(String(gr[0].id))
      if (!teacherId && te[0]) setTeacherId(String(te[0].id))
    } catch(e){ setErr(String(e)) }
  }
  useEffect(() => { load() }, [token])

  async function add(e){
    e.preventDefault()
    setErr('')
    try{
      const iso = dt ? new Date(dt).toISOString() : new Date().toISOString()
      await api.post('/exams', { subject_id: Number(subjectId), group_id: Number(groupId), teacher_id: Number(teacherId), exam_time: iso }, token)
      setDt('')
      await load()
    } catch(e){ setErr(String(e)) }
  }

  async function del(examId){
    if (!confirm(`Удалить экзамен #${examId}?`)) return
    setErr('')
    try{ await api.post(`/exams/${examId}/delete`, null, token); await load() } catch(e){ setErr(String(e)) }
  }

  return (
    <Card title="Экзамены (расписание)">
      <ErrorBox err={err} />
      <form onSubmit={add} style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:12 }}>
        <Select value={subjectId} onChange={setSubjectId} options={subjects.map(s => ({ value: String(s.id), label: `${s.id}: ${s.name}` }))} />
        <Select value={groupId} onChange={setGroupId} options={groups.map(g => ({ value: String(g.id), label: `${g.id}: ${g.code}` }))} />
        <Select value={teacherId} onChange={setTeacherId} options={teachers.map(t => ({ value: String(t.id), label: `${t.id}: ${t.last_name} ${t.first_name}` }))} />
        <Input type="datetime-local" value={dt} onInput={setDt} placeholder="" />
        <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd' }}>Добавить</button>
      </form>

      <Table
        columns={['id','время','Группа','Дисциплина','Преподаватель','действия']}
        rows={items.map(ex => ([
          ex.id,
          new Date(ex.exam_time).toLocaleString(),
          ex.group_id,
          ex.subject_id,
          ex.teacher_id,
          <Btn danger onClick={() => del(ex.id)}>Удалить</Btn>
        ]))}
        rowKey={r => String(r[0])}
      />
    </Card>
  )
}

function DeanSheets({ token }) {
  const [items, setItems] = useState([])
  const [exams, setExams] = useState([])
  const [examId, setExamId] = useState('')
  const [type, setType] = useState('exam')
  const [status, setStatus] = useState('open')
  const [selectedSheetId, setSelectedSheetId] = useState('')
  const [rows, setRows] = useState([])
  const [err, setErr] = useState('')

  async function load(){
    setErr('')
    try{
      const [sh, ex] = await Promise.all([api.get('/sheets', token), api.get('/exams', token)])
      setItems(sh); setExams(ex)
      if (!examId && ex[0]) setExamId(String(ex[0].id))
      if (!selectedSheetId && sh[0]) setSelectedSheetId(String(sh[0].id))
    } catch(e){ setErr(String(e)) }
  }

  async function loadResults(sheetId){
    if (!sheetId) return
    setErr('')
    try{
      const data = await api.get(`/sheets/${Number(sheetId)}/results`, token)
      setRows(data)
    } catch(e){ setErr(String(e)) }
  }

  useEffect(() => { load() }, [token])
  useEffect(() => { if (selectedSheetId) loadResults(selectedSheetId) }, [selectedSheetId])

  async function addSheet(e){
    e.preventDefault()
    setErr('')
    try{
      await api.post('/sheets', { exam_id: Number(examId), sheet_type: type, status }, token)
      await load()
    } catch(e){ setErr(String(e)) }
  }

  async function delSheet(sheetId){
    if (!confirm(`Удалить ведомость #${sheetId}?`)) return
    setErr('')
    try{ await api.post(`/sheets/${sheetId}/delete`, null, token); await load(); setRows([]) } catch(e){ setErr(String(e)) }
  }

  async function editRow(r){
    // r: {result_id, student_id, ...}
    const absence = confirm(`Студент: ${r.student_name}\n\nНажми OK = поставить НЕЯВКУ.\nНажми Cancel = ввести оценку 2..5.`)
    if (absence) {
      if (!r.result_id) {
        // create through teacher endpoint not available; but dean/admin can only update existing.
        // We'll create via teacher upsert by calling /teacher/results? No role. So: create via result upsert endpoint doesn't exist.
        // Easiest: use /teacher/results only for teachers. Here for dean/admin we still need create if none -> call teacher/results? forbidden.
        // So we handle: if no result, ask for mark and create via teacher-style upsert endpoint using /results? not present.
      }
      // if result exists update; if not, create via /teacher/results is forbidden. We'll create via a small trick:
      // use /results/{id}/update requires id. So we need create endpoint.
      // => instead, for any edit, if no result exists, call /teacher/results as upsert is not accessible. We'll avoid and require teacher to enter? not good.
      // We'll implement create through /teacher/results? Not for dean. We'll add a new endpoint /sheets/{sheet_id}/set for admin/dean in API? not now.
    }
  }

  async function setMark(r){
    const val = prompt(`Оценка для ${r.student_name} (2..5). Пусто = убрать оценку.`, r.mark ?? '')
    if (val === null) return
    const trimmed = String(val).trim()
    let mark = null
    if (trimmed !== '') {
      const m = Number(trimmed)
      if (![2,3,4,5].includes(m)) { alert('Оценка должна быть 2..5'); return }
      mark = m
    }
    const absence = false

    setErr('')
    try{
      if (r.result_id) {
        await api.post(`/results/${Number(r.result_id)}/update`, { mark, absence }, token)
      } else {
        await api.post(`/sheets/${Number(selectedSheetId)}/set-result?student_id=${Number(r.student_id)}&mark=${mark===null?'':mark}&absence=false`, null, token)
      }
      await loadResults(selectedSheetId)
    } catch(e){ setErr(String(e)) }
  }

  async function setAbsence(r){
    setErr('')
    try{
      if (r.result_id) {
        await api.post(`/results/${Number(r.result_id)}/update`, { mark: null, absence: true }, token)
      } else {
        await api.post(`/sheets/${Number(selectedSheetId)}/set-result?student_id=${Number(r.student_id)}&absence=true`, null, token)
      }
      await loadResults(selectedSheetId)
    } catch(e){ setErr(String(e)) }
  }

  return (
    <Card title="Ведомости">
      <ErrorBox err={err} />

      <h3 style={{ marginTop: 0 }}>Создать ведомость</h3>
      <form onSubmit={addSheet} style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:12 }}>
        <Select
          value={examId}
          onChange={setExamId}
          options={exams.map(ex => ({ value: String(ex.id), label: `${ex.id}: ${new Date(ex.exam_time).toLocaleString()} (group ${ex.group_id})` }))}
          style={{ minWidth: 360 }}
        />
        <Select value={type} onChange={setType} options={[{value:'exam',label:'Экзамен'},{value:'credit',label:'Зачёт'}]} />
        <Select value={status} onChange={setStatus} options={[{value:'draft',label:'Черновик'},{value:'open',label:'Открыта'},{value:'closed',label:'Закрыта'}]} />
        <button style={{ padding: 10, borderRadius: 10, border:'1px solid #ddd' }}>Создать</button>
      </form>

      <h3>Список ведомостей</h3>
      <Table
        columns={['id','ID экзамена','тип','статус','создан','действия']}
        rows={items.map(s => ([
          <span style={{ fontWeight: String(s.id) === String(selectedSheetId) ? '700' : '400' }}>#{s.id}</span>,
          s.exam_id,
          s.sheet_type,
          s.status,
          new Date(s.created_at).toLocaleString(),
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            <Btn onClick={() => setSelectedSheetId(String(s.id))} style={{}}>Открыть</Btn>
            <Btn danger onClick={() => delSheet(s.id)}>Удалить</Btn>
          </div>
        ]))}
        rowKey={r => String(r[0].props?.children?.[1] ?? r[0])}
      />

      <h3>Оценки по ведомости #{selectedSheetId || '—'}</h3>
      {selectedSheetId ? (
        rows.length === 0 ? <div style={{ color:'#666' }}>Нет данных (или группа пустая).</div> : (
          <Table
            columns={['student','зачётка','оценка','неявка','время','действия']}
            rows={rows.map(r => ([
              r.student_name,
              r.record_book,
              r.mark ?? '—',
              r.absence ? 'да' : 'нет',
              r.entered_at ? new Date(r.entered_at).toLocaleString() : '—',
              <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                <Btn onClick={() => setMark(r)}>Изменить оценку</Btn>
                <Btn onClick={() => setAbsence(r)}>Поставить неявку</Btn>
              </div>
            ]))}
            rowKey={r => String(r[1])}
          />
        )
      ) : <div style={{ color:'#666' }}>Выбери ведомость.</div>}
      <p style={{ color:'#777', marginTop: 10 }}>
        Примечание: если у студента ещё нет записи результата, её создаёт преподаватель при вводе оценки.
        После этого деканат/админ могут редактировать.
      </p>
    </Card>
  )
}

function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '')
  const [role, setRole] = useState(localStorage.getItem('role') || '')
  const [page, setPage] = useState('exams')

  function onLogin(t, r) {
    setToken(t); setRole(r)
    localStorage.setItem('token', t)
    localStorage.setItem('role', r)
    setPage('exams')
  }
  function logout() {
    setToken(''); setRole('')
    localStorage.removeItem('token')
    localStorage.removeItem('role')
  }

  if (!token) return <Login onLogin={onLogin} />

  return (
    <div style={{ maxWidth: 1100, margin: '24px auto', fontFamily: 'system-ui, Arial', padding: '0 10px' }}>
      <h1 style={{ marginBottom: 8 }}>Деканат — управление сессией</h1>
      <p style={{ marginTop: 0, color: '#555' }}>Роль: <b>{role}</b></p>

      <Nav role={role} page={page} setPage={setPage} onLogout={logout} />

      {page === 'exams' && <ExamsToday token={token} />}
      {page === 'myResults' && <StudentResults token={token} />}
      {page === 'retakes' && <Retakes token={token} />}
      {page === 'teacher' && <TeacherPage token={token} />}
      {page === 'admin' && <AdminPage token={token} />}
      {page === 'dean' && <DeanPage token={token} />}
    </div>
  )
}

render(<App />, document.getElementById('app'))

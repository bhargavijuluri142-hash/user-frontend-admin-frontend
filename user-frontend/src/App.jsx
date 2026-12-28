import { useState } from "react";
import { BrowserRouter, Routes, Route, Link, Navigate, useParams } from "react-router-dom";
import { api, errMsg, date, SECTORS, TYPES, STATUSES } from "./api";
import { AuthProvider, AuthPage, Layout, Profile, useLoad, State, Empty, Badge, Select, Stats } from "./components";

const myApps = () => api.get("/applications/my").then((r) => r.data.applications);
const Track = ({ status }) => status === "Rejected" ? <Badge s={status} /> : (
  <ol className="track">{STATUSES.slice(0, 3).map((s, i) => <li key={s} className={i <= STATUSES.indexOf(status) ? "done" : ""}>{s}</li>)}</ol>
);
const AppRow = ({ a }) => (
  <article className="panel">
    {a.job ? <Link to={`/jobs/${a.job._id}`}><h3>{a.job.title}</h3></Link> : <h3>Job no longer listed</h3>}
    <p>{a.job && `${a.job.company}, ${a.job.location}. `}Applied {date(a.createdAt)}</p>
    <Track status={a.status} />
    {a.coverLetter && <details><summary>Your cover letter</summary><p className="pre">{a.coverLetter}</p></details>}
  </article>
);

function Dashboard() {
  const q = useLoad(myApps);
  return <><h1>Your applications at a glance</h1><State q={q}>{(apps) => <>
    <Stats items={[["Total", apps.length], ...STATUSES.map((s) => [s, apps.filter((a) => a.status === s).length])]} />
    <h2>Recent</h2>
    {apps.slice(0, 3).map((a) => <AppRow key={a._id} a={a} />)}
    {!apps.length && <Empty>No applications yet. <Link to="/jobs">Browse jobs</Link></Empty>}
  </>}</State></>;
}

function Jobs() {
  const [form, setForm] = useState({ search: "", location: "", sector: "", jobType: "" });
  const [query, setQuery] = useState({ ...form, page: 1 });
  const q = useLoad(() => api.get("/jobs", { params: Object.fromEntries(Object.entries({ ...query, limit: 10 }).filter(([, v]) => v)) }).then((r) => r.data), [query]);
  const set = (k) => (v) => setForm({ ...form, [k]: v });
  return <><h1>Find jobs</h1>
    <form className="bar" onSubmit={(e) => { e.preventDefault(); setQuery({ ...form, page: 1 }); }}>
      <input placeholder="Title, company or keyword" maxLength={100} value={form.search} onChange={(e) => set("search")(e.target.value)} />
      <input placeholder="Location" maxLength={100} value={form.location} onChange={(e) => set("location")(e.target.value)} />
      <Select all="All sectors" options={SECTORS} value={form.sector} onChange={set("sector")} />
      <Select all="All job types" options={TYPES} value={form.jobType} onChange={set("jobType")} />
      <button className="primary">Search</button>
    </form>
    <State q={q}>{({ jobs, pagination: p }) => <>
      <p>{p.totalJobs} jobs found</p>
      {jobs.map((j) => <Link className="panel job" key={j._id} to={`/jobs/${j._id}`}>
        <h3>{j.title}</h3><p>{j.company}, {j.location}</p><p>{j.jobType} | {j.sector} | {j.salary}</p>
      </Link>)}
      {!jobs.length && <Empty>No jobs match. Try fewer filters.</Empty>}
      {p.totalPages > 1 && <div className="bar">
        <button disabled={p.currentPage <= 1} onClick={() => setQuery({ ...query, page: p.currentPage - 1 })}>Previous</button>
        <span>Page {p.currentPage} of {p.totalPages}</span>
        <button disabled={p.currentPage >= p.totalPages} onClick={() => setQuery({ ...query, page: p.currentPage + 1 })}>Next</button>
      </div>}
    </>}</State></>;
}

function Job() {
  const { id } = useParams();
  const q = useLoad(() => Promise.all([api.get(`/jobs/${id}`), myApps()]).then(([r, apps]) => ({ job: r.data.job, applied: apps.find((a) => a.job?._id === id) })), [id]);
  const [letter, setLetter] = useState(""); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const apply = async (e, job) => {
    e.preventDefault(); setBusy(true); setMsg("");
    try { const r = await api.post(`/applications/${id}`, { coverLetter: letter, sector: job.sector }); setMsg(r.data.message); q.reload(); }
    catch (x) { setMsg(errMsg(x)); }
    setBusy(false);
  };
  return <State q={q}>{({ job: j, applied }) => <>
    <Link to="/jobs">Back to jobs</Link>
    <h1>{j.title}</h1>
    <p>{j.company}, {j.location}</p>
    <p>{j.jobType} | {j.sector} | {j.salary} | Experience: {j.experience} | Posted {date(j.createdAt)}</p>
    <section className="panel"><h2>Description</h2><p className="pre">{j.description}</p>
      {j.requirements.length > 0 && <><h2>Requirements</h2><ul>{j.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul></>}
      {j.skills.length > 0 && <><h2>Skills</h2><p>{j.skills.join(", ")}</p></>}
    </section>
    {msg && <p className="note" role="status">{msg}</p>}
    {applied ? <p className="panel">You applied on {date(applied.createdAt)}. <Badge s={applied.status} /></p> :
      <form className="panel" onSubmit={(e) => apply(e, j)}>
        <label>Cover letter (optional)<textarea rows={6} value={letter} onChange={(e) => setLetter(e.target.value)} /></label>
        <button className="primary" disabled={busy}>{busy ? "Applying…" : "Apply for this job"}</button>
      </form>}
  </>}</State>;
}

function Applications() {
  const q = useLoad(myApps);
  const [status, setStatus] = useState("");
  return <><h1>My applications</h1>
    <div className="bar"><Select all="All statuses" options={STATUSES} value={status} onChange={setStatus} /><button onClick={q.reload}>Refresh</button></div>
    <State q={q}>{(apps) => {
      const list = apps.filter((a) => !status || a.status === status);
      return list.length ? list.map((a) => <AppRow key={a._id} a={a} />) : <Empty>No applications here.</Empty>;
    }}</State></>;
}

export default function App() {
  return <AuthProvider roles={["jobseeker"]}><BrowserRouter><Routes>
    <Route path="/login" element={<AuthPage brand="JobTracker" />} />
    <Route path="/register" element={<AuthPage brand="JobTracker" role="jobseeker" register />} />
    <Route element={<Layout brand="JobTracker" links={[["/", "Dashboard"], ["/jobs", "Find jobs"], ["/applications", "Applications"], ["/profile", "Profile"]]} />}>
      <Route index element={<Dashboard />} /><Route path="jobs" element={<Jobs />} /><Route path="jobs/:id" element={<Job />} />
      <Route path="applications" element={<Applications />} /><Route path="profile" element={<Profile />} />
    </Route>
    <Route path="*" element={<Navigate to="/" />} />
  </Routes></BrowserRouter></AuthProvider>;
}

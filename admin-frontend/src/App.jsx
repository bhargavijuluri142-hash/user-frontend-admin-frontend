import { useState } from "react";
import { BrowserRouter, Routes, Route, Link, Navigate, useParams, useNavigate, useSearchParams } from "react-router-dom";
import { api, errMsg, date, SECTORS, TYPES, STATUSES } from "./api";
import { AuthProvider, AuthPage, Layout, Profile, useLoad, State, Empty, Select, Stats } from "./components";

const myJobs = () => api.get("/jobs/mine").then((r) => r.data.jobs);
const myApps = () => api.get("/applications/recruiter").then((r) => r.data.applications);
const has = (text, s) => (text || "").toLowerCase().includes(s.trim().toLowerCase());

function Dashboard() {
  const q = useLoad(() => Promise.all([myJobs(), myApps()]));
  return <><h1>Hiring overview</h1><State q={q}>{([jobs, apps]) => <>
    <Stats items={[["Jobs posted", jobs.length], ["Applications", apps.length], ...STATUSES.map((s) => [s, apps.filter((a) => a.status === s).length])]} />
    <h2>Latest applications</h2><Table apps={apps.slice(0, 5)} reload={q.reload} />
  </>}</State></>;
}

function Table({ apps, reload }) {
  const [open, setOpen] = useState(null); const [busy, setBusy] = useState(""); const [msg, setMsg] = useState("");
  const update = async (id, status) => {
    setBusy(id); setMsg("");
    try { const r = await api.put(`/applications/${id}/status`, { status }); setMsg(r.data.message); reload(); }
    catch (x) { setMsg(errMsg(x)); }
    setBusy("");
  };
  if (!apps.length) return <Empty>No applications found.</Empty>;
  const sel = apps.find((a) => a._id === open);
  return <>
    {msg && <p className="note" role="status">{msg}</p>}
    <div className="scroll"><table><thead><tr><th>Applicant</th><th>Job</th><th>Applied</th><th>Status</th><th></th></tr></thead>
      <tbody>{apps.map((a) => <tr key={a._id}>
        <td>{a.applicant?.name || "Deleted user"}<small>{a.applicant?.email}</small></td>
        <td>{a.job?.title}<small>{a.job?.company}</small></td>
        <td>{date(a.createdAt)}</td>
        <td><select aria-label="Status" value={a.status} disabled={busy === a._id} onChange={(e) => update(a._id, e.target.value)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
        <td><button onClick={() => setOpen(a._id)}>View</button></td>
      </tr>)}</tbody></table></div>
    {sel && <section className="panel">
      <h2>{sel.applicant?.name}</h2>
      <p><a href={`mailto:${sel.applicant?.email}`}>{sel.applicant?.email}</a></p>
      <p>{sel.job?.title} at {sel.job?.company}, {sel.job?.location}. Status: {sel.status}</p>
      <h3>Cover letter</h3><p className="pre">{sel.coverLetter || "None provided."}</p>
      <button onClick={() => setOpen(null)}>Close</button>
    </section>}
  </>;
}

function Applicants() {
  const q = useLoad(myApps);
  const [params] = useSearchParams();
  const [s, setS] = useState(""); const [status, setStatus] = useState(""); const [job, setJob] = useState(params.get("job") || "");
  return <><h1>Applicants</h1><State q={q}>{(apps) => {
    const jobs = [...new Map(apps.filter((a) => a.job).map((a) => [a.job._id, a.job])).values()];
    const list = apps.filter((a) => (!status || a.status === status) && (!job || a.job?._id === job) &&
      has(`${a.applicant?.name} ${a.applicant?.email} ${a.job?.title} ${a.job?.company}`, s));
    return <>
      <div className="bar">
        <input placeholder="Search name, email or job" value={s} onChange={(e) => setS(e.target.value)} />
        <select aria-label="Job" value={job} onChange={(e) => setJob(e.target.value)}><option value="">All jobs</option>{jobs.map((j) => <option key={j._id} value={j._id}>{j.title} ({j.company})</option>)}</select>
        <Select all="All statuses" options={STATUSES} value={status} onChange={setStatus} />
        <button onClick={q.reload}>Refresh</button>
      </div>
      <Table apps={list} reload={q.reload} />
    </>;
  }}</State></>;
}

function Jobs() {
  const q = useLoad(myJobs);
  const [s, setS] = useState(""); const [sector, setSector] = useState(""); const [msg, setMsg] = useState("");
  const remove = async (id) => {
    setMsg("");
    try { const r = await api.delete(`/jobs/${id}`); setMsg(r.data.message); q.reload(); }
    catch (x) { setMsg(errMsg(x)); }
  };
  const [confirmId, setConfirm] = useState("");
  return <><h1>Your job postings</h1>
    <div className="bar">
      <input placeholder="Search title, company or location" value={s} onChange={(e) => setS(e.target.value)} />
      <Select all="All sectors" options={SECTORS} value={sector} onChange={setSector} />
      <Link className="btn primary" to="/jobs/new">Post a job</Link>
    </div>
    {msg && <p className="note" role="status">{msg}</p>}
    <State q={q}>{(jobs) => {
      const list = jobs.filter((j) => (!sector || j.sector === sector) && has(`${j.title} ${j.company} ${j.location}`, s));
      return !list.length ? <Empty>No jobs found.</Empty> : <div className="scroll"><table>
        <thead><tr><th>Title</th><th>Location</th><th>Type</th><th>Posted</th><th>Actions</th></tr></thead>
        <tbody>{list.map((j) => <tr key={j._id}>
          <td>{j.title}<small>{j.company} | {j.sector}</small></td><td>{j.location}</td><td>{j.jobType}</td><td>{date(j.createdAt)}</td>
          <td className="actions">{confirmId === j._id ? <>
            <span>Delete? Its applications will disappear from your list.</span>
            <button className="danger" onClick={() => remove(j._id)}>Delete job</button><button onClick={() => setConfirm("")}>Keep</button>
          </> : <>
            <Link to={`/applicants?job=${j._id}`}>Applicants</Link><Link to={`/jobs/${j._id}/edit`}>Edit</Link>
            <button onClick={() => setConfirm(j._id)}>Delete</button>
          </>}</td>
        </tr>)}</tbody></table></div>;
    }}</State></>;
}

function JobForm() {
  const { id } = useParams(); const nav = useNavigate();
  const q = useLoad(() => id ? api.get(`/jobs/${id}`).then((r) => r.data.job) : Promise.resolve({}), [id]);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setMsg("");
    const body = Object.fromEntries(new FormData(e.target));
    for (const k of ["requirements", "skills"]) body[k] = body[k].split("\n").map((x) => x.trim()).filter(Boolean);
    try { await (id ? api.put(`/jobs/${id}`, body) : api.post("/jobs", body)); nav("/jobs"); }
    catch (x) { setMsg(errMsg(x)); setBusy(false); }
  };
  return <><h1>{id ? "Edit job" : "Post a job"}</h1><State q={q}>{(j) => (
    <form className="panel" onSubmit={save} key={id || "new"}>
      {[["title", "Title"], ["company", "Company"], ["location", "Location"]].map(([n, l]) => <label key={n}>{l}<input name={n} required pattern=".*\S.*" defaultValue={j[n]} /></label>)}
      {!id && <label>Sector<select name="sector" required>{SECTORS.map((s) => <option key={s}>{s}</option>)}</select></label>}
      <label>Job type<select name="jobType" defaultValue={j.jobType}>{TYPES.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label>Salary<input name="salary" defaultValue={j.salary} /></label>
      <label>Experience<input name="experience" defaultValue={j.experience} /></label>
      <label>Description<textarea name="description" rows={7} required defaultValue={j.description} /></label>
      <label>Requirements (one per line)<textarea name="requirements" rows={4} defaultValue={j.requirements?.join("\n")} /></label>
      <label>Skills (one per line)<textarea name="skills" rows={4} defaultValue={j.skills?.join("\n")} /></label>
      {msg && <p className="error" role="alert">{msg}</p>}
      <button className="primary" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Post job"}</button>
    </form>)}</State></>;
}

export default function App() {
  const brand = "JobTracker Recruit";
  return <AuthProvider roles={["recruiter", "admin"]}><BrowserRouter><Routes>
    <Route path="/login" element={<AuthPage brand={brand} />} />
    <Route path="/register" element={<AuthPage brand={brand} role="recruiter" register />} />
    <Route element={<Layout brand={brand} links={[["/", "Dashboard"], ["/jobs", "Jobs"], ["/jobs/new", "Post a job"], ["/applicants", "Applicants"], ["/profile", "Profile"]]} />}>
      <Route index element={<Dashboard />} /><Route path="jobs" element={<Jobs />} />
      <Route path="jobs/new" element={<JobForm />} /><Route path="jobs/:id/edit" element={<JobForm />} />
      <Route path="applicants" element={<Applicants />} /><Route path="profile" element={<Profile />} />
    </Route>
    <Route path="*" element={<Navigate to="/" />} />
  </Routes></BrowserRouter></AuthProvider>;
}

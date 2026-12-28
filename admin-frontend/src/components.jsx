import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Link, NavLink, Navigate, Outlet } from "react-router-dom";
import { api, errMsg, KEY } from "./api";

const Ctx = createContext();
export const useAuth = () => useContext(Ctx);
export function AuthProvider({ roles, children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!localStorage.getItem(KEY));
  const [failed, setFailed] = useState("");
  const logout = () => { localStorage.removeItem(KEY); setUser(null); };
  useEffect(() => {
    if (!localStorage.getItem(KEY)) return;
    api.get("/auth/profile").then((r) => roles.includes(r.data.user.role) ? setUser(r.data.user) : logout())
      .catch((e) => setFailed(errMsg(e))).finally(() => setReady(true));
  }, []);
  const login = async (body) => {
    const { data } = await api.post("/auth/login", body);
    if (!roles.includes(data.user.role)) throw { response: { data: { message: `This portal is not for ${data.user.role} accounts.` } } };
    localStorage.setItem(KEY, data.token); setUser(data.user);
  };
  if (!ready) return <p className="note">Loading…</p>;
  if (failed && !user) return <p className="note error">{failed} <button onClick={() => location.reload()}>Try again</button></p>;
  return <Ctx.Provider value={{ user, login, logout }}>{children}</Ctx.Provider>;
}

export function useLoad(fn, deps = []) {
  const [s, set] = useState({ loading: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    set((p) => ({ ...p, loading: true, error: "" }));
    fn().then((data) => live && set({ data })).catch((e) => live && set({ error: errMsg(e) }));
    return () => { live = false; };
  }, [...deps, n]);
  return { ...s, reload: useCallback(() => setN((x) => x + 1), []) };
}
export function State({ q, children }) {
  if (q.error) return <p className="note error">{q.error} <button onClick={q.reload}>Try again</button></p>;
  if (q.loading || !q.data) return <p className="note">Loading…</p>;
  return children(q.data);
}
export const Empty = ({ children }) => <p className="note">{children}</p>;
export const Badge = ({ s }) => <span className={"badge " + s}>{s}</span>;
export const Select = ({ value, onChange, options, all }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={all || "Select"}>
    {all && <option value="">{all}</option>}{options.map((o) => <option key={o}>{o}</option>)}
  </select>
);
export const Stats = ({ items }) => <div className="stats">{items.map(([k, v]) => <div key={k}><b>{v}</b><span>{k}</span></div>)}</div>;

export function Layout({ brand, links }) {
  const { user, logout } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="shell">
      <aside>
        <Link to="/" className="brand">{brand}</Link>
        <nav>{links.map(([to, label]) => <NavLink key={to} to={to} end>{label}</NavLink>)}</nav>
        <div className="who"><span>{user.name}</span><button onClick={logout}>Log out</button></div>
      </aside>
      <main><Outlet /></main>
    </div>
  );
}

export function AuthPage({ brand, role, register }) {
  const { user, login } = useAuth();
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg("");
    const f = Object.fromEntries(new FormData(e.target));
    f.email = f.email.trim().toLowerCase();
    try {
      if (register) await api.post("/auth/register", { ...f, role });
      await login({ email: f.email, password: f.password });
    } catch (x) { setMsg(errMsg(x)); setBusy(false); }
  };
  return (
    <div className="auth">
      <form className="panel" onSubmit={submit} key={String(register)}>
        <h1>{brand}</h1>
        <p>{register ? "Create your account" : "Log in to continue"}</p>
        {register && <label>Full name<input name="name" required pattern=".*\S.*" /></label>}
        <label>Email<input name="email" type="email" required /></label>
        <label>Password<input name="password" type="password" required minLength={register ? 6 : 1} /></label>
        {msg && <p className="error" role="alert">{msg}</p>}
        <button className="primary" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Log in"}</button>
        <Link to={register ? "/login" : "/register"}>{register ? "I already have an account" : "Create an account"}</Link>
      </form>
    </div>
  );
}

export function Profile() {
  const q = useLoad(() => api.get("/auth/profile").then((r) => r.data.user));
  return <><h1>Profile</h1><State q={q}>{(u) => (
    <dl className="panel">
      {[["Name", u.name], ["Email", u.email], ["Role", u.role], ["Member since", new Date(u.createdAt).toDateString()]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>)}</State>
    <p className="note">Profile details are read-only because the server has no update endpoint.</p></>;
}

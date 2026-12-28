import axios from "axios";
export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api", timeout: 30000 });
export const KEY = "jt_admin_token";
api.interceptors.request.use((c) => { const t = localStorage.getItem(KEY); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });
api.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && localStorage.getItem(KEY)) { localStorage.removeItem(KEY); location.assign("/login"); }
  return Promise.reject(e);
});
export const errMsg = (e) => e.response?.data?.message || "Cannot reach the server. Check that the backend is running.";
export const SECTORS = ["IT", "Non-IT", "Marketing"];
export const TYPES = ["Full-time", "Part-time", "Internship", "Contract"];
export const STATUSES = ["Applied", "Reviewing", "Shortlisted", "Rejected"];
export const date = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// Rankev API client — plain fetch, base URL from env, auto token refresh.
// Works under Vite (import.meta.env.VITE_API_URL) or CRA (process.env.REACT_APP_API_URL).

function readEnv() {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) {
      return import.meta.env.VITE_API_URL;
    }
  } catch {
    /* import.meta not available */
  }
  if (typeof process !== 'undefined' && process.env && process.env.REACT_APP_API_URL) {
    return process.env.REACT_APP_API_URL;
  }
  return 'http://localhost:3000';
}

export const BASE_URL = readEnv().replace(/\/$/, '');
export const WS_URL = BASE_URL.replace(/^http/, 'ws');

const ACCESS_KEY = 'rankev.accessToken';
const REFRESH_KEY = 'rankev.refreshToken';

export function getAccessToken() {
  try { return localStorage.getItem(ACCESS_KEY); } catch { return null; }
}
function getRefreshToken() {
  try { return localStorage.getItem(REFRESH_KEY); } catch { return null; }
}
export function setTokens({ accessToken, refreshToken }) {
  try {
    if (accessToken) localStorage.setItem(ACCESS_KEY, accessToken);
    if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
  } catch { /* ignore */ }
}
// Dữ liệu mở app lần trước (hồ sơ, bảng tin, phiếu đã chọn) để lần sau hiện ngay, khỏi chờ máy chủ.
// Gắn với id tài khoản trong token: đổi tài khoản thì không dùng; đăng xuất thì xoá.
const BOOT_KEY = 'rankev.boot';
function tokenUid() {
  try { return JSON.parse(atob(getAccessToken().split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || null; } catch { return null; }
}
export const bootCache = {
  read() {
    try { const d = JSON.parse(localStorage.getItem(BOOT_KEY) || 'null'); return d && d.uid && d.uid === tokenUid() ? d : null; } catch { return null; }
  },
  save(part) {
    const uid = tokenUid();
    if (!uid) return;
    try { localStorage.setItem(BOOT_KEY, JSON.stringify({ ...(this.read() || {}), ...part, uid })); } catch { try { localStorage.removeItem(BOOT_KEY); } catch { /* ignore */ } }
  },
};

export function clearTokens() {
  try { localStorage.removeItem(BOOT_KEY); } catch { /* ignore */ }
  try { localStorage.removeItem(ACCESS_KEY); localStorage.removeItem(REFRESH_KEY); } catch { /* ignore */ }
}
export function isLoggedIn() { return Boolean(getAccessToken()); }

// "CHUYỂN SANG RANKEV" (như chủ Trang Facebook chuyển sang Trang): quản trị viên nhận phiên của
// tài khoản chính thức @rankev; phiên cá nhân được cất lại trên máy để "Quay về".
const OWNER_KEY = 'rankev.ownerSession';
export const pageSession = {
  active() { try { return !!localStorage.getItem(OWNER_KEY); } catch { return false; } },
  async switchToOfficial() {
    const r = await apiFetch('/admin/act-as-official', { method: 'POST', body: {} });
    localStorage.setItem(OWNER_KEY, JSON.stringify({ accessToken: getAccessToken(), refreshToken: getRefreshToken() }));
    setTokens(r);
    return r;
  },
  switchBack() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(OWNER_KEY) || 'null'); localStorage.removeItem(OWNER_KEY); } catch { /* ignore */ }
    if (saved && saved.accessToken) setTokens(saved); else clearTokens();
  },
};

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status; this.code = code; this.details = details;
  }
}

// Called when refresh fails / session is unrecoverable. App can register a handler
// to redirect back to the login screen.
let onAuthLost = null;
export function setAuthLostHandler(fn) { onAuthLost = fn; }

let refreshPromise = null;
// → 'ok' | 'invalid' (phiên hỏng thật → đăng xuất) | 'offline' (mất mạng / máy chủ lỗi → GIỮ phiên).
async function doRefresh() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return 'invalid';
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return [400, 401, 403].includes(res.status) ? 'invalid' : 'offline';
        const data = await res.json();
        setTokens(data);
        return 'ok';
      } catch {
        return 'offline';
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

// ===== Bộ đệm ngắn hạn cho dữ liệu HỒ SƠ (GET) — mở lại hồ sơ / tab Hồ sơ hiện NGAY =====
// Gộp request trùng đang bay, giữ kết quả 60s; mọi request ghi (POST/PATCH/DELETE) thành công →
// xoá đệm (không bao giờ hiện dữ liệu cũ sau khi chính mình vừa sửa). Khoá theo token (đổi tài khoản
// → không lẫn). prefetch(path) để tải trước (chạm tên tác giả, lúc app rảnh).
const CACHEABLE = /^\/users\/(me\/posts|[0-9a-f-]{36}(\/posts)?|handle\/[^/?]+(\/posts)?)$/i;
const CACHE_TTL = 60_000;
const inflight = new Map(); // key → lời hứa của GET đang bay
const getCache = new Map(); // key → { at, data?, p? }
const cloneData = (d) => { try { return typeof structuredClone === 'function' ? structuredClone(d) : JSON.parse(JSON.stringify(d)); } catch { return d; } };
export function clearApiCache() { getCache.clear(); }
export async function apiFetch(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  if (method === 'GET' && CACHEABLE.test(path)) {
    const key = (getAccessToken() || '').slice(-16) + ' ' + path;
    const hit = getCache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL) return hit.p ? hit.p.then(cloneData) : cloneData(hit.data);
    const p = apiFetchRaw(path, options);
    getCache.set(key, { at: Date.now(), p });
    try {
      const data = await p;
      getCache.set(key, { at: Date.now(), data });
      return cloneData(data);
    } catch (e) { getCache.delete(key); throw e; }
  }
  if (method === 'GET' && !Object.keys(options).length) {
    // Nhiều màn cùng hỏi một địa chỉ lúc mở app → dùng chung một yêu cầu đang bay.
    const key = (getAccessToken() || '').slice(-16) + ' ' + path;
    if (!inflight.has(key)) {
      const p = apiFetchRaw(path, options).finally(() => { if (inflight.get(key) === p) inflight.delete(key); });
      inflight.set(key, p);
    }
    return cloneData(await inflight.get(key));
  }
  if (method !== 'GET') inflight.clear(); // đọc sau khi ghi thì phải hỏi lại, không dùng câu trả lời cũ
  const out = await apiFetchRaw(path, options);
  if (method !== 'GET') { getCache.clear(); inflight.clear(); }
  return out;
}
/** Tải trước (bỏ qua lỗi) — kết quả vào bộ đệm hồ sơ. */
export function prefetch(path) { if (CACHEABLE.test(path)) apiFetch(path).catch(() => {}); }

async function apiFetchRaw(path, options = {}) {
  const { auth = true, retry = true, headers = {}, body, ...rest } = options;
  const h = { ...headers };
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm && !h['Content-Type']) h['Content-Type'] = 'application/json';
  if (auth) {
    const t = getAccessToken();
    if (t) h['Authorization'] = `Bearer ${t}`;
  }
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...rest,
      headers: h,
      credentials: 'include',
      body: body === undefined || isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw offlineError(); // trình duyệt chỉ báo "Failed to fetch" bằng tiếng Anh
  }

  if (res.status === 401 && auth && retry) {
    const usedAuth = h['Authorization']; // token đã gửi ở request này
    const refreshed = await doRefresh();
    if (refreshed === 'ok') return apiFetchRaw(path, { ...options, retry: false });
    // Nếu trong lúc refresh có LOGIN mới (access token đã đổi) thì đừng xoá phiên mới —
    // đây là refresh của token CŨ đang bay dở, thất bại của nó không được đăng xuất.
    const current = getAccessToken();
    if (current && `Bearer ${current}` !== usedAuth) {
      return apiFetchRaw(path, { ...options, retry: false });
    }
    if (refreshed === 'offline') throw offlineError(); // mất mạng giữa chừng: không được đăng xuất
    clearTokens();
    if (onAuthLost) onAuthLost();
    throw await toError(res);
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return null;
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json') ? res.json() : res.text();
}

const offlineError = () => new ApiError(0, 'OFFLINE', 'Không kết nối được máy chủ — kiểm tra mạng rồi thử lại.');

async function toError(res) {
  let code = 'ERROR', message = res.statusText || 'Request failed', details;
  try {
    const b = await res.json();
    if (b && b.error && typeof b.error === 'object') {
      // Dạng lồng: { error: { code, message, details } }
      code = b.error.code || code; message = b.error.message || message; details = b.error.details;
    } else if (b) {
      // Dạng phẳng (Fastify mặc định): { code, error, message, statusCode }
      code = b.code || code; message = b.message || message; details = b.details;
    }
  } catch { /* non-json */ }
  return new ApiError(res.status, code, message, details);
}

// ---------------- Auth ----------------
export const auth = {
  async register(handle, name, email, password) {
    const data = await apiFetch('/auth/register', { auth: false, method: 'POST', body: { handle, name, email, password } });
    setTokens(data);
    return data.user;
  },
  async login(email, password) {
    const data = await apiFetch('/auth/login', { auth: false, method: 'POST', body: { email, password } });
    setTokens(data);
    return data.user;
  },
  // Đăng nhập MXH: client lấy token từ provider (Google/Facebook/Apple) rồi gửi lên.
  async social(provider, token) {
    const data = await apiFetch('/auth/social', { auth: false, method: 'POST', body: { provider, token } });
    setTokens(data);
    return { ...data.user, isNew: !!data.isNew }; // isNew: vừa tạo tài khoản
  },
  providers() { return apiFetch('/auth/providers', { auth: false }); }, // → { google, facebook, apple }
  async logout() {
    const refreshToken = getRefreshToken();
    try { await apiFetch('/auth/logout', { auth: false, method: 'DELETE', body: { refreshToken } }); } catch { /* ignore */ }
    clearTokens();
  },
  // Quên mật khẩu: gửi mã 6 số qua email · đổi mật khẩu bằng mã
  // Xác minh email "mềm": gửi lại mã → { status: 'sent'|'already'|'limited'|'failed' } · nhập mã
  sendVerifyEmail() { return apiFetch('/auth/verify-email/send', { method: 'POST', body: {} }); },
  verifyEmail(code) { return apiFetch('/auth/verify-email', { method: 'POST', body: { code } }); },
  forgot(email) { return apiFetch('/auth/forgot', { auth: false, method: 'POST', body: { email } }); },
  reset(email, code, password) { return apiFetch('/auth/reset', { auth: false, method: 'POST', body: { email, code, password } }); },
  me() { return apiFetch('/users/me'); }, // → { user, rankUps }
  updateProfile(patch) { return apiFetch('/users/me', { method: 'PATCH', body: patch }); },
  // @handle hợp lệ + còn trống? → { handle, valid, available, reason }
  checkHandle(handle) { return apiFetch(`/users/handle-check?handle=${encodeURIComponent(handle)}`); },
  // Xoá tài khoản vĩnh viễn (App Store 5.1.1(v)) → bỏ token cục bộ.
  async deleteAccount() { await apiFetch('/users/me', { method: 'DELETE' }); clearTokens(); },
  // "Tải thông tin của bạn": link tải file JSON ngắn hạn (10 phút) → mở bằng trình duyệt.
  exportLink() { return apiFetch('/users/me/export-link', { method: 'POST', body: {} }); },
};

// ---------------- Posts / Feed ----------------
export const posts = {
  // Thẻ gợi ý "Đối đầu kinh điển": trận #kinhdien của @rankev mà mình chưa vote (trận nóng trước)
  daily() { return apiFetch('/feed/daily'); },
  classics(limit = 18) { return apiFetch(`/feed/classics?limit=${limit}`); },
  feed(cursor, type) {
    const q = new URLSearchParams({ limit: '20' });
    if (cursor) q.set('cursor', cursor);
    if (type) q.set('type', type);
    return apiFetch(`/feed?${q.toString()}`);
  },
  get(id) { return apiFetch(`/posts/${id}`); },
  create(body) { return apiFetch('/posts', { method: 'POST', body }); },
  update(id, body) { return apiFetch(`/posts/${id}`, { method: 'PATCH', body }); },
  remove(id) { return apiFetch(`/posts/${id}`, { method: 'DELETE' }); }, // xoá mềm (vào thùng rác)
  restore(id) { return apiFetch(`/posts/${id}/restore`, { method: 'POST' }); }, // khôi phục
  purge(id) { return apiFetch(`/posts/${id}/purge`, { method: 'DELETE' }); }, // xoá vĩnh viễn
  byUser(userId) { return apiFetch(`/users/${userId}/posts`); },
  mine() { return apiFetch('/users/me/posts'); },
};

// ---------------- Tournaments (đấu loại) ----------------
export const tournaments = {
  create(body) { return apiFetch('/tournaments', { method: 'POST', body }); },
  get(id) { return apiFetch(`/tournaments/${id}`); },
  advance(id) { return apiFetch(`/tournaments/${id}/advance`, { method: 'POST' }); },
  openRound(id, round, hours) { return apiFetch(`/tournaments/${id}/rounds/${round}/open`, { method: 'POST', body: { hours } }); }, // mở mọi trận đang chờ của vòng
  setResult(id, round, position, winner) { return apiFetch(`/tournaments/${id}/matches/${round}/${position}/result`, { method: 'POST', body: { winner } }); },
  setSchedule(id, round, position, sched) { return apiFetch(`/tournaments/${id}/matches/${round}/${position}/schedule`, { method: 'POST', body: sched }); },
  customizeMatch(id, round, position, patch) { return apiFetch(`/tournaments/${id}/matches/${round}/${position}/customize`, { method: 'POST', body: patch }); },
  setContestantDesc(id, name, desc) { return apiFetch(`/tournaments/${id}/contestant-desc`, { method: 'POST', body: { name, desc } }); }, // #14 mô tả đấu thủ
  mine() { return apiFetch('/tournaments/mine'); },
  feed() { return apiFetch('/tournaments'); }, // danh sách giải cho feed (mỗi giải = 1 thẻ)
  toggleBookmark(id) { return apiFetch(`/tournaments/${id}/bookmark`, { method: 'POST' }); }, // bật/tắt lưu giải
  // Bình luận trên thẻ đấu (dùng chung CommentsSection qua prop commentApi).
  listComments(id, opts = {}) {
    const q = new URLSearchParams();
    if (opts.cursor) q.set('cursor', opts.cursor);
    if (opts.parentId) q.set('parentId', opts.parentId);
    return apiFetch(`/tournaments/${id}/comments?${q.toString()}`);
  },
  createComment(id, body) { return apiFetch(`/tournaments/${id}/comments`, { method: 'POST', body }); },
};

// ---------------- Hashtag ----------------
export const tags = {
  trending(limit = 20) { return apiFetch(`/tags/trending?limit=${limit}`); },
};

// Tìm kiếm toàn hệ thống → { posts: FeedSummary[], users: PublicUser[], tournaments: [...] }
export function search(q) { return apiFetch(`/search?q=${encodeURIComponent(q)}`); }

// Xếp hạng bài viết / bình luận / người chơi theo hoạt động thật. period: 'week' | 'all'
export function trending() { return apiFetch('/trending'); }
export function ranks(period = 'week') { return apiFetch(`/ranks?period=${period}`); }

// ---------------- Messaging (chat) ----------------
export const messaging = {
  conversations() { return apiFetch('/conversations'); },
  openDM(userId) { return apiFetch('/conversations', { method: 'POST', body: { userId } }); },
  messages(convId) { return apiFetch(`/conversations/${convId}/messages`); },
  send(convId, body) { return apiFetch(`/conversations/${convId}/messages`, { method: 'POST', body }); },
  votePoll(msgId, optionIdx) { return apiFetch(`/messages/${msgId}/vote`, { method: 'POST', body: { optionIdx } }); },
};

// ---------------- Kiểm soát feed: ẩn / chặn / báo cáo ----------------
export const moderation = {
  get() { return apiFetch('/users/me/moderation'); },
  hidePost(id) { return apiFetch(`/posts/${id}/hide`, { method: 'POST', body: {} }); },
  unhidePost(id) { return apiFetch(`/posts/${id}/hide`, { method: 'DELETE' }); },
  clearHidden() { return apiFetch('/users/me/hidden-posts', { method: 'DELETE' }); },
  mute(userId) { return apiFetch(`/users/${userId}/mute`, { method: 'POST', body: {} }); },
  unmute(userId) { return apiFetch(`/users/${userId}/mute`, { method: 'DELETE' }); },
  block(userId) { return apiFetch(`/users/${userId}/block`, { method: 'POST', body: {} }); },
  unblock(userId) { return apiFetch(`/users/${userId}/block`, { method: 'DELETE' }); },
  // type: 'post' | 'comment' | 'user'; reason: xem REPORT_REASONS (backend moderation.schemas)
  report(type, id, reason, note) { return apiFetch(`/${type}s/${id}/report`, { method: 'POST', body: { reason, note } }); },
};

// ---------------- Kiểm duyệt (chỉ quản trị viên — /users/me trả isAdmin) ----------------
export const admin = {
  reports(status = 'open', targetId) { return apiFetch(`/admin/reports?status=${status}${targetId ? `&targetId=${targetId}` : ''}`); },
  // action: 'dismiss' | 'remove' | 'suspend' | 'remove_suspend'
  resolve(targetType, targetId, action, note) { return apiFetch('/admin/reports/resolve', { method: 'POST', body: { targetType, targetId, action, note } }); },
  testEmail(to) { return apiFetch('/admin/test-email', { method: 'POST', body: to ? { to } : {} }); }, // gửi thư thử (mặc định tới chính mình) — chẩn đoán cấu hình email
};

// ---------------- Rankie vote ----------------
export const rankies = {
  vote(id, optionIds) { return apiFetch(`/rankies/${id}/vote`, { method: 'POST', body: { optionIds } }); },
  unvote(id) { return apiFetch(`/rankies/${id}/vote`, { method: 'DELETE' }); }, // huỷ phiếu
  myVote(id) { return apiFetch(`/rankies/${id}/votes/me`); },
  results(id) { return apiFetch(`/rankies/${id}/results`); },
  insights(id) { return apiFetch(`/rankies/${id}/insights`); }, // số liệu gộp cho màn kết quả
  // So kết quả với bạn bè: chỉ người mời và người nhận lời thấy lựa chọn của nhau.
  inviteCode(id) { return apiFetch(`/rankies/${id}/invite`); },
  inviter(id, code) { return apiFetch(`/rankies/${id}/invite/${code}`); },
  friends(id) { return apiFetch(`/rankies/${id}/friends`); },
  acceptInvite(id, code) { return apiFetch(`/rankies/${id}/friends`, { method: 'POST', body: { code } }); },
  removeFriend(id, userId) { return apiFetch(`/rankies/${id}/friends/${userId}`, { method: 'DELETE' }); },
  timeline(id, limit = 5) { return apiFetch(`/rankies/${id}/timeline?limit=${limit}`); },
};

// ---------------- Path ----------------
export const paths = {
  complete(id, endingName, previousEnding) {
    return apiFetch(`/paths/${id}/complete`, { method: 'POST', body: { endingName, previousEnding } });
  },
  unlocks(id) { return apiFetch(`/paths/${id}/unlocks/me`); },
  companions(id, endingName) {
    return endingName
      ? apiFetch(`/paths/${id}/companions/${encodeURIComponent(endingName)}`)
      : apiFetch(`/paths/${id}/companions`);
  },
};

// ---------------- Deck (Survey/Exam) ----------------
export const decks = {
  submit(id, payload) { return apiFetch(`/decks/${id}/submit`, { method: 'POST', body: payload }); },
  myResult(id) { return apiFetch(`/decks/${id}/my-result`); },
  stats(id) { return apiFetch(`/decks/${id}/stats`); },
  ownerResults(id) { return apiFetch(`/decks/${id}/results`); }, // chủ bài: bảng tổng hợp
};

// ---------------- Comments / Bookmarks / Social ----------------
export const comments = {
  list(postId, opts = {}) {
    const q = new URLSearchParams();
    if (opts.cursor) q.set('cursor', opts.cursor);
    if (opts.ending) q.set('ending', opts.ending);
    if (opts.parentId) q.set('parentId', opts.parentId);
    return apiFetch(`/posts/${postId}/comments?${q.toString()}`);
  },
  create(postId, body) { return apiFetch(`/posts/${postId}/comments`, { method: 'POST', body }); },
  rank(id, vote) { return apiFetch(`/comments/${id}/rank`, { method: 'PATCH', body: { vote } }); },
  remove(id) { return apiFetch(`/comments/${id}`, { method: 'DELETE' }); },
};

export const bookmarks = {
  list() { return apiFetch('/users/me/bookmarks'); },
  add(postId) { return apiFetch(`/posts/${postId}/bookmark`, { method: 'POST' }); },
  remove(postId) { return apiFetch(`/posts/${postId}/bookmark`, { method: 'DELETE' }); },
};

// Kho "Đã lưu" chung: bài/user/comment. refType ∈ 'post'|'user'|'comment'.
export const saves = {
  list() { return apiFetch('/saves'); }, // → { items: [{refType, refId, preview, createdAt}] }
  add(refType, refId, preview) { return apiFetch('/saves', { method: 'POST', body: { refType, refId, preview } }); },
  remove(refType, refId) { return apiFetch(`/saves/${refType}/${encodeURIComponent(refId)}`, { method: 'DELETE' }); },
};

export const social = {
  rankUp(authorId, tier) { return apiFetch(`/users/${authorId}/rankup`, { method: 'POST', body: { tier } }); },
  history() { return apiFetch('/users/me/history'); },
  profile(userId) { return apiFetch(`/users/${userId}`); }, // → { user, rankCounts: {tier1,tier2,tier3,total} }
  // Hồ sơ theo @handle (bỏ @ đầu, không phân biệt hoa/thường) — cho link ngắn + @nhắc tên.
  byHandle(handle) { return apiFetch(`/users/handle/${encodeURIComponent(String(handle).replace(/^@/, ''))}`); }, // → { user, rankCounts }
  postsByHandle(handle) { return apiFetch(`/users/handle/${encodeURIComponent(String(handle).replace(/^@/, ''))}/posts`); }, // → { items }
};

// Thông báo trong ứng dụng (hiện: @nhắc tên trong bình luận).
export const notifications = {
  list() { return apiFetch('/notifications'); }, // → { items: [{id,type,actor,postId,tournamentId,commentId,targetTitle,text,read,createdAt}] }
  unreadCount() { return apiFetch('/notifications/unread-count'); }, // → { count }
  readAll() { return apiFetch('/notifications/read', { method: 'POST' }); },
  read(id) { return apiFetch(`/notifications/${id}/read`, { method: 'POST' }); },
};

// Onboarding "rank everything": vote có hiện kết quả cộng đồng.
// Số liệu THẬT cho slide giới thiệu (tổng phiếu, trận nóng, bài nóng, hashtag…)
// Thông báo đẩy (Web Push)
export const push = {
  config() { return apiFetch('/push/config', { auth: false }); },
  subscribe(sub) { return apiFetch('/push/subscriptions', { method: 'POST', body: { endpoint: sub.endpoint, keys: sub.keys } }); },
  unsubscribe(endpoint) { return apiFetch('/push/subscriptions', { method: 'DELETE', body: { endpoint } }); },
};

export const stats = {
  showcase() { return apiFetch('/stats/showcase', { auth: false }); },
};

export const onboarding = {
  vote(key, choices) { return apiFetch('/onboarding/vote', { method: 'POST', body: { key, choices: [].concat(choices) } }); }, // → { key, counts, voters }
  demographics(body) { return apiFetch('/onboarding/demographics', { method: 'POST', body }); }, // → { stats: [{key,counts,voters}] }
  stats(keys) { return apiFetch('/onboarding/stats' + (keys ? `?keys=${encodeURIComponent(keys.join(','))}` : '')); },
  examples() { return apiFetch('/onboarding/examples'); }, // → { rankie, path, survey, exam } (bài thật)
};

export const series = {
  get(id) { return apiFetch(`/series/${id}`); },
  mine() { return apiFetch('/series/mine'); }, // → { items: [{ id, name, postCount }] }
  create(name) { return apiFetch('/series', { method: 'POST', body: { name } }); },
  addPost(id, postId) { return apiFetch(`/series/${id}/posts`, { method: 'POST', body: { postId } }); },
  // Gỡ bài khỏi series (bài vẫn còn, thành độc lập). Trả { removed, seriesDeleted }.
  removePost(id, postId) { return apiFetch(`/series/${id}/posts/${postId}`, { method: 'DELETE' }); },
  rename(id, name) { return apiFetch(`/series/${id}`, { method: 'PATCH', body: { name } }); },
  reorder(id, postIds) { return apiFetch(`/series/${id}/reorder`, { method: 'PATCH', body: { postIds } }); },
};

export const sessions = {
  mine() { return apiFetch('/users/me/sessions'); },
  create(postId, body) { return apiFetch(`/posts/${postId}/sessions`, { method: 'POST', body }); },
};

// ---------------- Live presentation sessions (join by code) ----------------
export const live = {
  create(postId, name, durationMinutes = null, mode = undefined) { return apiFetch('/live-sessions', { method: 'POST', body: { postId, name, durationMinutes, mode } }); },
  rename(sessionId, name) { return apiFetch(`/live-sessions/${sessionId}`, { method: 'PATCH', body: { name } }); },
  remove(sessionId) { return apiFetch(`/live-sessions/${sessionId}`, { method: 'DELETE' }); },
  byCode(code) { return apiFetch(`/live-sessions/code/${encodeURIComponent(code)}`, { auth: false }); },
  start(sessionId, durationMinutes = null) { return apiFetch(`/live-sessions/${sessionId}/start`, { method: 'POST', body: { durationMinutes } }); },
  join(sessionId, name) { return apiFetch(`/live-sessions/${sessionId}/join`, { auth: false, method: 'POST', body: { name } }); },
  submit(sessionId, participantId, answers) { return apiFetch(`/live-sessions/${sessionId}/participants/${participantId}/answers`, { auth: false, method: 'POST', body: { answers } }); },
  participantResult(sessionId, participantId) { return apiFetch(`/live-sessions/${sessionId}/participants/${participantId}/result`, { auth: false }); },
  results(sessionId) { return apiFetch(`/live-sessions/${sessionId}/results`); },
  end(sessionId) { return apiFetch(`/live-sessions/${sessionId}/end`, { method: 'POST' }); },
};

// ---------------- Uploads ----------------
let uploading = 0;
const uploadListeners = new Set();
export const uploadsBusy = () => uploading > 0;
export function onUploadsChange(fn) { uploadListeners.add(fn); return () => { uploadListeners.delete(fn); }; }
async function tracked(run) {
  uploading += 1; uploadListeners.forEach((f) => f());
  try { return await run(); } finally { uploading -= 1; uploadListeners.forEach((f) => f()); }
}

// Ảnh chụp điện thoại thường 3–15MB: thu về tối đa 2000px để tải nhanh và không vượt mức 8MB của
// máy chủ. PNG giữ nguyên định dạng (nền trong suốt); GIF không đụng vào. Không đọc được thì gửi ảnh gốc.
// `jpeg`: đổi cả PNG sang JPEG (ảnh chụp màn hình giữ PNG thì nặng gấp nhiều lần).
async function shrinkImage(file, { max = 2000, quality = 0.86, jpeg = false } = {}) {
  if (file.type === 'image/gif' || file.size < (jpeg ? 150 : 700) * 1024) return file;
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    const ctx = cv.getContext('2d');
    if (jpeg) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); }
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const type = !jpeg && (file.type === 'image/png' || file.type === 'image/webp') ? file.type : 'image/jpeg';
    const blob = await new Promise((ok) => cv.toBlob(ok, type, quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `anh.${blob.type.split('/')[1].replace('jpeg', 'jpg')}`, { type: blob.type });
  } catch { return file; } finally { URL.revokeObjectURL(src); }
}

// Chữ ký để gửi ảnh thẳng lên kho ảnh, không vòng qua máy chủ (nhanh hơn hẳn). Dùng một lần,
// xin sẵn từ lúc mở thư viện ảnh. Có trục trặc gì thì quay về đường cũ qua máy chủ.
let signed = null; // { at, promise }
export function prepareUpload() {
  if (signed && Date.now() - signed.at < 20 * 60 * 1000) return signed.promise;
  const mine = { at: Date.now() };
  mine.promise = apiFetch('/uploads/sign', { method: 'POST' }).then((r) => r?.direct || null).catch(() => { if (signed === mine) signed = null; return null; });
  signed = mine;
  return mine.promise;
}
async function sendDirect(file) {
  const wait = prepareUpload(); signed = null;
  const d = await wait;
  if (!d) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 25000);
  try {
    const fd = new FormData();
    Object.entries(d.fields).forEach(([k, v]) => fd.append(k, v));
    fd.append('file', file);
    const res = await fetch(d.url, { method: 'POST', body: fd, signal: stop.signal });
    const out = res.ok ? await res.json() : null;
    return out?.secure_url ? { url: out.secure_url } : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

export function uploadImage(file, kind = 'image', opts) {
  return tracked(async () => {
    const small = await shrinkImage(file, opts);
    if (small.size > 8 * 1024 * 1024) throw new ApiError(400, 'TOO_LARGE', 'Ảnh quá lớn, chọn ảnh dưới 8MB nhé.');
    const direct = await sendDirect(small);
    if (direct) return direct;
    const fd = new FormData();
    fd.append('file', small);
    return apiFetch(`/uploads/${kind === 'scene' ? 'scene' : 'image'}`, { method: 'POST', body: fd });
  });
}

/** Video ngắn (mp4/webm/mov ≤ 40MB) → { url }. */
export function uploadVideo(file) {
  return tracked(() => {
    const fd = new FormData();
    fd.append('file', file);
    return apiFetch('/uploads/video', { method: 'POST', body: fd });
  });
}

// ---------------- Realtime (single shared WebSocket) ----------------
let ws = null;
let wsReady = false;
const pending = [];
const roomHandlers = new Map(); // rankieId → Set(handler)
const liveHandlers = new Map(); // sessionId → Set(handler)  — presenter (kết quả đầy đủ)
const liveStateHandlers = new Map(); // sessionId → Set(handler)  — participant (phase/endsAt)
const chatHandlers = new Map(); // conversationId → Set(handler)  — tin nhắn/poll realtime

// Đứt mạng / máy chủ khởi động lại → tự nối lại (1s, 2s, 4s… tối đa 15s) khi còn màn đang nghe.
let wsRetry = 0;
let wsTimer = null;
let wsDropped = false; // vừa bị đứt → nối lại xong thì báo các màn nạp phần đã lỡ
const reconnectHandlers = new Set();
/** Gọi fn sau khi kết nối realtime được NỐI LẠI (để nạp lại phần đã lỡ). Trả về hàm huỷ. */
/** Kết nối trực tiếp đang mở? (để chỉ hỏi máy chủ dày khi mất kết nối) */
export const isRealtimeUp = () => !!ws && ws.readyState === 1;
export function onReconnect(fn) { reconnectHandlers.add(fn); return () => reconnectHandlers.delete(fn); }
const wsNeeded = () => roomHandlers.size + liveHandlers.size + liveStateHandlers.size + chatHandlers.size > 0;
function tokenExpired(t) {
  try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000 < Date.now() + 5000; } catch { return false; }
}
function scheduleReconnect() {
  if (wsTimer || !wsNeeded()) return;
  wsTimer = setTimeout(async () => {
    wsTimer = null;
    if (!wsNeeded()) return;
    const t = getAccessToken();
    if (t && tokenExpired(t)) await doRefresh(); // token hết hạn → máy chủ coi là khách, chat/phòng thi không vào lại được
    ensureSocket();
  }, Math.min(15000, 1000 * 2 ** wsRetry++));
}
function reconnectNow() {
  if (!wsNeeded() || (ws && ws.readyState <= WebSocket.OPEN)) return;
  if (wsTimer) { clearTimeout(wsTimer); wsTimer = null; }
  wsRetry = 0;
  scheduleReconnect();
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', reconnectNow);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reconnectNow(); });
}

function ensureSocket() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  const token = getAccessToken();
  try {
    ws = new WebSocket(`${WS_URL}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`);
  } catch {
    ws = null;
    scheduleReconnect();
    return;
  }
  wsReady = false;
  ws.onopen = () => {
    wsReady = true;
    wsRetry = 0;
    // re-subscribe existing rooms + flush queued messages
    for (const rankieId of roomHandlers.keys()) ws.send(JSON.stringify({ type: 'subscribe_rankie', rankieId }));
    for (const sessionId of liveHandlers.keys()) ws.send(JSON.stringify({ type: 'subscribe_live', sessionId }));
    for (const sessionId of liveStateHandlers.keys()) ws.send(JSON.stringify({ type: 'subscribe_live_state', sessionId }));
    for (const conversationId of chatHandlers.keys()) ws.send(JSON.stringify({ type: 'subscribe_chat', conversationId }));
    while (pending.length) ws.send(pending.shift());
    if (wsDropped) { wsDropped = false; for (const h of reconnectHandlers) { try { h(); } catch { /* */ } } }
  };
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === 'vote_update' && roomHandlers.has(m.rankieId)) {
      for (const h of roomHandlers.get(m.rankieId)) { try { h(m.options); } catch { /* */ } }
    } else if (m.type === 'live_update' && liveHandlers.has(m.sessionId)) {
      for (const h of liveHandlers.get(m.sessionId)) { try { h(m.results); } catch { /* */ } }
    } else if (m.type === 'live_state' && liveStateHandlers.has(m.sessionId)) {
      for (const h of liveStateHandlers.get(m.sessionId)) { try { h(m.state); } catch { /* */ } }
    } else if ((m.type === 'chat_message' || m.type === 'chat_poll_update') && chatHandlers.has(m.conversationId)) {
      for (const h of chatHandlers.get(m.conversationId)) { try { h(m); } catch { /* */ } }
    }
  };
  ws.onclose = () => { wsReady = false; ws = null; wsDropped = true; scheduleReconnect(); };
  ws.onerror = () => { /* swallow; REST still works */ };
}

function wsSend(obj) {
  ensureSocket();
  const msg = JSON.stringify(obj);
  if (ws && wsReady && ws.readyState === WebSocket.OPEN) ws.send(msg);
  else if (obj.type === 'vote') pending.push(msg); // đăng ký phòng: onopen tự gửi lại theo danh sách đang nghe
}

/** Subscribe to live vote updates for a rankie. Returns an unsubscribe fn. */
export function subscribeRankie(rankieId, onUpdate) {
  if (!roomHandlers.has(rankieId)) {
    roomHandlers.set(rankieId, new Set());
    wsSend({ type: 'subscribe_rankie', rankieId });
  }
  roomHandlers.get(rankieId).add(onUpdate);
  return () => {
    const set = roomHandlers.get(rankieId);
    if (!set) return;
    set.delete(onUpdate);
    if (set.size === 0) {
      roomHandlers.delete(rankieId);
      wsSend({ type: 'unsubscribe_rankie', rankieId });
    }
  };
}

/** Cast a vote over WebSocket (server broadcasts vote_update). */
export function voteRealtime(rankieId, optionIds) {
  wsSend({ type: 'vote', rankieId, optionIds });
}

/** Nghe tin nhắn/poll realtime của một hội thoại. onEvent({type, message|poll}). Trả về hàm hủy. */
export function subscribeChat(conversationId, onEvent) {
  if (!chatHandlers.has(conversationId)) {
    chatHandlers.set(conversationId, new Set());
    wsSend({ type: 'subscribe_chat', conversationId });
  }
  chatHandlers.get(conversationId).add(onEvent);
  return () => {
    const set = chatHandlers.get(conversationId);
    if (!set) return;
    set.delete(onEvent);
    if (set.size === 0) {
      chatHandlers.delete(conversationId);
      wsSend({ type: 'unsubscribe_chat', conversationId });
    }
  };
}

/** Presenter theo dõi phiên trực tiếp realtime. onUpdate(results). Trả về hàm hủy. */
export function subscribeLive(sessionId, onUpdate) {
  if (!liveHandlers.has(sessionId)) {
    liveHandlers.set(sessionId, new Set());
    wsSend({ type: 'subscribe_live', sessionId });
  }
  liveHandlers.get(sessionId).add(onUpdate);
  return () => {
    const set = liveHandlers.get(sessionId);
    if (!set) return;
    set.delete(onUpdate);
    if (set.size === 0) {
      liveHandlers.delete(sessionId);
      wsSend({ type: 'unsubscribe_live', sessionId });
    }
  };
}

/** Người tham gia theo dõi TRẠNG THÁI phiên realtime (phase/endsAt). Trả về hàm hủy. */
export function subscribeLiveState(sessionId, onState) {
  if (!liveStateHandlers.has(sessionId)) {
    liveStateHandlers.set(sessionId, new Set());
    wsSend({ type: 'subscribe_live_state', sessionId });
  }
  liveStateHandlers.get(sessionId).add(onState);
  return () => {
    const set = liveStateHandlers.get(sessionId);
    if (!set) return;
    set.delete(onState);
    if (set.size === 0) {
      liveStateHandlers.delete(sessionId);
      wsSend({ type: 'unsubscribe_live_state', sessionId });
    }
  };
}

export default {
  stats, push,
  BASE_URL, WS_URL, apiFetch, isLoggedIn, getAccessToken, clearTokens, setAuthLostHandler,
  auth, admin, posts, rankies, tournaments, messaging, moderation, search, ranks, trending, paths, decks, comments, bookmarks, saves, social, series, sessions, live, tags, notifications, onboarding,
  uploadImage, uploadVideo, prepareUpload, subscribeRankie, subscribeLive, subscribeLiveState, subscribeChat, onReconnect, isRealtimeUp, voteRealtime, ApiError,
};

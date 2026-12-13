import axios from 'axios'

function resolveApiBaseUrl() {
  const configuredUrl = import.meta.env.VITE_API_URL
  if (configuredUrl) return configuredUrl

  if (typeof window === 'undefined') {
    return 'http://localhost:8007'
  }

  const host = window.location.hostname
  const apiHost = host === '127.0.0.1' ? 'localhost' : host
  return `http://${apiHost}:8007`
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: { 'Content-Type': 'application/json' },
})

async function requestWithFallback(requests) {
  let lastError = null
  for (const run of requests) {
    try {
      const response = await run()
      return response.data
    } catch (error) {
      const status = error?.response?.status
      if (status === 404) {
        lastError = error
        continue
      }
      throw error
    }
  }

  if (lastError) throw lastError
  throw new Error('No request candidates provided')
}

const TOKEN_KEYS = {
  access: 'gym_access_token',
  refresh: 'gym_refresh_token',
}

export const getAccessToken = () => localStorage.getItem(TOKEN_KEYS.access)
export const getRefreshToken = () => localStorage.getItem(TOKEN_KEYS.refresh)

export function setTokens({ accessToken, refreshToken }) {
  if (accessToken) localStorage.setItem(TOKEN_KEYS.access, accessToken)
  if (refreshToken) localStorage.setItem(TOKEN_KEYS.refresh, refreshToken)
}

export function clearTokens() {
  localStorage.removeItem(TOKEN_KEYS.access)
  localStorage.removeItem(TOKEN_KEYS.refresh)
}

api.interceptors.request.use((config) => {
  const token = getAccessToken()
  if (token) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

let isRefreshing = false
let pendingRequests = []

function flushPendingRequests(newToken) {
  pendingRequests.forEach((cb) => cb(newToken))
  pendingRequests = []
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    const status = error?.response?.status

    if (!originalRequest || status !== 401 || originalRequest._retry) {
      return Promise.reject(error)
    }

    const refreshToken = getRefreshToken()
    if (!refreshToken || originalRequest.url?.includes('/auth/login') || originalRequest.url?.includes('/auth/refresh')) {
      clearTokens()
      return Promise.reject(error)
    }

    if (isRefreshing) {
      return new Promise((resolve) => {
        pendingRequests.push((newToken) => {
          originalRequest.headers.Authorization = `Bearer ${newToken}`
          resolve(api(originalRequest))
        })
      })
    }

    originalRequest._retry = true
    isRefreshing = true

    try {
      const refreshResponse = await axios.post(`${api.defaults.baseURL}/auth/refresh`, { refresh_token: refreshToken })
      const newAccess = refreshResponse.data.access_token
      const newRefresh = refreshResponse.data.refresh_token
      setTokens({ accessToken: newAccess, refreshToken: newRefresh })
      flushPendingRequests(newAccess)
      originalRequest.headers.Authorization = `Bearer ${newAccess}`
      return api(originalRequest)
    } catch (refreshError) {
      clearTokens()
      pendingRequests = []
      return Promise.reject(refreshError)
    } finally {
      isRefreshing = false
    }
  }
)

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const loginAuth = (username, password) =>
  api.post('/auth/login', { username, password }).then((r) => r.data)

export const meAuth = () => api.get('/auth/me').then((r) => r.data)

export const logoutAuth = (refreshToken) =>
  api.post('/auth/logout', { refresh_token: refreshToken }).then((r) => r.data)

// ─── Permissions ──────────────────────────────────────────────────────────────
export const getPermissionPages = () => api.get('/permissions/pages').then((r) => r.data)
export const getPermissionRoles = () => api.get('/permissions/roles').then((r) => r.data)
export const getRolePages = (role) => api.get(`/permissions/roles/${role}/pages`).then((r) => r.data)
export const updateRolePages = (role, pages) =>
  api.put(`/permissions/roles/${role}/pages`, { pages }).then((r) => r.data)

// ─── Membres ──────────────────────────────────────────────────────────────────
export const getMembres = () => requestWithFallback([
  () => api.get('/membres/'),
  () => api.get('/api/membres'),
])
export const createMembre = (data) => requestWithFallback([
  () => api.post('/membres/', data),
  () => api.post('/api/membres', data),
])
export const updateMembre = (id, d) => requestWithFallback([
  () => api.put(`/membres/${id}`, d),
  () => api.put(`/api/membres/${id}`, d),
])
export const deleteMembre = (id) => requestWithFallback([
  () => api.delete(`/membres/${id}`),
  () => api.delete(`/api/membres/${id}`),
])
export const toggleStatut = (id) => requestWithFallback([
  () => api.patch(`/membres/${id}/toggle`),
  () => api.patch(`/api/membres/${id}/toggle`),
])
export const exportMembresPDF = async () => {
  try {
    const response = await api.get('/membres/export/pdf', { responseType: 'blob' })
    return response.data
  } catch (error) {
    if (error?.response?.status !== 404) throw error
    const response = await api.get('/api/membres/export/pdf', { responseType: 'blob' })
    return response.data
  }
}

// ─── Config ───────────────────────────────────────────────────────────────────
export const getConfig = () => api.get('/config').then(r => r.data)

// ─── Settings & Activities ───────────────────────────────────────────────────
export const getSettings = () => api.get('/settings').then(r => r.data)
export const updateSettings = (data) => api.put('/settings', data).then(r => r.data)
export const getKioskPinStatus = () => api.get('/settings/kiosk-pin/status').then(r => r.data)
export const updateKioskPin = (data) => api.put('/settings/kiosk-pin', data).then(r => r.data)

export const getActivities = () => api.get('/settings/activities').then(r => r.data)
export const createActivity = (data) => api.post('/settings/activities', data).then(r => r.data)
export const updateActivity = (id, d) => api.put(`/settings/activities/${id}`, d).then(r => r.data)
export const deleteActivity = (id) => api.delete(`/settings/activities/${id}`).then(r => r.data)

// ─── Account ─────────────────────────────────────────────────────────────────
export const changePassword = (data) => api.post('/auth/me/password', data).then(r => r.data)
export const getStaffUsers = () => api.get('/permissions/users').then(r => r.data)
export const resetStaffPassword = (id) => api.post(`/permissions/users/${id}/reset-password`).then(r => r.data)

// ─── Online shop (public, no login) ───────────────────────────────────────────
export const getShopInfo = () => api.get('/shop/info').then(r => r.data)
export const getShopLegal = (slug, lang) => api.get(`/shop/legal/${slug}`, { params: { lang } }).then(r => r.data)
export const getShopProducts = () => api.get('/shop/products').then(r => r.data)
// The catalogue is asked for as soon as a shop page opens (App.jsx), while the shop's code is still downloading.
let shopProductsEarly = null
export const prefetchShopProducts = () => {
  if (!shopProductsEarly) shopProductsEarly = getShopProducts()
  shopProductsEarly.catch(() => { shopProductsEarly = null })
}
export const takeShopProducts = () => {
  const early = shopProductsEarly
  shopProductsEarly = null
  return early || getShopProducts()
}
export const getShopProduct = (id) => api.get(`/shop/products/${id}`).then(r => r.data)
export const createShopOrder = (data) => api.post('/shop/orders', data).then(r => r.data)
export const trackShopOrder = (data) => api.post('/shop/orders/track', data).then(r => r.data)
export const getShopPacks = () => api.get('/shop/packs').then(r => r.data)
export const getShopPromos = () => api.get('/shop/promos').then(r => r.data)
export const createStockAlert = (data) => api.post('/shop/alerts', data).then(r => r.data)
// Staff side of the shop extras
export const getAdminPacks = () => api.get('/shop-admin/packs').then(r => r.data)
export const saveAdminPack = (data) => (data.id ? api.put(`/shop-admin/packs/${data.id}`, data) : api.post('/shop-admin/packs', data)).then(r => r.data)
export const deleteAdminPack = (id) => api.delete(`/shop-admin/packs/${id}`)
export const getAdminPromos = () => api.get('/shop-admin/promos').then(r => r.data)
export const saveAdminPromo = (data) => (data.id ? api.put(`/shop-admin/promos/${data.id}`, data) : api.post('/shop-admin/promos', data)).then(r => r.data)
export const deleteAdminPromo = (id) => api.delete(`/shop-admin/promos/${id}`)
export const getAdminAlerts = () => api.get('/shop-admin/alerts').then(r => r.data)
export const markAlertDone = (id) => api.post(`/shop-admin/alerts/${id}/done`)
export const getAdminReminders = () => api.get('/shop-admin/reminders').then(r => r.data)
export const markReminderDone = (id) => api.post(`/shop-admin/reminders/${id}/done`)
// Share this link rather than /shop?p=ID: this page gives WhatsApp and Instagram the product's preview.
export const updateCommande = (id, data) => api.patch(`/commandes/${id}/status`, data).then(r => r.data)

// ─── Planning (weekly sessions) ───────────────────────────────────────────────
export const getSeances = () => api.get('/seances').then(r => r.data)
export const createSeance = (data) => api.post('/seances', data).then(r => r.data)
export const updateSeance = (id, d) => api.put(`/seances/${id}`, d).then(r => r.data)
export const deleteSeance = (id) => api.delete(`/seances/${id}`).then(r => r.data)

// ─── Coaches ─────────────────────────────────────────────────────────────────
export const getCoaches = () => api.get('/coaches').then(r => r.data)
export const createCoach = (data) => api.post('/coaches', data).then(r => r.data)
export const updateCoach = (id, d) => api.put(`/coaches/${id}`, d).then(r => r.data)
export const deleteCoach = (id) => api.delete(`/coaches/${id}`).then(r => r.data)

// ─── Paiements ────────────────────────────────────────────────────────────────
export const getPaiements = () => requestWithFallback([
  () => api.get('/paiements/'),
  () => api.get('/api/paiements'),
])
export const createPaiement = (data) => requestWithFallback([
  () => api.post('/paiements/', data),
  () => api.post('/api/paiements', data),
])
export const createPaiementWorkflow = (data) => requestWithFallback([
  () => api.post('/paiements/workflow', data),
  () => api.post('/api/paiements/workflow', data),
])
export const telechargerRecu = async (id) => {
  try {
    const response = await api.get(`/paiements/${id}/recu`, { responseType: 'blob' })
    return response.data
  } catch (error) {
    if (error?.response?.status !== 404) throw error
    const response = await api.get(`/api/paiements/${id}/recu`, { responseType: 'blob' })
    return response.data
  }
}

// ─── Notifications ─────────────────────────────────────────────────────────────
export const getNotifications = () => api.get('/notifications').then((r) => r.data)
export const createNotification = (data) => api.post('/notifications', data).then((r) => r.data)
export const deleteNotification = (id) => api.delete(`/notifications/${id}`).then((r) => r.data)
export const getNotificationRecipients = (id) => api.get(`/notifications/${id}/recipients`).then((r) => r.data)

// ─── Access Control ──────────────────────────────────────────────────────────
export const checkAccess = (imageBase64, qrOnly = false, cardSerial = null) => api.post('/access-control/check', { image_base64: imageBase64, qr_only: qrOnly, card_serial: cardSerial }).then(r => r.data)
export const getAccessHistory = (limit = 50) => api.get('/access-control/history', { params: { limit } }).then(r => r.data)
// Light version for live polling: no nested member/photo, only rows since `since` (ISO datetime).
export const getAccessFeed = (since, limit = 500) => api.get('/access-control/history', { params: { since, limit, compact: true } }).then(r => r.data)
export const enrollMember = (membreId, imageBase64) => api.post(`/access-control/enroll/${membreId}`, { image_base64: imageBase64 }).then(r => r.data)

// ─── Boutique / Products ────────────────────────────────────────────────────────
export const getProducts = () => requestWithFallback([
  () => api.get('/products/'),
  () => api.get('/api/products')
])
export const createProduct = (data) => requestWithFallback([
  () => api.post('/products/', data),
  () => api.post('/api/products', data)
])
export const updateProduct = (id, data) => requestWithFallback([
  () => api.put(`/products/${id}`, data),
  () => api.put(`/api/products/${id}`, data)
])
export const deleteProduct = (id) => requestWithFallback([
  () => api.delete(`/products/${id}`),
  () => api.delete(`/api/products/${id}`)
])

// ─── Commandes / Orders ──────────────────────────────────────────────────────────
export const getCommandes = () => requestWithFallback([
  () => api.get('/commandes/'),
  () => api.get('/api/commandes')
])
export const updateCommandeStatus = (id, status) => requestWithFallback([
  () => api.patch(`/commandes/${id}/status`, { status }),
  () => api.patch(`/api/commandes/${id}/status`, { status })
])

export default api


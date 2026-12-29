import { Script } from "scripting"
import { rsaEncryptString } from "../utils/rsa"

const memoryFallback = new Map<string, string>()

interface GlobalStorageLike {
  get?: <T = unknown>(key: string) => T | null | undefined
  set?: (key: string, value: unknown) => void
}

interface GlobalFileManagerLike {
  existsSync?: (path: string) => boolean
  readAsStringSync?: (path: string) => string
  writeAsStringSync?: (path: string, content: string) => void
}

function getFileStorePath(): string {
  const dir = (Script as { directory?: string }).directory
  return dir ? `${dir}/xdzsoa_store.json` : ""
}

function readFileStore(): Record<string, string> {
  const fm = (globalThis as Record<string, unknown>).FileManager as GlobalFileManagerLike | undefined
  const path = getFileStorePath()
  if (!fm || !path || typeof fm.readAsStringSync !== "function") return {}
  try {
    if (typeof fm.existsSync === "function" && !fm.existsSync(path)) return {}
    const raw = fm.readAsStringSync(path)
    return raw ? (JSON.parse(raw) as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function writeFileStore(data: Record<string, string>): void {
  const fm = (globalThis as Record<string, unknown>).FileManager as GlobalFileManagerLike | undefined
  const path = getFileStorePath()
  if (!fm || !path || typeof fm.writeAsStringSync !== "function") return
  try {
    fm.writeAsStringSync(path, JSON.stringify(data))
  } catch {
    // 忽略写入异常，已有内存兜底
  }
}

const kvStorage = {
  get(key: string): string {
    const gStorage = (globalThis as Record<string, unknown>).Storage as GlobalStorageLike | undefined
    if (gStorage && typeof gStorage.get === "function") {
      try {
        const val = gStorage.get<string>(key)
        if (typeof val === "string") return val
      } catch {
        // 降级到 FileManager
      }
    }
    const fileData = readFileStore()
    if (typeof fileData[key] === "string") return fileData[key]
    return memoryFallback.get(key) || ""
  },
  set(key: string, value: string): void {
    memoryFallback.set(key, value)
    const gStorage = (globalThis as Record<string, unknown>).Storage as GlobalStorageLike | undefined
    if (gStorage && typeof gStorage.set === "function") {
      try {
        gStorage.set(key, value)
        return
      } catch {
        // 降级到 FileManager
      }
    }
    const fileData = readFileStore()
    fileData[key] = value
    writeFileStore(fileData)
  },
}

export const DEFAULT_BASE_URL = ""

const STORAGE_KEYS = {
  baseUrl: "xdzsoa_base_url",
  token: "xdzsoa_token",
  tenantId: "xdzsoa_tenant_id",
  userInfo: "xdzsoa_user_info",
  account: "xdzsoa_account",
  password: "xdzsoa_password",
  rememberPwd: "xdzsoa_remember_pwd",
  deviceCode: "xdzsoa_device_code",
  punchDraft: "xdzsoa_punch_draft",
  wifiProfiles: "xdzsoa_wifi_profiles",
  activeWifiId: "xdzsoa_active_wifi_id",
} as const

export interface WifiProfile {
  id: string
  name: string
  wifiSsid: string
  wifiBssid: string
}

export interface LoginUserInfo {
  id?: string
  username?: string
  realname?: string
  departIds?: string
  orgCodeTxt?: string
  orgCode?: string
  relTenantIds?: string | number
  [key: string]: unknown
}

export interface TodayAttendance {
  clockInDone?: boolean
  clockOutDone?: boolean
  clockInTime?: string
  clockOutTime?: string
  nextAction?: string
  nextActionLabel?: string
  attendanceGroup?: string
  standardClockIn?: string
  standardClockOut?: string
  pendingLate?: boolean
  pendingEarlyLeave?: boolean
  pendingClockInResultLabel?: string
  pendingClockOutResult?: string
  pendingClockOutResultLabel?: string
  serverDateTime?: string
  serverTime?: string
  [key: string]: unknown
}

export interface WifiRule {
  id?: string
  name?: string
  ssid?: string
  wifiSsid?: string
  bssid?: string
  wifiBssid?: string
  [key: string]: unknown
}

function normalizeRuleItem(item: Record<string, unknown>, idx: number): WifiRule | null {
  const ssid = String(
    item.ssid ?? item.wifiSsid ?? item.wifiName ?? item.ssidName ?? item.name ?? ""
  ).trim()
  const bssid = String(
    item.bssid ?? item.wifiBssid ?? item.mac ?? item.macAddress ?? ""
  ).trim()
  const name = String(item.name ?? item.wifiName ?? ssid ?? "").trim()
  if (!ssid && !bssid) return null
  return {
    ...item,
    id: item.id != null ? String(item.id) : `rule-${idx}`,
    name: name || ssid || bssid,
    wifiSsid: ssid,
    wifiBssid: bssid,
  }
}

export interface PunchDraft {
  punchType: "clockIn" | "clockOut"
  fieldMode: boolean
  source: string
  wifiSsid: string
  wifiBssid: string
  lat: string
  lng: string
  address: string
  photoUrl: string
  remark: string
  isUpdate: boolean
  late: boolean
  earlyLeave: boolean
}

export const DEFAULT_PUNCH_DRAFT: PunchDraft = {
  punchType: "clockIn",
  fieldMode: false,
  source: "mobile",
  wifiSsid: "",
  wifiBssid: "",
  lat: "",
  lng: "",
  address: "",
  photoUrl: "",
  remark: "",
  isUpdate: false,
  late: false,
  earlyLeave: false,
}

export class AuthExpiredError extends Error {
  constructor(message = "登录已过期，请重新登录") {
    super(message)
    this.name = "AuthExpiredError"
  }
}

export function getBaseUrl(): string {
  const saved = kvStorage.get(STORAGE_KEYS.baseUrl)
  const raw = (saved && saved.trim()) || DEFAULT_BASE_URL
  return raw.replace(/\/+$/, "")
}

export function setBaseUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, "")
  kvStorage.set(STORAGE_KEYS.baseUrl, clean)
}

export function getToken(): string {
  return kvStorage.get(STORAGE_KEYS.token) || ""
}

export function getTenantId(): string {
  return kvStorage.get(STORAGE_KEYS.tenantId) || ""
}

export function getSavedAccount(): string {
  return kvStorage.get(STORAGE_KEYS.account) || ""
}

export function getRememberPassword(): boolean {
  const val = kvStorage.get(STORAGE_KEYS.rememberPwd)
  return val !== "false"
}

export function setRememberPassword(remember: boolean): void {
  kvStorage.set(STORAGE_KEYS.rememberPwd, remember ? "true" : "false")
  if (!remember) {
    kvStorage.set(STORAGE_KEYS.password, "")
  }
}

export function getSavedPassword(): string {
  if (!getRememberPassword()) return ""
  return kvStorage.get(STORAGE_KEYS.password) || ""
}

export function getWifiProfiles(): WifiProfile[] {
  const raw = kvStorage.get(STORAGE_KEYS.wifiProfiles)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as WifiProfile[]) : []
  } catch {
    return []
  }
}

export function saveWifiProfiles(profiles: WifiProfile[]): void {
  kvStorage.set(STORAGE_KEYS.wifiProfiles, JSON.stringify(profiles))
}

export function getActiveWifiId(): string {
  return kvStorage.get(STORAGE_KEYS.activeWifiId) || ""
}

export function setActiveWifiProfile(profile: WifiProfile | null): void {
  if (!profile) {
    kvStorage.set(STORAGE_KEYS.activeWifiId, "")
    return
  }
  kvStorage.set(STORAGE_KEYS.activeWifiId, profile.id)
  const draft = getPunchDraft()
  savePunchDraft({
    ...draft,
    wifiSsid: profile.wifiSsid,
    wifiBssid: profile.wifiBssid,
  })
}

export function upsertWifiProfile(input: {
  id?: string
  name: string
  wifiSsid: string
  wifiBssid: string
}): WifiProfile {
  const list = getWifiProfiles()
  const cleanName = input.name.trim() || input.wifiSsid.trim() || "未命名 WiFi"
  const cleanSsid = input.wifiSsid.trim()
  const cleanBssid = input.wifiBssid.trim()

  if (input.id) {
    const idx = list.findIndex((item) => item.id === input.id)
    if (idx >= 0) {
      const updated: WifiProfile = {
        id: input.id,
        name: cleanName,
        wifiSsid: cleanSsid,
        wifiBssid: cleanBssid,
      }
      list[idx] = updated
      saveWifiProfiles(list)
      if (getActiveWifiId() === updated.id) {
        setActiveWifiProfile(updated)
      }
      return updated
    }
  }

  const created: WifiProfile = {
    id: "wifi-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    name: cleanName,
    wifiSsid: cleanSsid,
    wifiBssid: cleanBssid,
  }
  list.push(created)
  saveWifiProfiles(list)
  if (!getActiveWifiId()) {
    setActiveWifiProfile(created)
  }
  return created
}

export function deleteWifiProfile(id: string): WifiProfile[] {
  const next = getWifiProfiles().filter((item) => item.id !== id)
  saveWifiProfiles(next)
  if (getActiveWifiId() === id) {
    setActiveWifiProfile(next[0] || null)
  }
  return next
}

export function getUserInfo(): LoginUserInfo | null {
  const raw = kvStorage.get(STORAGE_KEYS.userInfo)
  if (!raw) return null
  try {
    return JSON.parse(raw) as LoginUserInfo
  } catch {
    return null
  }
}

export function clearAuth(): void {
  kvStorage.set(STORAGE_KEYS.token, "")
  kvStorage.set(STORAGE_KEYS.tenantId, "")
  kvStorage.set(STORAGE_KEYS.userInfo, "")
}

export function getPunchDraft(): PunchDraft {
  const raw = kvStorage.get(STORAGE_KEYS.punchDraft)
  if (!raw) return { ...DEFAULT_PUNCH_DRAFT }
  try {
    return { ...DEFAULT_PUNCH_DRAFT, ...(JSON.parse(raw) as Partial<PunchDraft>) }
  } catch {
    return { ...DEFAULT_PUNCH_DRAFT }
  }
}

export function savePunchDraft(draft: PunchDraft): void {
  kvStorage.set(STORAGE_KEYS.punchDraft, JSON.stringify(draft))
}

function getOrCreateDeviceCode(): string {
  const existing = kvStorage.get(STORAGE_KEYS.deviceCode)
  if (existing) return existing
  const generated =
    "scripting-" +
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 10)
  kvStorage.set(STORAGE_KEYS.deviceCode, generated)
  return generated
}

interface ApiEnvelope<T = unknown> {
  code?: number
  message?: string
  msg?: string
  data?: T
  result?: T
  success?: boolean
}

async function requestJson<T>(
  path: string,
  options: {
    method?: "GET" | "POST"
    query?: Record<string, string | number | boolean | undefined>
    body?: Record<string, unknown>
    withAuth?: boolean
    baseUrlOverride?: string
  } = {}
): Promise<{ data: T; raw: ApiEnvelope<T> }> {
  const { method = "GET", query, body, withAuth = true, baseUrlOverride } = options
  const baseUrl = (baseUrlOverride || getBaseUrl()).replace(/\/+$/, "")
  const normalizedPath = path.startsWith("/") ? path : `/${path}`
  let url = `${baseUrl}${normalizedPath}`

  if (query) {
    const pairs: string[] = []
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== "") {
        pairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      }
    }
    if (pairs.length > 0) {
      url += (url.includes("?") ? "&" : "?") + pairs.join("&")
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    Accept: "application/json, text/plain, */*",
  }

  if (withAuth) {
    const token = getToken()
    const tenantId = getTenantId()
    if (token) headers["X-Access-Token"] = token
    if (tenantId) headers["tenant-id"] = tenantId
  }

  const response = await fetch(url, {
    method,
    headers,
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  })

  if (response.status === 401) {
    clearAuth()
    throw new AuthExpiredError("登录凭证已失效（HTTP 401）")
  }

  const text = await response.text()
  let parsed: ApiEnvelope<T>
  try {
    parsed = JSON.parse(text) as ApiEnvelope<T>
  } catch {
    throw new Error(`服务端返回非 JSON（HTTP ${response.status}）: ${text.slice(0, 120)}`)
  }

  const code = parsed.code ?? -1
  const errMsg = String(parsed.message || parsed.msg || "")
  if (
    code === 401 ||
    /token.*(失效|过期)|请重新登录|未登录/i.test(errMsg)
  ) {
    clearAuth()
    throw new AuthExpiredError(errMsg || "登录已过期，请重新登录")
  }

  if (code !== 200 && code !== 0) {
    throw new Error(errMsg || `请求失败（code: ${code}）`)
  }

  const payload = (parsed.result !== undefined ? parsed.result : parsed.data) as T
  return { data: payload, raw: parsed }
}

/**
 * 账号密码登录（参考 xdzsoa UserHelper.userLoginRequest）
 */
export async function loginWithPassword(
  account: string,
  password: string,
  baseUrlInput?: string
): Promise<{ token: string; userInfo: LoginUserInfo }> {
  const cleanBaseUrl = (baseUrlInput || getBaseUrl()).trim().replace(/\/+$/, "")
  if (!cleanBaseUrl) {
    throw new Error("请先填写服务器接口地址")
  }
  setBaseUrl(cleanBaseUrl)

  const encryptedPassword = rsaEncryptString(password)
  const params = {
    appPackage: "com.xdzs.project_manage",
    deviceInfo: "",
    deviceCode: getOrCreateDeviceCode(),
    loginType: 1,
    deviceType: "3",
    accountInfo: "",
    username: account,
    password: encryptedPassword,
    lat: "",
    lng: "",
  }

  const { data } = await requestJson<{
    token?: string
    userInfo?: LoginUserInfo
  }>("/sys/mLogin", {
    method: "POST",
    body: params,
    withAuth: false,
    baseUrlOverride: cleanBaseUrl,
  })

  const token = data?.token || ""
  if (!token) {
    throw new Error("登录成功但未返回 token")
  }

  const userInfo = data?.userInfo || {}
  const tenantId = userInfo.relTenantIds != null ? String(userInfo.relTenantIds) : ""

  kvStorage.set(STORAGE_KEYS.account, account)
  if (getRememberPassword()) {
    kvStorage.set(STORAGE_KEYS.password, password)
  } else {
    kvStorage.set(STORAGE_KEYS.password, "")
  }
  kvStorage.set(STORAGE_KEYS.token, token)
  kvStorage.set(STORAGE_KEYS.tenantId, tenantId)
  kvStorage.set(STORAGE_KEYS.userInfo, JSON.stringify(userInfo))

  return { token, userInfo }
}

/**
 * 获取今日考勤状态
 */
export async function fetchTodayAttendance(): Promise<TodayAttendance> {
  const { data } = await requestJson<TodayAttendance>("/work/attendance/today", {
    method: "GET",
  })
  return data || {}
}

/**
 * 获取考勤 WiFi 规则列表（对齐原项目 attendance_manage_page.dart _parseWifiHotspots）
 */
export async function fetchWifiRules(): Promise<WifiRule[]> {
  const { data } = await requestJson<unknown>("/work/attendance/wifiRules", {
    method: "GET",
  })
  if (!data) return []

  if (Array.isArray(data)) {
    return data
      .map((item, idx) =>
        item && typeof item === "object"
          ? normalizeRuleItem(item as Record<string, unknown>, idx)
          : { id: `rule-${idx}`, name: String(item), wifiSsid: String(item), wifiBssid: "" }
      )
      .filter((x): x is WifiRule => Boolean(x))
  }

  if (typeof data !== "object") return []
  const map = data as Record<string, unknown>
  const results: WifiRule[] = []

  // 1. 对象数组字段
  for (const key of ["wifiList", "wifis", "hotspots", "allowedWifis", "wifiRules", "records"]) {
    const arr = map[key]
    if (!Array.isArray(arr)) continue
    arr.forEach((item, idx) => {
      if (item && typeof item === "object") {
        const normalized = normalizeRuleItem(item as Record<string, unknown>, results.length + idx)
        if (normalized) results.push(normalized)
      } else if (typeof item === "string" && item.trim()) {
        results.push({
          id: `rule-${results.length}`,
          name: item.trim(),
          wifiSsid: item.trim(),
          wifiBssid: "",
        })
      }
    })
  }
  if (results.length > 0) return results

  // 2. 平铺的 SSID / BSSID 列表字段
  const ssids: string[] = []
  for (const key of ["allowedSsids", "ssids", "wifiNames", "wifiSsids"]) {
    const arr = map[key]
    if (Array.isArray(arr)) {
      for (const s of arr) {
        const text = String(s ?? "").trim()
        if (text && !ssids.includes(text)) ssids.push(text)
      }
    }
  }

  const bssids: string[] = []
  for (const key of ["allowedBssids", "allowedBSSID", "bssids", "wifiBssids"]) {
    const arr = map[key]
    if (Array.isArray(arr)) {
      for (const b of arr) {
        const text = String(b ?? "").trim()
        if (text && !bssids.includes(text)) bssids.push(text)
      }
    }
  }

  const maxLen = Math.max(ssids.length, bssids.length)
  for (let i = 0; i < maxLen; i++) {
    const ssid = ssids[i] || ssids[0] || ""
    const bssid = bssids[i] || ""
    if (ssid || bssid) {
      results.push({
        id: `rule-flat-${i}`,
        name: ssid || bssid,
        wifiSsid: ssid,
        wifiBssid: bssid,
      })
    }
  }

  return results
}

/**
 * 从服务端拉取 WiFi 规则并一键去重合并保存到本地配置列表
 */
export async function syncWifiRulesToLocal(): Promise<{
  totalFetched: number
  addedCount: number
  profiles: WifiProfile[]
}> {
  const rules = await fetchWifiRules()
  const existing = getWifiProfiles()
  let addedCount = 0

  for (const r of rules) {
    const ssid = (r.wifiSsid || r.ssid || "").trim()
    const bssid = (r.wifiBssid || r.bssid || "").trim()
    if (!ssid && !bssid) continue

    const duplicated = existing.some(
      (p) =>
        (bssid && p.wifiBssid.toLowerCase() === bssid.toLowerCase()) ||
        (!bssid && ssid && p.wifiSsid === ssid)
    )
    if (duplicated) continue

    existing.push({
      id: "wifi-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
      name: (r.name || ssid || bssid).trim(),
      wifiSsid: ssid,
      wifiBssid: bssid,
    })
    addedCount++
  }

  saveWifiProfiles(existing)
  if (!getActiveWifiId() && existing.length > 0) {
    setActiveWifiProfile(existing[0])
  }

  return {
    totalFetched: rules.length,
    addedCount,
    profiles: existing,
  }
}

export interface WorkReportItem {
  id?: string
  workType?: string
  reportDate?: string
  createTime?: string
  reportUserName?: string
  workContent?: string
  todayWork?: string
  content?: string
  planContent?: string
  tomorrowPlan?: string
  remark?: string
  [key: string]: unknown
}

export interface WorkReportPageResult {
  records: WorkReportItem[]
  hasMore: boolean
}

/**
 * 查询自己的工作日报列表（分页）
 */
export async function fetchMyDailyReports(params: {
  searchStartDate: string
  searchEndDate: string
  pageNo?: number
  pageSize?: number
  onlyMine?: boolean
}): Promise<WorkReportPageResult> {
  const user = getUserInfo()
  const onlyMine = params.onlyMine !== false
  const reportUserName = onlyMine
    ? (user?.realname as string) || (user?.username as string) || ""
    : ""
  const pageNo = params.pageNo ?? 1
  const pageSize = params.pageSize ?? 10

  const { data } = await requestJson<
    | WorkReportItem[]
    | { records?: WorkReportItem[]; total?: number; pages?: number; current?: number }
  >("/work/oaWorkReport/list", {
    method: "GET",
    query: {
      _t: Date.now(),
      workType: "daily",
      searchStartDate: params.searchStartDate,
      searchEndDate: params.searchEndDate,
      reportUserName,
      pageNo,
      pageSize,
    },
  })

  if (Array.isArray(data)) {
    return { records: data, hasMore: data.length >= pageSize }
  }
  if (data && Array.isArray(data.records)) {
    const hasMore =
      typeof data.pages === "number" && typeof data.current === "number"
        ? data.current < data.pages
        : data.records.length >= pageSize
    return { records: data.records, hasMore }
  }
  return { records: [], hasMore: false }
}

export interface ProjectItem {
  id: string
  code?: string
  name: string
  payCompany_dictText?: string
  parentCodeTypeName?: string
  responsiblePersonName?: string
  lifecycleStage_dictText?: string
  createTime?: string
  [key: string]: unknown
}

export interface ProjectDetailRow {
  rowId: string
  projectId: string
  projectName: string
  workHours: string
}

/**
 * 获取当前用户的部门信息（优先从本地 userInfo 读取，缺失时请求 getCurrentUserDeparts）
 */
export async function resolveCurrentUserDept(): Promise<{ id: string; name: string }> {
  const user = getUserInfo()
  const rawDeptId = String(user?.departIds || "").split(",")[0].trim()
  const rawDeptName = String(user?.orgCodeTxt || "").trim()
  if (rawDeptId && rawDeptName) {
    return { id: rawDeptId, name: rawDeptName }
  }

  try {
    const { data } = await requestJson<{
      list?: Array<{ id?: string; departName?: string }>
    }>("/sys/user/getCurrentUserDeparts", { method: "GET" })
    const first = Array.isArray(data?.list) ? data.list[0] : undefined
    return {
      id: rawDeptId || String(first?.id || ""),
      name: rawDeptName || String(first?.departName || ""),
    }
  } catch {
    return { id: rawDeptId, name: rawDeptName }
  }
}

/**
 * 搜索项目列表（用于日报项目明细选择）
 */
export async function fetchProjectSelectList(params: {
  name?: string
  pageNo?: number
  pageSize?: number
}): Promise<{ records: ProjectItem[]; hasMore: boolean }> {
  const pageNo = params.pageNo ?? 1
  const pageSize = params.pageSize ?? 10
  const { data } = await requestJson<
    ProjectItem[] | { records?: ProjectItem[]; pages?: number; current?: number }
  >("/farmland/oaProjectInfo/selectList", {
    method: "GET",
    query: {
      _t: Date.now(),
      payCompany: "",
      name: (params.name || "").trim(),
      lifecycleStage_in: "PRESALE,INITIATING,APPROVED,CLOSED",
      column: "createTime",
      order: "desc",
      field:
        "id,,code,name,budgetAmount,payCompany_dictText,parentCodeTypeName,responsiblePersonName,createTime",
      pageNo,
      pageSize,
    },
  })

  if (Array.isArray(data)) {
    return { records: data, hasMore: data.length >= pageSize }
  }
  if (data && Array.isArray(data.records)) {
    const hasMore =
      typeof data.pages === "number" && typeof data.current === "number"
        ? data.current < data.pages
        : data.records.length >= pageSize
    return { records: data.records, hasMore }
  }
  return { records: [], hasMore: false }
}

function toHtmlParagraphs(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ""
  if (/^<\s*p[\s>]/i.test(trimmed)) return trimmed
  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${line}</p>`)
    .join("")
}

function buildReportNo(reportDate: string): string {
  const ymd = reportDate.replace(/-/g, "") || "20260101"
  const rand = String(Math.floor(100 + Math.random() * 900))
  return `RB${ymd}${rand}`
}

/**
 * 新增工作日报（对齐 OA Web 端 /work/oaWorkReport/add 接口格式）
 */
export async function addDailyReport(input: {
  reportDate: string
  workContent: string
  planContent?: string
  remark?: string
  projectDetails: Array<{ projectId: string; projectName: string; workHours: number }>
  reportDeptId?: string
  reportDeptName?: string
}): Promise<unknown> {
  const user = getUserInfo()
  const reportUserName =
    (user?.realname as string) || (user?.username as string) || ""
  const reportUserId = String(user?.id || "")
  const dept =
    input.reportDeptId && input.reportDeptName
      ? { id: input.reportDeptId, name: input.reportDeptName }
      : await resolveCurrentUserDept()

  const totalHours = Number(
    input.projectDetails
      .reduce((sum, item) => sum + (Number.isFinite(item.workHours) ? item.workHours : 0), 0)
      .toFixed(2)
  )

  const reportDate = input.reportDate.trim()
  const payload: Record<string, unknown> = {
    id: "",
    reportNo: buildReportNo(reportDate),
    reportDate,
    weather_dictText: "",
    reportUserName,
    reportDeptName: dept.name,
    reportUserId,
    reportDeptId: dept.id,
    workContent: toHtmlParagraphs(input.workContent),
    workHours: totalHours,
    workType: "daily",
    projectHoursDetail: JSON.stringify(input.projectDetails),
    tomorrowPlan: (input.planContent || "").trim(),
    needAssist: "",
    images: "",
    attachments: "",
    remark: (input.remark || "").trim(),
    confirmStatus: "0",
  }

  const { raw } = await requestJson("/work/oaWorkReport/add", {
    method: "POST",
    body: payload,
  })
  return raw
}

/**
 * 提交考勤打卡（上班 / 下班）
 */
export async function submitAttendancePunch(
  draft: PunchDraft
): Promise<{ path: string; payload: Record<string, unknown>; response: unknown }> {
  const path =
    draft.punchType === "clockIn"
      ? "/work/attendance/clockIn"
      : "/work/attendance/clockOut"

  const payload: Record<string, unknown> = {
    source: draft.source.trim() || "mobile",
  }

  if (draft.fieldMode) {
    payload.fieldMode = true
    if (draft.lat.trim()) payload.lat = draft.lat.trim()
    if (draft.lng.trim()) payload.lng = draft.lng.trim()
    if (draft.address.trim()) payload.address = draft.address.trim()
    if (draft.photoUrl.trim()) payload.photoUrl = draft.photoUrl.trim()
    if (draft.remark.trim()) payload.remark = draft.remark.trim()
  } else {
    if (draft.wifiSsid.trim()) payload.wifiSsid = draft.wifiSsid.trim()
    if (draft.wifiBssid.trim()) payload.wifiBssid = draft.wifiBssid.trim()
    if (draft.photoUrl.trim()) payload.photoUrl = draft.photoUrl.trim()
    if (draft.remark.trim()) payload.remark = draft.remark.trim()
  }

  if (draft.isUpdate) payload.update = true
  if (draft.punchType === "clockIn" && draft.late) payload.late = true
  if (draft.punchType === "clockOut" && draft.earlyLeave) payload.earlyLeave = true

  const { raw } = await requestJson(path, {
    method: "POST",
    body: payload,
  })

  return { path, payload, response: raw }
}

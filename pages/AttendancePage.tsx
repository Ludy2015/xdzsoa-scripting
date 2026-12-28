import {
  Button,
  HStack,
  List,
  NavigationStack,
  Picker,
  Section,
  Spacer,
  Text,
  TextField,
  Toggle,
  VStack,
  useEffect,
  useState,
} from "scripting"
import {
  AuthExpiredError,
  PunchDraft,
  TodayAttendance,
  WifiProfile,
  clearAuth,
  fetchTodayAttendance,
  getActiveWifiId,
  getPunchDraft,
  getUserInfo,
  getWifiProfiles,
  savePunchDraft,
  setActiveWifiProfile,
  submitAttendancePunch,
} from "../services/api"
import { sendLocalNotification, showAlert, showConfirm } from "../utils/feedback"
import { WifiConfigPage } from "./WifiConfigPage"

interface AttendancePageProps {
  onLogout: () => void
}

export function AttendancePage({ onLogout }: AttendancePageProps) {
  const userInfo = getUserInfo()
  const displayName =
    (userInfo?.realname as string) || (userInfo?.username as string) || "已登录用户"

  const [showWifiConfig, setShowWifiConfig] = useState<boolean>(false)
  const [draft, setDraft] = useState<PunchDraft>(getPunchDraft())
  const [wifiProfiles, setWifiProfiles] = useState<WifiProfile[]>(getWifiProfiles())
  const [activeWifiId, setActiveWifiIdState] = useState<string>(getActiveWifiId())

  const [today, setToday] = useState<TodayAttendance | null>(null)
  const [loadingToday, setLoadingToday] = useState<boolean>(false)
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [resultDetail, setResultDetail] = useState<string>("")

  const syncWifiState = () => {
    setWifiProfiles(getWifiProfiles())
    setActiveWifiIdState(getActiveWifiId())
    setDraft(getPunchDraft())
  }

  const updateDraft = (patch: Partial<PunchDraft>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch }
      savePunchDraft(next)
      return next
    })
  }

  const loadToday = async (silent = false) => {
    if (loadingToday) return
    setLoadingToday(true)
    try {
      const data = await fetchTodayAttendance()
      setToday(data)
      if (data.nextAction === "clockIn" || data.nextAction === "clockOut") {
        updateDraft({ punchType: data.nextAction })
      }
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        await showAlert("登录过期", err.message)
        onLogout()
        return
      }
      if (!silent) {
        await showAlert("刷新失败", err instanceof Error ? err.message : String(err))
      }
    } finally {
      setLoadingToday(false)
    }
  }

  useEffect(() => {
    loadToday(true)
  }, [])

  const handleSelectWifiProfile = (profileId: string) => {
    const found = wifiProfiles.find((p) => p.id === profileId) || null
    setActiveWifiProfile(found)
    syncWifiState()
  }

  const handlePunch = async () => {
    if (submitting) return
    setSubmitting(true)
    setResultDetail("")
    const actionName = draft.punchType === "clockIn" ? "上班打卡" : "下班打卡"
    const modeLabel = draft.fieldMode ? "外勤模式" : `WiFi (${draft.wifiSsid || "未填"})`

    try {
      const res = await submitAttendancePunch(draft)
      const nowTime = new Date().toLocaleTimeString()
      const msg = `${actionName}成功！\n方式：${modeLabel}\n时间：${nowTime}`
      setResultDetail(
        `接口: ${res.path}\n请求参数:\n${JSON.stringify(res.payload, null, 2)}\n返回结果:\n${JSON.stringify(res.response, null, 2)}`
      )
      await sendLocalNotification(`${actionName}成功`, `${modeLabel} · ${nowTime}`)
      await showAlert("打卡成功", msg)
      loadToday(true)
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        await showAlert("登录过期", err.message)
        onLogout()
        return
      }
      const errMsg = err instanceof Error ? err.message : String(err)
      await showAlert("打卡失败", errMsg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleLogout = async () => {
    const ok = await showConfirm("退出登录", "确定要退出当前账号吗？", "退出")
    if (!ok) return
    clearAuth()
    onLogout()
  }

  if (showWifiConfig) {
    return (
      <WifiConfigPage
        onBack={() => {
          syncWifiState()
          setShowWifiConfig(false)
        }}
        onAuthExpired={onLogout}
      />
    )
  }

  return (
    <NavigationStack>
      <List navigationTitle="考勤打卡">
        <Section header={<Text>当前账号与今日状态</Text>}>
          <HStack>
            <Text>当前用户</Text>
            <Spacer />
            <Text foregroundStyle="secondary">{displayName}</Text>
          </HStack>
          {today ? (
            <VStack alignment="leading" spacing={4}>
              <Text font="subheadline">
                考勤组：{today.attendanceGroup || "-"}
              </Text>
              <Text font="subheadline">
                上班卡：{today.clockInDone ? today.clockInTime || "已打" : "未打卡"}
              </Text>
              <Text font="subheadline">
                下班卡：{today.clockOutDone ? today.clockOutTime || "已打" : "未打卡"}
              </Text>
              <Text font="subheadline" foregroundStyle="secondary">
                服务端建议：{today.nextActionLabel || today.nextAction || "-"}
              </Text>
            </VStack>
          ) : null}
          <Button
            title={loadingToday ? "刷新中..." : "刷新今日状态"}
            action={() => loadToday(false)}
          />
        </Section>

        <Section header={<Text>打卡参数设置</Text>}>
          <Picker
            title="打卡类型"
            value={draft.punchType}
            onChanged={(val: string) =>
              updateDraft({
                punchType: val === "clockOut" ? "clockOut" : "clockIn",
              })
            }
          >
            <Text tag="clockIn">上班打卡 (clockIn)</Text>
            <Text tag="clockOut">下班打卡 (clockOut)</Text>
          </Picker>

          <Toggle
            title="外勤模式 (fieldMode)"
            value={draft.fieldMode}
            onChanged={(val: boolean) => updateDraft({ fieldMode: val })}
          />

          <TextField
            title="source"
            value={draft.source}
            onChanged={(val: string) => updateDraft({ source: val })}
          />
        </Section>

        {!draft.fieldMode ? (
          <Section header={<Text>WiFi 参数</Text>}>
            {wifiProfiles.length > 0 ? (
              <Picker
                title="快速切换 WiFi"
                value={activeWifiId}
                onChanged={handleSelectWifiProfile}
              >
                {wifiProfiles.map((p) => (
                  <Text key={p.id} tag={p.id}>
                    {p.name} ({p.wifiSsid || p.wifiBssid})
                  </Text>
                ))}
              </Picker>
            ) : null}
            <TextField
              title="wifiSsid"
              value={draft.wifiSsid}
              onChanged={(val: string) => updateDraft({ wifiSsid: val })}
            />
            <TextField
              title="wifiBssid"
              value={draft.wifiBssid}
              onChanged={(val: string) => updateDraft({ wifiBssid: val })}
            />
            <Button
              title="管理 WiFi 配置（新增 / 编辑 / 删除）"
              action={() => setShowWifiConfig(true)}
            />
          </Section>
        ) : (
          <Section header={<Text>外勤定位参数</Text>}>
            <TextField
              title="lat"
              value={draft.lat}
              onChanged={(val: string) => updateDraft({ lat: val })}
            />
            <TextField
              title="lng"
              value={draft.lng}
              onChanged={(val: string) => updateDraft({ lng: val })}
            />
            <TextField
              title="address"
              value={draft.address}
              onChanged={(val: string) => updateDraft({ address: val })}
            />
          </Section>
        )}

        <Section header={<Text>附加参数（可选）</Text>}>
          <TextField
            title="photoUrl"
            value={draft.photoUrl}
            onChanged={(val: string) => updateDraft({ photoUrl: val })}
          />
          <TextField
            title="remark"
            value={draft.remark}
            onChanged={(val: string) => updateDraft({ remark: val })}
          />
          <Toggle
            title="更新打卡 (update)"
            value={draft.isUpdate}
            onChanged={(val: boolean) => updateDraft({ isUpdate: val })}
          />
          {draft.punchType === "clockIn" ? (
            <Toggle
              title="迟到标记 (late)"
              value={draft.late}
              onChanged={(val: boolean) => updateDraft({ late: val })}
            />
          ) : (
            <Toggle
              title="早退标记 (earlyLeave)"
              value={draft.earlyLeave}
              onChanged={(val: boolean) => updateDraft({ earlyLeave: val })}
            />
          )}
        </Section>

        <Section>
          <Button
            title={
              submitting
                ? "提交中..."
                : draft.punchType === "clockIn"
                  ? "立即上班打卡"
                  : "立即下班打卡"
            }
            action={handlePunch}
          />
        </Section>

        {resultDetail ? (
          <Section header={<Text>最近一次请求详情</Text>}>
            <Text font="caption" foregroundStyle="secondary">
              {resultDetail}
            </Text>
          </Section>
        ) : null}

        <Section>
          <Button
            title="退出登录"
            foregroundStyle="red"
            action={handleLogout}
          />
        </Section>
      </List>
    </NavigationStack>
  )
}

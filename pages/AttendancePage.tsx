import {
  Button,
  Form,
  HStack,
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
  WifiRule,
  clearAuth,
  fetchTodayAttendance,
  fetchWifiRules,
  getPunchDraft,
  getUserInfo,
  savePunchDraft,
  submitAttendancePunch,
} from "../services/api"

interface AttendancePageProps {
  onLogout: () => void
}

export function AttendancePage({ onLogout }: AttendancePageProps) {
  const userInfo = getUserInfo()
  const displayName =
    (userInfo?.realname as string) || (userInfo?.username as string) || "已登录用户"

  const [draft, setDraft] = useState<PunchDraft>(getPunchDraft())
  const [today, setToday] = useState<TodayAttendance | null>(null)
  const [loadingToday, setLoadingToday] = useState<boolean>(false)
  const [wifiRules, setWifiRules] = useState<WifiRule[]>([])
  const [loadingWifi, setLoadingWifi] = useState<boolean>(false)
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [statusText, setStatusText] = useState<string>("")
  const [resultDetail, setResultDetail] = useState<string>("")
  const [isError, setIsError] = useState<boolean>(false)

  const updateDraft = (patch: Partial<PunchDraft>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch }
      savePunchDraft(next)
      return next
    })
  }

  const loadToday = async () => {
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
        onLogout()
        return
      }
      setIsError(true)
      setStatusText(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingToday(false)
    }
  }

  const loadWifiRules = async () => {
    if (loadingWifi) return
    setLoadingWifi(true)
    try {
      const list = await fetchWifiRules()
      setWifiRules(list)
      if (list.length === 0) {
        setIsError(false)
        setStatusText("未查询到公司 WiFi 规则")
      }
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        onLogout()
        return
      }
      setIsError(true)
      setStatusText(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingWifi(false)
    }
  }

  useEffect(() => {
    loadToday()
  }, [])

  const handlePunch = async () => {
    if (submitting) return
    setSubmitting(true)
    setIsError(false)
    setStatusText("")
    setResultDetail("")
    try {
      const res = await submitAttendancePunch(draft)
      setIsError(false)
      setStatusText(
        `打卡成功（${draft.punchType === "clockIn" ? "上班打卡" : "下班打卡"}）`
      )
      setResultDetail(
        `接口: ${res.path}\n请求参数:\n${JSON.stringify(res.payload, null, 2)}\n返回结果:\n${JSON.stringify(res.response, null, 2)}`
      )
      loadToday()
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        onLogout()
        return
      }
      setIsError(true)
      setStatusText(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleLogout = () => {
    clearAuth()
    onLogout()
  }

  return (
    <NavigationStack>
      <Form navigationTitle="考勤打卡" navigationBarTitleDisplayMode="inline">
        <Section header={<Text>当前账号与今日状态</Text>}>
          <HStack>
            <Text>当前用户</Text>
            <Spacer />
            <Text foregroundStyle="secondaryLabel">{displayName}</Text>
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
              <Text font="subheadline" foregroundStyle="secondaryLabel">
                服务端建议：{today.nextActionLabel || today.nextAction || "-"}
              </Text>
            </VStack>
          ) : null}
          <Button
            title={loadingToday ? "刷新中..." : "刷新今日状态"}
            action={loadToday}
            disabled={loadingToday}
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
            prompt="mobile"
            value={draft.source}
            onChanged={(val: string) => updateDraft({ source: val })}
          />
        </Section>

        {!draft.fieldMode ? (
          <Section header={<Text>WiFi 参数</Text>}>
            <TextField
              title="wifiSsid"
              prompt="输入 WiFi 名称 (SSID)"
              value={draft.wifiSsid}
              onChanged={(val: string) => updateDraft({ wifiSsid: val })}
            />
            <TextField
              title="wifiBssid"
              prompt="输入路由 MAC (BSSID)"
              value={draft.wifiBssid}
              onChanged={(val: string) => updateDraft({ wifiBssid: val })}
            />
            <Button
              title={loadingWifi ? "获取中..." : "获取公司 WiFi 规则"}
              action={loadWifiRules}
              disabled={loadingWifi}
            />
            {wifiRules.map((rule, idx) => {
              const ssid = rule.wifiSsid || rule.ssid || ""
              const bssid = rule.wifiBssid || rule.bssid || ""
              const label = rule.name ? `${rule.name} (${ssid})` : `${ssid} / ${bssid}`
              return (
                <Button
                  key={rule.id || String(idx)}
                  title={`填入: ${label}`}
                  action={() =>
                    updateDraft({
                      wifiSsid: ssid,
                      wifiBssid: bssid,
                    })
                  }
                />
              )
            })}
          </Section>
        ) : (
          <Section header={<Text>外勤定位参数</Text>}>
            <TextField
              title="lat"
              prompt="纬度，例如 29.781640"
              value={draft.lat}
              onChanged={(val: string) => updateDraft({ lat: val })}
            />
            <TextField
              title="lng"
              prompt="经度，例如 106.275729"
              value={draft.lng}
              onChanged={(val: string) => updateDraft({ lng: val })}
            />
            <TextField
              title="address"
              prompt="打卡地址描述"
              value={draft.address}
              onChanged={(val: string) => updateDraft({ address: val })}
            />
          </Section>
        )}

        <Section header={<Text>附加参数（可选）</Text>}>
          <TextField
            title="photoUrl"
            prompt="照片 URL / 文件名"
            value={draft.photoUrl}
            onChanged={(val: string) => updateDraft({ photoUrl: val })}
          />
          <TextField
            title="remark"
            prompt="备注说明"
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
            disabled={submitting}
          />
        </Section>

        {statusText ? (
          <Section header={<Text>执行结果</Text>}>
            <Text foregroundStyle={isError ? "systemRed" : "systemGreen"}>
              {statusText}
            </Text>
            {resultDetail ? (
              <Text font="caption" foregroundStyle="secondaryLabel">
                {resultDetail}
              </Text>
            ) : null}
          </Section>
        ) : null}

        <Section>
          <Button
            title="退出登录"
            role="destructive"
            action={handleLogout}
          />
        </Section>
      </Form>
    </NavigationStack>
  )
}

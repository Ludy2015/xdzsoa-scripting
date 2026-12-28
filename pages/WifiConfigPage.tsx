import {
  Button,
  HStack,
  List,
  Section,
  Spacer,
  Text,
  TextField,
  VStack,
  useState,
} from "scripting"
import {
  AuthExpiredError,
  WifiProfile,
  WifiRule,
  deleteWifiProfile,
  fetchWifiRules,
  getActiveWifiId,
  getWifiProfiles,
  setActiveWifiProfile,
  syncWifiRulesToLocal,
  upsertWifiProfile,
} from "../services/api"
import { showAlert, showConfirm } from "../utils/feedback"

interface WifiConfigPageProps {
  onChanged?: () => void
  onAuthExpired: () => void
}

export function WifiConfigPage({ onChanged, onAuthExpired }: WifiConfigPageProps) {
  const [profiles, setProfiles] = useState<WifiProfile[]>(getWifiProfiles())
  const [activeId, setActiveId] = useState<string>(getActiveWifiId())

  const [editingId, setEditingId] = useState<string>("")
  const [name, setName] = useState<string>("")
  const [ssid, setSsid] = useState<string>("")
  const [bssid, setBssid] = useState<string>("")

  const [remoteRules, setRemoteRules] = useState<WifiRule[]>([])
  const [loadingRules, setLoadingRules] = useState<boolean>(false)
  const [syncing, setSyncing] = useState<boolean>(false)

  const refreshState = () => {
    setProfiles(getWifiProfiles())
    setActiveId(getActiveWifiId())
    onChanged?.()
  }

  const resetForm = () => {
    setEditingId("")
    setName("")
    setSsid("")
    setBssid("")
  }

  const handleSave = async () => {
    if (!ssid.trim() && !bssid.trim()) {
      await showAlert("提示", "请至少填写 wifiSsid 或 wifiBssid")
      return
    }
    const isEdit = Boolean(editingId)
    upsertWifiProfile({
      id: editingId || undefined,
      name,
      wifiSsid: ssid,
      wifiBssid: bssid,
    })
    refreshState()
    resetForm()
    await showAlert("成功", isEdit ? "WiFi 配置已更新" : "已添加新的 WiFi 配置")
  }

  const handleSelect = async (item: WifiProfile) => {
    setActiveWifiProfile(item)
    refreshState()
    await showAlert("已切换", `当前打卡 WiFi：${item.name}`)
  }

  const handleEdit = (item: WifiProfile) => {
    setEditingId(item.id)
    setName(item.name)
    setSsid(item.wifiSsid)
    setBssid(item.wifiBssid)
  }

  const handleDelete = async (item: WifiProfile) => {
    const ok = await showConfirm("删除配置", `确定删除「${item.name}」吗？`, "删除")
    if (!ok) return
    deleteWifiProfile(item.id)
    if (editingId === item.id) {
      resetForm()
    }
    refreshState()
    await showAlert("已删除", `已删除「${item.name}」`)
  }

  const handleLoadRules = async () => {
    if (loadingRules) return
    setLoadingRules(true)
    try {
      const list = await fetchWifiRules()
      setRemoteRules(list)
      if (list.length === 0) {
        await showAlert("提示", "服务端暂未返回可用 WiFi 规则")
      }
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        onAuthExpired()
        return
      }
      await showAlert("获取失败", err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingRules(false)
    }
  }

  const handleSyncToLocal = async () => {
    if (syncing) return
    setSyncing(true)
    try {
      const res = await syncWifiRulesToLocal()
      refreshState()
      if (res.totalFetched === 0) {
        await showAlert("提示", "服务端暂未返回可用 WiFi 规则")
      } else {
        await showAlert(
          "同步完成",
          `共拉取 ${res.totalFetched} 条规则，新增保存 ${res.addedCount} 条到本地配置`
        )
      }
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        onAuthExpired()
        return
      }
      await showAlert("同步失败", err instanceof Error ? err.message : String(err))
    } finally {
      setSyncing(false)
    }
  }

  const handleImportRule = async (rule: WifiRule) => {
    const rSsid = rule.wifiSsid || rule.ssid || ""
    const rBssid = rule.wifiBssid || rule.bssid || ""
    const rName = rule.name || rSsid || "公司 WiFi"
    const created = upsertWifiProfile({
      name: rName,
      wifiSsid: rSsid,
      wifiBssid: rBssid,
    })
    setActiveWifiProfile(created)
    refreshState()
    await showAlert("导入成功", `已保存并切换为「${created.name}」`)
  }

  return (
    <List navigationTitle="WiFi 配置管理">
      <Section header={<Text>{editingId ? "编辑 WiFi 配置" : "新增 WiFi 配置"}</Text>}>
        <TextField title="配置名称" value={name} onChanged={setName} />
        <TextField title="wifiSsid" value={ssid} onChanged={setSsid} />
        <TextField title="wifiBssid" value={bssid} onChanged={setBssid} />
        <HStack>
          <Spacer />
          <Button
            title={editingId ? "保存修改" : "新增配置"}
            action={handleSave}
          />
          <Spacer />
        </HStack>
        {editingId ? (
          <HStack>
            <Spacer />
            <Button title="取消编辑" foregroundStyle="secondary" action={resetForm} />
            <Spacer />
          </HStack>
        ) : null}
      </Section>

      <Section header={<Text>已保存的 WiFi 配置（点击切换）</Text>}>
        {profiles.length === 0 ? (
          <Text foregroundStyle="secondary">暂无已保存配置，请新增或从服务端导入</Text>
        ) : (
          profiles.map((item) => {
            const isCurrent = item.id === activeId
            return (
              <VStack key={item.id} alignment="leading" spacing={6}>
                <HStack>
                  <Text bold>{item.name}</Text>
                  <Spacer />
                  <Text foregroundStyle={isCurrent ? "green" : "secondary"}>
                    {isCurrent ? "当前使用" : "备用"}
                  </Text>
                </HStack>
                <Text font="caption" foregroundStyle="secondary">
                  SSID: {item.wifiSsid || "-"} | BSSID: {item.wifiBssid || "-"}
                </Text>
                <HStack spacing={16}>
                  {!isCurrent ? (
                    <Button title="设为当前" action={() => handleSelect(item)} />
                  ) : null}
                  <Button title="编辑" action={() => handleEdit(item)} />
                  <Button
                    title="删除"
                    foregroundStyle="red"
                    action={() => handleDelete(item)}
                  />
                </HStack>
              </VStack>
            )
          })
        )}
      </Section>

      <Section header={<Text>服务端公司 WiFi 规则</Text>}>
        <HStack>
          <Spacer />
          <Button
            title={syncing ? "同步中..." : "从接口一键同步到本地配置"}
            action={handleSyncToLocal}
          />
          <Spacer />
        </HStack>
        <HStack>
          <Spacer />
          <Button
            title={loadingRules ? "获取中..." : "仅查看服务端规则列表"}
            action={handleLoadRules}
          />
          <Spacer />
        </HStack>
        {remoteRules.map((rule, idx) => {
          const rSsid = rule.wifiSsid || rule.ssid || ""
          const rBssid = rule.wifiBssid || rule.bssid || ""
          const label = rule.name ? `${rule.name} (${rSsid})` : `${rSsid} / ${rBssid}`
          return (
            <Button
              key={rule.id || String(idx)}
              title={`导入并启用: ${label}`}
              action={() => handleImportRule(rule)}
            />
          )
        })}
      </Section>
    </List>
  )
}

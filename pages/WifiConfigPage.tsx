import {
  Button,
  HStack,
  Image,
  List,
  NavigationLink,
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
  deleteWifiProfile,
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

function WifiEditPage({
  initial,
  onSaved,
}: {
  initial?: WifiProfile
  onSaved: () => void
}) {
  const isEdit = Boolean(initial)
  const [name, setName] = useState<string>(initial?.name || "")
  const [ssid, setSsid] = useState<string>(initial?.wifiSsid || "")
  const [bssid, setBssid] = useState<string>(initial?.wifiBssid || "")

  const handleSave = async () => {
    if (!ssid.trim() && !bssid.trim()) {
      await showAlert("提示", "请至少填写 wifiSsid 或 wifiBssid")
      return
    }
    upsertWifiProfile({
      id: initial?.id,
      name,
      wifiSsid: ssid,
      wifiBssid: bssid,
    })
    onSaved()
    await showAlert(
      "成功",
      isEdit ? "WiFi 配置已更新，可点击左上角返回" : "已添加新的 WiFi 配置，可点击左上角返回"
    )
    if (!isEdit) {
      setName("")
      setSsid("")
      setBssid("")
    }
  }

  return (
    <List navigationTitle={isEdit ? "编辑 WiFi 配置" : "新增 WiFi 配置"}>
      <Section header={<Text>配置信息</Text>}>
        <TextField title="配置名称" value={name} onChanged={setName} />
        <TextField title="wifiSsid" value={ssid} onChanged={setSsid} />
        <TextField title="wifiBssid" value={bssid} onChanged={setBssid} />
      </Section>

      <Section>
        <HStack>
          <Spacer />
          <Button
            title={isEdit ? "保存修改" : "保存配置"}
            action={handleSave}
          />
          <Spacer />
        </HStack>
      </Section>
    </List>
  )
}

export function WifiConfigPage({ onChanged, onAuthExpired }: WifiConfigPageProps) {
  const [profiles, setProfiles] = useState<WifiProfile[]>(getWifiProfiles())
  const [activeId, setActiveId] = useState<string>(getActiveWifiId())
  const [syncing, setSyncing] = useState<boolean>(false)

  const refreshState = () => {
    setProfiles(getWifiProfiles())
    setActiveId(getActiveWifiId())
    onChanged?.()
  }

  const handleSelect = async (item: WifiProfile) => {
    setActiveWifiProfile(item)
    refreshState()
    await showAlert("已切换", `当前打卡 WiFi：${item.name}`)
  }

  const handleDelete = async (item: WifiProfile) => {
    const ok = await showConfirm("删除配置", `确定删除「${item.name}」吗？`, "删除")
    if (!ok) return
    deleteWifiProfile(item.id)
    refreshState()
    await showAlert("已删除", `已删除「${item.name}」`)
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
          `共拉取 ${res.totalFetched} 条规则，新增保存 ${res.addedCount} 条`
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

  return (
    <List navigationTitle="WiFi 配置管理">
      <Section header={<Text>已保存配置</Text>}>
        {profiles.length === 0 ? (
          <HStack padding={{ vertical: 20 }}>
            <Spacer />
            <VStack alignment="center" spacing={6}>
              <Image systemName="wifi.slash" font="title2" foregroundStyle="secondary" />
              <Text font="subheadline" foregroundStyle="secondary">
                暂无 WiFi 配置，可在下方新增或同步
              </Text>
            </VStack>
            <Spacer />
          </HStack>
        ) : (
          profiles.map((item) => {
            const isCurrent = item.id === activeId
            return (
              <VStack key={item.id} alignment="leading" spacing={6} padding={{ vertical: 2 }}>
                <HStack spacing={8}>
                  <Image
                    systemName={isCurrent ? "wifi" : "wifi"}
                    foregroundStyle={isCurrent ? "blue" : "secondary"}
                  />
                  <VStack alignment="leading" spacing={2}>
                    <Text font="subheadline" bold>
                      {item.name}
                    </Text>
                    <Text font="caption" foregroundStyle="secondary">
                      SSID: {item.wifiSsid || "-"}
                    </Text>
                    <Text font="caption" foregroundStyle="secondary">
                      BSSID: {item.wifiBssid || "-"}
                    </Text>
                  </VStack>
                  <Spacer />
                  {isCurrent ? (
                    <Image
                      systemName="checkmark.circle.fill"
                      foregroundStyle="blue"
                    />
                  ) : null}
                </HStack>

                <HStack spacing={20}>
                  {!isCurrent ? (
                    <Button title="设为当前" action={() => handleSelect(item)} />
                  ) : null}
                  <NavigationLink
                    destination={<WifiEditPage initial={item} onSaved={refreshState} />}
                  >
                    <Text foregroundStyle="blue">编辑</Text>
                  </NavigationLink>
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

      <Section>
        <NavigationLink
          destination={<WifiEditPage onSaved={refreshState} />}
        >
          <HStack>
            <Spacer />
            <Text foregroundStyle="blue">新增 WiFi 配置</Text>
            <Spacer />
          </HStack>
        </NavigationLink>
        <HStack>
          <Spacer />
          <Button
            title={syncing ? "同步中..." : "从接口一键同步"}
            action={handleSyncToLocal}
          />
          <Spacer />
        </HStack>
      </Section>
    </List>
  )
}

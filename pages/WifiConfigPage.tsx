import {
  Button,
  Divider,
  HStack,
  Image,
  List,
  Navigation,
  NavigationStack,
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
import { showActionSheet, showAlert, showConfirm } from "../utils/feedback"

interface WifiConfigPageProps {
  onChanged?: () => void
  onAuthExpired: () => void
}

function WifiEditModal({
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

  const dismiss =
    typeof (Navigation as unknown as { useDismiss?: () => () => void }).useDismiss === "function"
      ? (Navigation as unknown as { useDismiss: () => () => void }).useDismiss()
      : null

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
    if (dismiss) {
      dismiss()
    } else {
      await showAlert(
        "成功",
        isEdit ? "WiFi 配置已更新" : "已添加新的 WiFi 配置"
      )
    }
  }

  return (
    <NavigationStack tint="systemBlue">
      <List
        tint="systemBlue"
        navigationTitle={isEdit ? "编辑 WiFi 配置" : "新增 WiFi 配置"}
        toolbar={
          dismiss
            ? {
                topBarLeading: [
                  <Button key="cancel" title="取消" action={dismiss} />,
                ],
              }
            : undefined
        }
      >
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
    </NavigationStack>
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

  const openEditModal = async (initial?: WifiProfile) => {
    await Navigation.present({
      element: <WifiEditModal initial={initial} onSaved={refreshState} />,
    })
    refreshState()
  }

  const handleCardTap = async (item: WifiProfile) => {
    const isCurrent = item.id === activeId
    const actions: Array<{ label: string; destructive?: boolean }> = []
    const actionKeys: Array<"select" | "edit" | "delete"> = []

    if (!isCurrent) {
      actions.push({ label: "设为当前使用" })
      actionKeys.push("select")
    }
    actions.push({ label: "编辑配置" })
    actionKeys.push("edit")
    actions.push({ label: "删除配置", destructive: true })
    actionKeys.push("delete")

    const index = await showActionSheet({
      title: item.name,
      message: `SSID: ${item.wifiSsid || "-"}  |  BSSID: ${item.wifiBssid || "-"}`,
      actions,
    })

    if (index == null || index < 0 || index >= actionKeys.length) return
    const picked = actionKeys[index]

    if (picked === "select") {
      setActiveWifiProfile(item)
      refreshState()
      await showAlert("已切换", `当前打卡 WiFi：${item.name}`)
    } else if (picked === "edit") {
      await openEditModal(item)
    } else if (picked === "delete") {
      const ok = await showConfirm("删除配置", `确定删除「${item.name}」吗？`, "删除")
      if (!ok) return
      deleteWifiProfile(item.id)
      refreshState()
      await showAlert("已删除", `已删除「${item.name}」`)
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
    <List tint="systemBlue" navigationTitle="WiFi 配置管理">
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
              <Button key={item.id} action={() => handleCardTap(item)}>
                <HStack spacing={12} padding={{ vertical: 4 }}>
                  <Image
                    systemName="wifi"
                    font="title3"
                    foregroundStyle={isCurrent ? "systemBlue" : "label"}
                  />
                  <VStack alignment="leading" spacing={3}>
                    <HStack spacing={6}>
                      <Text
                        font="headline"
                        foregroundStyle={isCurrent ? "systemBlue" : "label"}
                      >
                        {item.name}
                      </Text>
                      {isCurrent ? (
                        <Text font="caption" foregroundStyle="systemBlue">
                          当前使用
                        </Text>
                      ) : null}
                    </HStack>
                    <Text
                      font="caption"
                      foregroundStyle={isCurrent ? "systemBlue" : "label"}
                    >
                      SSID: {item.wifiSsid || "-"}
                    </Text>
                    <Text
                      font="caption"
                      foregroundStyle={isCurrent ? "systemBlue" : "label"}
                    >
                      BSSID: {item.wifiBssid || "-"}
                    </Text>
                  </VStack>
                  <Spacer />
                  {isCurrent ? (
                    <Image
                      systemName="checkmark.circle.fill"
                      foregroundStyle="systemBlue"
                    />
                  ) : (
                    <Image
                      systemName="ellipsis.circle"
                      foregroundStyle="label"
                    />
                  )}
                </HStack>
              </Button>
            )
          })
        )}
      </Section>

      <Section>
        <VStack spacing={0}>
          <Button action={() => openEditModal()}>
            <HStack padding={{ vertical: 10 }}>
              <Spacer />
              <Text foregroundStyle="systemBlue">新增 WiFi 配置</Text>
              <Spacer />
            </HStack>
          </Button>
          <Divider />
          <Button action={handleSyncToLocal}>
            <HStack padding={{ vertical: 10 }}>
              <Spacer />
              <Text foregroundStyle="systemBlue">
                {syncing ? "同步中..." : "从接口一键同步"}
              </Text>
              <Spacer />
            </HStack>
          </Button>
        </VStack>
      </Section>
    </List>
  )
}

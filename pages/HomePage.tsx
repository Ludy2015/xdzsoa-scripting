import {
  Button,
  HStack,
  List,
  NavigationStack,
  Section,
  Spacer,
  Text,
  VStack,
  useState,
} from "scripting"
import { clearAuth, getUserInfo } from "../services/api"
import { showConfirm } from "../utils/feedback"
import { AttendancePage } from "./AttendancePage"
import { DailyReportPage } from "./DailyReportPage"

interface HomePageProps {
  onLogout: () => void
}

type ActiveTab = "home" | "attendance" | "dailyReport"

export function HomePage({ onLogout }: HomePageProps) {
  const [tab, setTab] = useState<ActiveTab>("home")
  const userInfo = getUserInfo()
  const displayName =
    (userInfo?.realname as string) || (userInfo?.username as string) || "已登录用户"
  const username = (userInfo?.username as string) || ""

  const handleLogout = async () => {
    const ok = await showConfirm("退出登录", "确定要退出当前账号吗？", "退出")
    if (!ok) return
    clearAuth()
    onLogout()
  }

  if (tab === "attendance") {
    return (
      <AttendancePage
        onBack={() => setTab("home")}
        onLogout={onLogout}
      />
    )
  }

  if (tab === "dailyReport") {
    return (
      <DailyReportPage
        onBack={() => setTab("home")}
        onAuthExpired={onLogout}
      />
    )
  }

  return (
    <NavigationStack>
      <List navigationTitle="工作台">
        <Section header={<Text>当前账号</Text>}>
          <VStack alignment="leading" spacing={4}>
            <HStack>
              <Text bold>{displayName}</Text>
              <Spacer />
              <Text foregroundStyle="secondary">{username}</Text>
            </HStack>
          </VStack>
        </Section>

        <Section header={<Text>常用功能</Text>}>
          <Button
            title="考勤打卡"
            action={() => setTab("attendance")}
          />
          <Button
            title="工作日报"
            action={() => setTab("dailyReport")}
          />
        </Section>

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

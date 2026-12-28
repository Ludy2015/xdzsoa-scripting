import {
  Button,
  HStack,
  List,
  NavigationLink,
  NavigationStack,
  Section,
  Spacer,
  Text,
  VStack,
} from "scripting"
import { clearAuth, getUserInfo } from "../services/api"
import { showConfirm } from "../utils/feedback"
import { AttendancePage } from "./AttendancePage"
import { DailyReportPage } from "./DailyReportPage"

interface HomePageProps {
  onLogout: () => void
}

export function HomePage({ onLogout }: HomePageProps) {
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
          <NavigationLink destination={<AttendancePage onLogout={onLogout} />}>
            <Text>考勤打卡</Text>
          </NavigationLink>
          <NavigationLink destination={<DailyReportPage onAuthExpired={onLogout} />}>
            <Text>工作日报</Text>
          </NavigationLink>
        </Section>

        <Section>
          <HStack>
            <Spacer />
            <Button
              title="退出登录"
              foregroundStyle="red"
              action={handleLogout}
            />
            <Spacer />
          </HStack>
        </Section>
      </List>
    </NavigationStack>
  )
}
